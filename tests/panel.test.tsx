// @vitest-environment jsdom
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { POST } from "@/app/api/chat/route";
import { Panel, type PanelTab } from "@desk/panel";
import { ViewProvider } from "@desk/use-view";
import { useCopilot } from "@desk/use-copilot";
import { catalog } from "@server/catalog";
import { GERMANY_DIP_QUESTION } from "@desk/questions";
import { LATEST_PERIOD } from "@domain/ids";
import { snapshotsAt } from "@server/metrics";
import type { Scope } from "@domain/view";

const route: typeof fetch = async (_input, init) =>
  POST(new Request("http://localhost/api/chat", init));
const snapshots = snapshotsAt(LATEST_PERIOD);

function Harness({
  initialTab,
  post,
  floating,
  onClose,
  onInspect,
}: {
  initialTab: PanelTab;
  post: typeof fetch;
  floating: boolean;
  onClose(): void;
  onInspect(scope: Scope): void;
}) {
  const copilot = useCopilot(catalog, post);
  const [tab, setTab] = useState<PanelTab>(initialTab);
  return (
    <Panel
      catalog={catalog}
      snapshots={snapshots}
      alerts={[]}
      copilot={copilot}
      tab={tab}
      onTabChange={setTab}
      floating={floating}
      onClose={onClose}
      onInspect={onInspect}
      onOpenAlerts={() => undefined}
    />
  );
}

const setup = (
  initialTab: PanelTab = "copilot",
  post: typeof fetch = route,
  floating = false,
) => {
  const user = userEvent.setup();
  const onClose = vi.fn();
  const onInspect = vi.fn<(scope: Scope) => void>();
  const view = render(
    <NuqsTestingAdapter>
      <ViewProvider>
        <Harness
          post={post}
          initialTab={initialTab}
          floating={floating}
          onClose={onClose}
          onInspect={onInspect}
        />
      </ViewProvider>
    </NuqsTestingAdapter>,
  );
  return { user, onClose, onInspect, ...view };
};

const ask = async (
  user: ReturnType<typeof userEvent.setup>,
  question: string,
) => {
  await user.type(
    screen.getByRole("textbox", { name: "Ask the copilot" }),
    `${question}{Enter}`,
  );
};

const turn = (question: string) =>
  screen.getByRole("article", { name: `Answer to: ${question}` });

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

test("Tab takes the suggested question, the answer cites its sources and a source opens its scope", async () => {
  const { user, onInspect } = setup();
  await user.click(screen.getByRole("textbox", { name: "Ask the copilot" }));
  await user.keyboard("{Tab}");
  expect(screen.getByRole("textbox", { name: "Ask the copilot" })).toHaveValue(
    GERMANY_DIP_QUESTION,
  );
  await user.keyboard("{Enter}");

  const source = await screen.findByRole(
    "button",
    { name: /^Source 2,/ },
    { timeout: 8000 },
  );
  expect(
    within(turn(GERMANY_DIP_QUESTION)).getByRole("region", {
      name: "Sales records",
    }),
  ).toBeInTheDocument();
  expect(screen.getByText("High confidence")).toBeInTheDocument();
  const write = vi
    .spyOn(navigator.clipboard, "writeText")
    .mockRejectedValueOnce(new Error("Unavailable"))
    .mockResolvedValueOnce(undefined);
  await user.click(screen.getByRole("button", { name: "Copy" }));
  await user.click(await screen.findByRole("button", { name: "Copy failed" }));
  expect(
    await screen.findByRole("button", { name: "Copied" }),
  ).toBeInTheDocument();
  expect(write).toHaveBeenLastCalledWith(expect.stringContaining("Germany"));
  await user.click(source);
  expect(onInspect).toHaveBeenCalledWith({
    place: { type: "market", id: "de" },
    product: null,
    period: "2026-03",
  });
}, 10_000);

function partialAnswer() {
  const cancelled = vi.fn();
  const aborted = vi.fn();
  const post: typeof fetch = async (_, init) => {
    init?.signal?.addEventListener("abort", aborted);
    return new Response(
      new ReadableStream<Uint8Array>({
        start(controller) {
          const token = { type: "token", value: "Germany's revenue" };
          controller.enqueue(
            new TextEncoder().encode(`data: ${JSON.stringify(token)}\n\n`),
          );
        },
        cancel: cancelled,
      }),
    );
  };
  return { ...setup("copilot", post), cancelled, aborted };
}

test("Stop mid-stream keeps the partial text and cancels the reader", async () => {
  const { user, cancelled, aborted } = partialAnswer();
  await ask(user, GERMANY_DIP_QUESTION);
  await waitFor(
    () =>
      expect(turn(GERMANY_DIP_QUESTION)).toHaveTextContent("Germany's revenue"),
    { timeout: 4000 },
  );
  await user.click(screen.getByRole("button", { name: "Stop generating" }));

  expect(
    within(turn(GERMANY_DIP_QUESTION)).getByText(
      /Stopped before sources arrived/,
    ),
  ).toBeInTheDocument();
  expect(turn(GERMANY_DIP_QUESTION)).toHaveTextContent("Germany's revenue");
  expect(cancelled).toHaveBeenCalledTimes(1);
  expect(aborted).toHaveBeenCalledTimes(1);
  expect(
    within(turn(GERMANY_DIP_QUESTION)).getByRole("button", { name: "Retry" }),
  ).toBeEnabled();
});

test("a server error keeps the question and offers Retry", async () => {
  const { user } = setup();
  await ask(user, "force error");
  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent(/Simulated upstream failure/);
  expect(
    within(turn("force error")).getByRole("button", { name: "Retry" }),
  ).toBeEnabled();
});

test("unmounting mid-stream cancels the run without errors or warnings", async () => {
  const error = vi.spyOn(console, "error");
  const warn = vi.spyOn(console, "warn");
  const { user, unmount, cancelled, aborted } = partialAnswer();
  await ask(user, GERMANY_DIP_QUESTION);
  await waitFor(
    () =>
      expect(turn(GERMANY_DIP_QUESTION)).toHaveTextContent("Germany's revenue"),
    { timeout: 4000 },
  );
  unmount();
  expect(aborted).toHaveBeenCalledTimes(1);
  expect(cancelled).toHaveBeenCalledTimes(1);
  expect(error).not.toHaveBeenCalled();
  expect(warn).not.toHaveBeenCalled();
});

test("the attention feed lists off-track markets first and Explain asks the copilot", async () => {
  const { user } = setup("attention");
  const items = screen.getAllByRole("listitem");
  const statuses = items.map((item) =>
    within(item).queryByText("Off track") ? 0 : 1,
  );
  expect(statuses).toEqual([...statuses].sort());

  const germany = items.find((item) =>
    within(item).queryByRole("button", { name: "Germany" }),
  );
  expect(germany).toBeDefined();
  if (!germany) return;
  await user.click(within(germany).getByRole("button", { name: /Explain/ }));
  expect(
    screen.getByRole("textbox", { name: "Ask the copilot" }),
  ).toBeInTheDocument();
  expect(turn(GERMANY_DIP_QUESTION)).toBeInTheDocument();
});

test("New conversation discards the partial turn and stops its reader", async () => {
  const { user, aborted, cancelled } = partialAnswer();
  await ask(user, GERMANY_DIP_QUESTION);
  await waitFor(() =>
    expect(turn(GERMANY_DIP_QUESTION)).toHaveTextContent("Germany's revenue"),
  );
  await user.click(screen.getByRole("button", { name: "New conversation" }));
  expect(aborted).toHaveBeenCalledTimes(1);
  expect(cancelled).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("article")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Send question" })).toBeDisabled();
});

test.each([true, false])(
  "selecting a market closes only a floating panel (floating=%s)",
  async (floating) => {
    const { user, onClose } = setup("attention", route, floating);
    await user.click(screen.getByRole("button", { name: "France" }));
    expect(onClose).toHaveBeenCalledTimes(floating ? 1 : 0);
  },
);

test("markets without a dedicated answer open their own latest record", async () => {
  const post = vi.fn(route);
  const { user, onInspect } = setup("attention", post);
  await user.click(
    screen.getByRole("button", { name: "View record for France, May 2026" }),
  );
  expect(onInspect).toHaveBeenCalledWith({
    place: { type: "market", id: "fr" },
    product: null,
    period: LATEST_PERIOD,
  });
  expect(post).not.toHaveBeenCalled();
});

test("an unsent question survives tab changes and clears on submission", async () => {
  const { user } = setup();
  const composer = () =>
    screen.getByRole("textbox", { name: "Ask the copilot" });
  await user.type(composer(), "Compare APAC and Europe");
  await user.click(screen.getByRole("button", { name: "Attention" }));
  await user.click(screen.getByRole("button", { name: "Copilot" }));
  expect(composer()).toHaveValue("Compare APAC and Europe");
  await user.click(screen.getByRole("button", { name: "Send question" }));
  expect(composer()).toHaveValue("");
  expect(turn("Compare APAC and Europe")).toBeInTheDocument();
});
