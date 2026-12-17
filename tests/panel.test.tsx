// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { NuqsTestingAdapter } from "nuqs/adapters/testing"
import { useState } from "react"
import { afterEach, assert, beforeEach, expect, test, vi } from "vitest"
import { POST } from "@/app/api/chat/route"
import type { ChatEvent, DoneEvent } from "@api/chat-contract"
import { Panel, type PanelTab } from "@desk/panel"
import { ViewProvider } from "@desk/use-view"
import { useCopilot } from "@desk/copilot/use-copilot"
import { catalog } from "@server/catalog"
import { GERMANY_DIP_QUESTION } from "@desk/copilot/questions"
import { LATEST_PERIOD } from "@domain/ids"
import { snapshotsAt } from "@server/metrics"
import type { InspectRecord } from "@desk/surface"

const route: typeof fetch = async (_input, init) => POST(new Request("http://localhost/api/chat", init))
const snapshots = snapshotsAt(LATEST_PERIOD)

const frame = (event: ChatEvent): string => `data: ${JSON.stringify(event)}\n\n`

function reply(text: string, metadata: Omit<DoneEvent, "type">): typeof fetch {
  const body = frame({ type: "token", value: text }) + frame({ type: "done", ...metadata })
  return async () => new Response(body, { headers: { "Content-Type": "text/event-stream" } })
}

const germanyReply = reply("Germany dipped in March.", {
  kind: "normal",
  confidence: "high",
  citations: [{ marketId: "de", period: "2026-03" }],
})

type PanelOptions = {
  initialTab?: PanelTab
  post?: typeof fetch
}

function Harness({
  initialTab = "copilot",
  post = route,
  onInspect,
}: PanelOptions & {
  onInspect: InspectRecord
}) {
  const copilot = useCopilot(catalog, post)
  const [tab, setTab] = useState<PanelTab>(initialTab)
  return (
    <Panel
      catalog={catalog}
      snapshots={snapshots}
      alerts={[]}
      copilot={copilot}
      tab={tab}
      onTabChange={setTab}
      floating={false}
      onClose={() => undefined}
      onInspect={onInspect}
      onOpenAlerts={() => undefined}
    />
  )
}

function renderPanel(options: PanelOptions = {}) {
  const user = userEvent.setup()
  const onInspect = vi.fn<InspectRecord>()
  const view = render(
    <NuqsTestingAdapter>
      <ViewProvider markets={catalog.markets}>
        <Harness {...options} onInspect={onInspect} />
      </ViewProvider>
    </NuqsTestingAdapter>
  )
  return { user, onInspect, unmount: view.unmount }
}

const ask = async (user: ReturnType<typeof userEvent.setup>, question: string) => {
  await user.type(screen.getByRole("textbox", { name: "Ask the copilot" }), `${question}{Enter}`)
}

const turn = (question: string) => screen.getByRole("article", { name: `Answer to: ${question}` })

class HistoryObserver {
  disconnect() {}

  observe(element: Element) {
    element.getAnimations ??= () => []
  }
}

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", HistoryObserver)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

test("Tab accepts the suggestion and its second citation opens Germany in March", async () => {
  const { user, onInspect } = renderPanel()
  await user.click(screen.getByRole("textbox", { name: "Ask the copilot" }))
  await user.keyboard("{Tab}")
  expect(screen.getByRole("textbox", { name: "Ask the copilot" })).toHaveValue(GERMANY_DIP_QUESTION)
  await user.keyboard("{Enter}")

  const source = await screen.findByRole("button", { name: /^Source 2,/ }, { timeout: 8000 })
  expect(
    within(turn(GERMANY_DIP_QUESTION)).getByRole("region", {
      name: "Sales records",
    })
  ).toBeInTheDocument()
  expect(screen.getByText("High confidence")).toBeInTheDocument()
  await user.click(source)
  expect(onInspect).toHaveBeenCalledWith(
    {
      place: { type: "market", id: "de" },
      product: null,
      period: "2026-03",
    },
    source
  )
}, 10_000)

test("retrying a failed copy writes the answer to the clipboard", async () => {
  const { user } = renderPanel({ post: germanyReply })
  await ask(user, "Germany?")
  const write = vi.spyOn(navigator.clipboard, "writeText").mockRejectedValueOnce(new Error("Unavailable")).mockResolvedValueOnce(undefined)
  await user.click(await screen.findByRole("button", { name: "Copy" }))
  await user.click(await screen.findByRole("button", { name: "Copy failed" }))
  expect(await screen.findByRole("button", { name: "Copied" })).toBeInTheDocument()
  expect(write).toHaveBeenLastCalledWith("Germany dipped in March.")
})

test("a low-confidence answer suggests narrowing the question and links to a record", async () => {
  const post = reply("Italy is under forecast.", {
    kind: "low_confidence",
    confidence: "low",
    citations: [{ marketId: "it", period: "2026-05" }],
  })
  const { user, onInspect } = renderPanel({ post })
  await ask(user, "Forecast gap?")
  const answer = within(turn("Forecast gap?"))
  const records = await answer.findByRole("region", { name: "Sales records" })
  expect(answer.getByText("Low confidence")).toBeInTheDocument()
  expect(answer.getByText(/narrow the question/i)).toBeInTheDocument()
  expect(answer.getByRole("button", { name: /^Source 1, Italy/ })).toBeEnabled()
  expect(answer.getByRole("button", { name: "Retry" })).toBeEnabled()
  expect(answer.queryByText("No cited data")).not.toBeInTheDocument()
  const source = within(records).getByRole("button", {
    name: /^Open source 1 Italy/,
  })
  await user.click(source)
  expect(onInspect).toHaveBeenCalledWith(
    {
      place: { type: "market", id: "it" },
      product: null,
      period: "2026-05",
    },
    source
  )
})

test("a low-confidence fallback states that it has no cited data", async () => {
  const post = reply("Please specify a market.", {
    kind: "low_confidence",
    confidence: "low",
    citations: [],
  })
  const { user } = renderPanel({ post })
  await ask(user, "Anything else?")
  const answer = within(turn("Anything else?"))
  expect(await answer.findByText("No cited data")).toBeInTheDocument()
  expect(answer.getByText("Low confidence")).toBeInTheDocument()
  expect(answer.queryByText(/directional|narrow the question/i)).toBeNull()
  expect(answer.getByRole("button", { name: "Retry" })).toBeEnabled()
  expect(answer.queryByRole("region", { name: "Sales records" })).toBeNull()
  expect(answer.queryByRole("button", { name: /^Source / })).toBeNull()
})

test("only resolved sources open records and all sources retain their numbers", async () => {
  const post = reply("Germany dipped in March.", {
    kind: "normal",
    confidence: "medium",
    citations: [{ marketId: "zz", regionId: "eu", label: "Unlisted market" }, { label: "No scope" }, { marketId: "de", period: "2026-03" }],
  })
  const { user, onInspect } = renderPanel({ post })
  await ask(user, "Sources?")
  const answer = within(turn("Sources?"))
  const records = within(await answer.findByRole("region", { name: "Sales records" }))
  expect(records.getByText(/Source 1 unavailable · Unlisted market/)).toBeVisible()
  expect(records.getByText(/Source 2 unavailable · No scope/)).toBeVisible()
  expect(records.getAllByRole("button")).toHaveLength(1)
  expect(answer.queryByRole("button", { name: /^Source [12],/ })).toBeNull()
  const source = answer.getByRole("button", { name: /^Source 3, Germany/ })
  await user.click(source)
  expect(onInspect).toHaveBeenCalledWith({ place: { type: "market", id: "de" }, product: null, period: "2026-03" }, source)
})

test("an abstention shows the covered dates without confidence or citations", async () => {
  const post = reply("I cannot project next year.", {
    kind: "abstain",
    confidence: "high",
    citations: [{ marketId: "de" }],
  })
  const { user } = renderPanel({ post })
  await ask(user, "Germany in 2027?")
  const answer = within(turn("Germany in 2027?"))
  expect(await answer.findByText(/June 2024 to May 2026/)).toBeInTheDocument()
  expect(answer.getByText("I cannot project next year.")).toBeInTheDocument()
  expect(answer.queryByText(/confidence|No cited data/i)).toBeNull()
  expect(answer.queryByRole("region", { name: "Sales records" })).toBeNull()
  expect(answer.queryByRole("button", { name: /^Source / })).toBeNull()
  expect(answer.queryByRole("button", { name: "Retry" })).toBeNull()
})

test("a long answer expands and collapses the third paragraph and its citation", async () => {
  const text = "Mixed results.\n\nAPAC grew.\n\nGermany dipped in March."
  const post = reply(text, {
    kind: "normal",
    confidence: "medium",
    citations: [{ marketId: "de", period: "2026-03" }],
  })
  const { user } = renderPanel({ post })
  await ask(user, "Summary?")
  const answer = within(turn("Summary?"))
  const more = await answer.findByRole("button", {
    name: /Show the full answer.*3 paragraphs/,
    expanded: false,
  })
  expect(answer.getByText("Mixed results.")).toBeInTheDocument()
  expect(answer.getByText("APAC grew.")).toBeInTheDocument()
  expect(answer.queryByText("Germany dipped in March.")).toBeNull()
  expect(answer.queryByRole("button", { name: /^Source 1,/ })).toBeNull()
  expect(answer.getByRole("button", { name: /^Open source 1 / })).toBeEnabled()

  await user.click(more)
  expect(answer.getByText("Germany dipped in March.")).toBeInTheDocument()
  expect(answer.getByRole("button", { name: /^Source 1,/ })).toBeEnabled()
  await user.click(answer.getByRole("button", { name: "Show less", expanded: true }))
  expect(answer.queryByText("Germany dipped in March.")).toBeNull()
  expect(answer.queryByRole("button", { name: /^Source 1,/ })).toBeNull()
  expect(more).toHaveAttribute("aria-expanded", "false")
})

async function startPartialAnswer(question: string) {
  const cancelled = vi.fn()
  const aborted = vi.fn()
  const post = vi.fn<typeof fetch>(async (_, init) => {
    init?.signal?.addEventListener("abort", aborted)
    return new Response(
      new ReadableStream<Uint8Array>({
        start(controller) {
          const token = frame({ type: "token", value: "Germany's revenue" })
          controller.enqueue(new TextEncoder().encode(token))
        },
        cancel: cancelled,
      })
    )
  })
  const panel = renderPanel({ post })
  await ask(panel.user, question)
  await within(turn(question)).findByText("Germany's revenue")
  return { ...panel, cancelled, aborted, post }
}

test("Explain replaces an active read and preserves the stopped turn", async () => {
  const { user, cancelled, aborted, post } = await startPartialAnswer("Revenue?")
  await user.click(screen.getByRole("button", { name: "Attention" }))
  expect(aborted).not.toHaveBeenCalled()
  post.mockImplementationOnce(germanyReply)
  await user.click(screen.getByRole("button", { name: "Explain" }))

  await within(turn(GERMANY_DIP_QUESTION)).findByText("High confidence")
  expect(aborted).toHaveBeenCalledOnce()
  expect(cancelled).toHaveBeenCalledOnce()
  expect(turn("Revenue?")).toHaveTextContent("Germany's revenue")
  expect(turn("Revenue?")).toHaveTextContent(/Stopped before sources arrived/)
  expect(turn(GERMANY_DIP_QUESTION)).toHaveTextContent("Germany dipped in March.")
})

test("Retry repeats a cut-off question as a new turn and keeps the partial answer", async () => {
  const partial = frame({ type: "token", value: "Partial result" })
  const post = vi.fn(germanyReply).mockResolvedValueOnce(new Response(partial))
  const { user } = renderPanel({ post })
  await ask(user, "Germany?")
  expect(await screen.findByRole("alert")).toHaveTextContent(/cut off/i)
  await user.click(screen.getByRole("button", { name: "Retry" }))
  await screen.findByText("High confidence")

  expect(post).toHaveBeenCalledTimes(2)
  expect(post.mock.calls[1]?.[1]?.body).toBe(JSON.stringify({ question: "Germany?" }))
  const turns = screen.getAllByRole("article", { name: "Answer to: Germany?" })
  expect(turns).toHaveLength(2)
  expect(turns[0]).toHaveTextContent("Partial result")
  expect(turns[1]).toHaveTextContent("Germany dipped in March.")
  expect(turns[1]).not.toHaveTextContent("Partial result")
})

test("Stop mid-stream keeps the partial text and cancels the reader", async () => {
  const { user, cancelled, aborted } = await startPartialAnswer(GERMANY_DIP_QUESTION)
  await user.click(screen.getByRole("button", { name: "Stop generating" }))

  expect(within(turn(GERMANY_DIP_QUESTION)).getByText(/Stopped before sources arrived/)).toBeInTheDocument()
  expect(turn(GERMANY_DIP_QUESTION)).toHaveTextContent("Germany's revenue")
  expect(cancelled).toHaveBeenCalledTimes(1)
  expect(aborted).toHaveBeenCalledTimes(1)
  expect(within(turn(GERMANY_DIP_QUESTION)).getByRole("button", { name: "Retry" })).toBeEnabled()
})

test("a late response after Stop leaves the retry of the same question cancellable", async () => {
  const first = Promise.withResolvers<Response>()
  const discarded = Promise.withResolvers<void>()
  const cancelled = vi.fn()
  const post = vi
    .fn<typeof fetch>()
    .mockReturnValueOnce(first.promise)
    .mockResolvedValueOnce(new Response(new ReadableStream<Uint8Array>({ cancel: cancelled })))
  const { user } = renderPanel({ post })
  await ask(user, "Germany?")
  await user.click(screen.getByRole("button", { name: "Stop generating" }))
  await user.click(screen.getByRole("button", { name: "Retry" }))

  first.resolve(new Response(new ReadableStream<Uint8Array>({ cancel: () => discarded.resolve() })))
  await discarded.promise
  await user.click(screen.getByRole("button", { name: "Stop generating" }))

  expect(cancelled).toHaveBeenCalledOnce()
  expect(screen.getAllByText(/Stopped before sources arrived/)).toHaveLength(2)
  expect(screen.queryByRole("alert")).toBeNull()
})

test("a malformed frame preserves the partial answer without offering Retry", async () => {
  const token = frame({ type: "token", value: "Partial result" })
  const { user } = renderPanel({ post: async () => new Response(token + "data: {invalid}\n\n") })
  await ask(user, "Germany?")
  const answer = within(turn("Germany?"))
  expect(await answer.findByRole("alert")).toHaveTextContent(/garbled/)
  expect(answer.getByText("Partial result")).toBeVisible()
  expect(answer.queryByRole("button", { name: "Retry" })).toBeNull()
})

test("a server error keeps the question and offers Retry", async () => {
  const { user } = renderPanel()
  await ask(user, "force error")
  const alert = await screen.findByRole("alert")
  expect(alert).toHaveTextContent(/Simulated upstream failure/)
  expect(within(turn("force error")).getByRole("button", { name: "Retry" })).toBeEnabled()
})

test("unmounting mid-stream cancels the run without errors or warnings", async () => {
  const error = vi.spyOn(console, "error")
  const warn = vi.spyOn(console, "warn")
  const { unmount, cancelled, aborted } = await startPartialAnswer(GERMANY_DIP_QUESTION)
  unmount()
  expect(aborted).toHaveBeenCalledTimes(1)
  expect(cancelled).toHaveBeenCalledTimes(1)
  expect(error).not.toHaveBeenCalled()
  expect(warn).not.toHaveBeenCalled()
})

test("the attention feed lists off-track markets first and Explain asks the copilot", async () => {
  const { user } = renderPanel({ initialTab: "attention" })
  const items = screen.getAllByRole("listitem")
  const statuses = items.map((item) =>
    within(item)
      .getByText(/^(Off track|At risk)$/)
      .textContent.trim()
  )
  expect(statuses).toEqual(["Off track", "Off track", "At risk", "At risk", "At risk", "At risk"])

  const germany = items.find((item) => within(item).queryByRole("button", { name: "Germany" }))
  assert(germany, "Expected Germany in the attention feed")
  await user.click(within(germany).getByRole("button", { name: /Explain/ }))
  expect(screen.getByRole("textbox", { name: "Ask the copilot" })).toBeInTheDocument()
  expect(turn(GERMANY_DIP_QUESTION)).toBeInTheDocument()
})

test("New conversation discards the partial turn and stops its reader", async () => {
  const { user, aborted, cancelled } = await startPartialAnswer(GERMANY_DIP_QUESTION)
  await user.click(screen.getByRole("button", { name: "New conversation" }))
  expect(aborted).toHaveBeenCalledTimes(1)
  expect(cancelled).toHaveBeenCalledTimes(1)
  expect(screen.queryByRole("article")).not.toBeInTheDocument()
  expect(screen.getByRole("button", { name: "Send question" })).toBeDisabled()
})

test("markets without a dedicated answer open their own latest record", async () => {
  const post = vi.fn(route)
  const { user, onInspect } = renderPanel({ initialTab: "attention", post })
  const source = screen.getByRole("button", {
    name: "View record for France, May 2026",
  })
  await user.click(source)
  expect(onInspect).toHaveBeenCalledWith(
    {
      place: { type: "market", id: "fr" },
      product: null,
      period: LATEST_PERIOD,
    },
    source
  )
  expect(post).not.toHaveBeenCalled()
})

test("an unsent question survives tab changes and clears on submission", async () => {
  const { user } = renderPanel()
  const composer = () => screen.getByRole("textbox", { name: "Ask the copilot" })
  await user.type(composer(), "Compare APAC and Europe")
  await user.click(screen.getByRole("button", { name: "Attention" }))
  await user.click(screen.getByRole("button", { name: "Copilot" }))
  expect(composer()).toHaveValue("Compare APAC and Europe")
  await user.click(screen.getByRole("button", { name: "Send question" }))
  expect(composer()).toHaveValue("")
  expect(turn("Compare APAC and Europe")).toBeInTheDocument()
})
