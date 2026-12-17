import { expect, test, type Locator, type Page } from "@playwright/test"
import type { ChatEvent } from "@api/chat-contract"

const done: ChatEvent = {
  type: "done",
  kind: "normal",
  confidence: "high",
  citations: ["de", "us", "cn", "it", "gb", "es", "fr"].map((marketId) => ({
    marketId,
    period: "2026-05",
  })),
}

const lines = "\n\nRevenue rose across the portfolio.".repeat(24)
const top = (element: Locator): Promise<number> => element.evaluate((node) => node.getBoundingClientRect().top)

async function openChat(page: Page): Promise<{
  history: Locator
  ask(question: string): Promise<void>
  emit(event: ChatEvent): Promise<void>
}> {
  await page.goto("/")
  const stream = await page.evaluateHandle(() => {
    const request = window.fetch
    let writer: ReadableStreamDefaultController<Uint8Array>
    window.fetch = async (input, init) => {
      if (input !== "/api/chat") return request(input, init)
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          writer = controller
        },
      })
      return new Response(body, {
        headers: { "Content-Type": "text/event-stream" },
      })
    }
    return (event: ChatEvent) => {
      writer.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(event)}\n\n`))
      if (event.type !== "token") writer.close()
    }
  })
  await page.getByRole("button", { name: /^Open panel/ }).tap()
  const controls = page.getByRole("dialog", { name: "Attention and copilot" })
  await controls.getByRole("button", { name: "Copilot" }).click()
  const composer = page.getByRole("textbox", { name: "Ask the copilot" })
  const history = page.getByRole("region", { name: "Conversation history" })
  return {
    history,
    async ask(question) {
      await composer.fill(question)
      await composer.press("Enter")
      await expect(history.getByRole("article", { name: `Answer to: ${question}` })).toBeAttached()
    },
    emit: (event) => stream.evaluate((write, chunk) => write(chunk), event),
  }
}

test.use({
  hasTouch: true,
  isMobile: true,
  viewport: { width: 375, height: 640 },
})

test("streaming on a phone preserves the reader’s position and keyboard focus", async ({ page }) => {
  const { history, ask, emit } = await openChat(page)
  await ask("Portfolio?")
  await emit({
    type: "token",
    value: "Germany grew." + lines + "\n\nUpdate one.",
  })
  await expect(history.getByText("Update one.")).toBeInViewport({ ratio: 1 })
  await page.keyboard.press("Shift+Tab")
  await expect(history).toBeFocused()
  await page.keyboard.press("Home")
  await expect(history).toHaveJSProperty("scrollTop", 0)
  await emit({ type: "token", value: lines + "\n\nUpdate two." })
  await expect(history.getByText("Update two.")).toBeAttached()
  await expect(history.getByText("Portfolio?")).toBeInViewport({ ratio: 1 })

  const panel = page.getByRole("dialog", { name: "Attention and copilot" })
  await panel.getByRole("button", { name: "Attention" }).tap()
  await expect(history).toBeHidden()
  await emit({ type: "token", value: lines + "\n\nUpdate while away." })
  await panel.getByRole("button", { name: "Copilot" }).tap()
  await expect(history.getByText("Update while away.")).toBeAttached()
  await expect(history.getByText("Portfolio?")).toBeInViewport({ ratio: 1 })
  await expect(history).toHaveJSProperty("scrollTop", 0)
  await emit(done)
  await expect(history.getByText("High confidence")).toBeInViewport({
    ratio: 1,
  })

  await ask("Compare markets?")
  await expect(history.getByText("Compare markets?")).toBeInViewport({
    ratio: 1,
  })
  const copy = history.getByRole("button", { name: "Copy", exact: true })
  await expect(copy).toBeInViewport({ ratio: 1 })
  await page.keyboard.press("Shift+Tab")
  await expect(copy).toBeFocused()
  const position = await top(copy)
  await emit({
    type: "token",
    value: "May figures." + lines + "\n\nUpdate three.",
  })
  await expect(history.getByText("Update three.")).toBeAttached()
  await expect(history.getByText("Update three.")).not.toBeInViewport()
  await expect(copy).toBeFocused()
  expect(await top(copy)).toBe(position)
  await page.getByRole("button", { name: "New conversation" }).tap()
  await expect(history.getByRole("article")).toHaveCount(0)
  await expect(history.getByText("Ask about revenue, forecast and growth")).toBeInViewport({ ratio: 1 })
  await expect(history).toHaveJSProperty("scrollTop", 0)
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
})
