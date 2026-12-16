import { expect, test, type Locator, type Page } from "@playwright/test";
import type { ChatEvent } from "@api/chat";

const done: ChatEvent = {
  type: "done",
  kind: "normal",
  confidence: "high",
  citations: ["de", "us", "cn", "it", "gb", "es", "fr"].map((marketId) => ({
    marketId,
    period: "2026-05",
  })),
};

const lines = "\n\nRevenue rose across the portfolio.".repeat(24);
const top = (element: Locator): Promise<number> =>
  element.evaluate((node) => node.getBoundingClientRect().top);

async function openChat(
  page: Page,
  phone = false,
): Promise<{
  history: Locator;
  ask(question: string): Promise<void>;
  emit(event: ChatEvent): Promise<void>;
}> {
  await page.goto("/");
  const stream = await page.evaluateHandle(() => {
    const request = window.fetch;
    let writer: ReadableStreamDefaultController<Uint8Array>;
    window.fetch = async (input, init) => {
      if (input !== "/api/chat") return request(input, init);
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          writer = controller;
        },
      });
      return new Response(body, {
        headers: { "Content-Type": "text/event-stream" },
      });
    };
    return (event: ChatEvent) => {
      writer.enqueue(
        new TextEncoder().encode(`data: ${JSON.stringify(event)}\n\n`),
      );
      if (event.type !== "token") writer.close();
    };
  });
  if (phone) await page.getByRole("button", { name: /^Open panel/ }).tap();
  const controls = phone
    ? page.getByRole("dialog", { name: "Attention and copilot" })
    : page.getByRole("navigation", { name: "Monitor" });
  await controls.getByRole("button", { name: "Copilot" }).click();
  const composer = page.getByRole("textbox", { name: "Ask the copilot" });
  const history = page.getByRole("region", { name: "Conversation history" });
  return {
    history,
    async ask(question) {
      await composer.fill(question);
      await composer.press("Enter");
      await expect(
        history.getByRole("article", { name: `Answer to: ${question}` }),
      ).toBeAttached();
    },
    emit: (event) => stream.evaluate((write, chunk) => write(chunk), event),
  };
}

test("the question holds still until overflow and the reply stays above its seven records", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1120, height: 640 });
  const { history, ask, emit } = await openChat(page);
  const board = page.getByRole("main");
  const boardTop = await board.evaluate((node) => {
    node.scrollTop = 240;
    return node.scrollTop;
  });
  expect(boardTop).toBeGreaterThan(0);
  await ask("Summary?");
  const question = history.getByText("Summary?", { exact: true });
  const start = await top(question);
  await emit({ type: "token", value: "Germany grew.\n\nChina followed." });
  await expect(history.getByText("China followed.")).toBeInViewport({
    ratio: 1,
  });
  expect(await top(question)).toBe(start);
  await emit({ type: "token", value: lines + "\n\nLatest figures." });
  await expect(history.getByText("Latest figures.")).toBeInViewport({
    ratio: 1,
  });
  await expect(question).not.toBeInViewport();

  await emit(done);
  await expect(
    history.getByRole("button", { name: /^Open source / }),
  ).toHaveCount(7);
  await expect(question).toBeInViewport({ ratio: 1 });
  await expect(
    history.getByRole("button", { name: /Show the full answer/ }),
  ).toBeInViewport({ ratio: 1 });
  const suggestions = history.getByRole("heading", { name: "Follow up" });
  await expect(suggestions).toBeAttached();
  await expect(suggestions).not.toBeInViewport();
  await expect(board).toHaveJSProperty("scrollTop", boardTop);
});

test("a pinned stream resumes after hiding, resizing and switching tabs", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { history, ask, emit } = await openChat(page);
  await ask("Revenue?");
  await emit({ type: "token", value: "May." + lines + "\n\nFirst update." });
  await expect(history.getByText("First update.")).toBeInViewport({ ratio: 1 });
  await page.getByRole("button", { name: "Hide panel" }).click();
  await expect(history).toBeHidden();
  await emit({ type: "token", value: lines + "\n\nSecond update." });
  await expect(page.getByText("Second update.")).toBeAttached();
  await page.getByRole("button", { name: /^Open panel/ }).click();
  await expect(history.getByText("Second update.")).toBeInViewport({
    ratio: 1,
  });
  await page.setViewportSize({ width: 1120, height: 570 });
  await expect(history.getByText("Second update.")).toBeInViewport({
    ratio: 1,
  });

  const panel = page.getByRole("complementary", {
    name: "Attention and copilot",
  });
  await panel.getByRole("button", { name: "Attention" }).click();
  await emit({ type: "token", value: lines + "\n\nFinal update." });
  await panel.getByRole("button", { name: "Copilot" }).click();
  await expect(history.getByText("Final update.")).toBeInViewport({ ratio: 1 });
  await emit(done);
  await expect(history.getByText("High confidence")).toBeInViewport({
    ratio: 1,
  });
});

test.describe("phone conversation", () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 375, height: 640 },
  });

  test("keyboard reading and focused controls survive new lines, a new question follows again", async ({
    page,
  }) => {
    const { history, ask, emit } = await openChat(page, true);
    await ask("Portfolio?");
    await emit({
      type: "token",
      value: "Germany grew." + lines + "\n\nUpdate one.",
    });
    await expect(history.getByText("Update one.")).toBeInViewport({ ratio: 1 });
    await page.keyboard.press("Shift+Tab");
    await expect(history).toBeFocused();
    await page.keyboard.press("Home");
    await expect(history).toHaveJSProperty("scrollTop", 0);
    await emit({ type: "token", value: lines + "\n\nUpdate two." });
    await expect(history.getByText("Update two.")).toBeAttached();
    await expect(history.getByText("Portfolio?")).toBeInViewport({ ratio: 1 });

    const panel = page.getByRole("dialog", { name: "Attention and copilot" });
    await panel.getByRole("button", { name: "Attention" }).tap();
    await expect(history).toBeHidden();
    await emit({ type: "token", value: lines + "\n\nUpdate while away." });
    await panel.getByRole("button", { name: "Copilot" }).tap();
    await expect(history.getByText("Update while away.")).toBeAttached();
    await expect(history.getByText("Portfolio?")).toBeInViewport({ ratio: 1 });
    await expect(history).toHaveJSProperty("scrollTop", 0);
    await emit(done);
    await expect(history.getByText("High confidence")).toBeInViewport({
      ratio: 1,
    });

    await ask("Compare markets?");
    await expect(history.getByText("Compare markets?")).toBeInViewport({
      ratio: 1,
    });
    const copy = history.getByRole("button", { name: "Copy", exact: true });
    await expect(copy).toBeInViewport({ ratio: 1 });
    await page.keyboard.press("Shift+Tab");
    await expect(copy).toBeFocused();
    const position = await top(copy);
    await emit({
      type: "token",
      value: "May figures." + lines + "\n\nUpdate three.",
    });
    await expect(history.getByText("Update three.")).toBeAttached();
    await expect(history.getByText("Update three.")).not.toBeInViewport();
    await expect(copy).toBeFocused();
    expect(await top(copy)).toBe(position);
    await page.getByRole("button", { name: "New conversation" }).tap();
    await expect(history.getByRole("article")).toHaveCount(0);
    await expect(
      history.getByText("Ask about revenue, forecast and growth"),
    ).toBeInViewport({ ratio: 1 });
    await expect(history).toHaveJSProperty("scrollTop", 0);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });
});
