// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { StrictMode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, expect, test, vi } from "vitest"
import PageError from "@/app/error"
import GlobalError from "@/app/global-error"
import { Recovery } from "@/components/recovery"
import { WebVitals } from "@/components/web-vitals"

const register = vi.hoisted(() => vi.fn<(report: (value: object) => void) => void>())
vi.mock("next/web-vitals", () => ({ useReportWebVitals: register }))

const events: unknown[] = []
function collect(event: Event) {
  if (event instanceof CustomEvent) events.push(event.detail)
}

function stubBeacon(send: (url: string, body: string) => boolean) {
  const beacon = vi.fn(send)
  Object.defineProperty(navigator, "sendBeacon", { configurable: true, value: beacon })
  return beacon
}

beforeEach(() => {
  window.addEventListener("market-ops:telemetry", collect)
})

afterEach(() => {
  window.removeEventListener("market-ops:telemetry", collect)
  Reflect.deleteProperty(navigator, "sendBeacon")
  cleanup()
  events.length = 0
  register.mockClear()
})

test("the same reporter accepts only named, finite measurements and omits navigation details", () => {
  const ui = render(<WebVitals />)
  const report = register.mock.calls[0]?.[0]
  if (!report) throw new Error("Missing Web Vitals reporter")
  ui.rerender(<WebVitals />)
  expect(register).toHaveBeenLastCalledWith(report)
  const names = ["LCP", "INP", "CLS", "FCP", "TTFB"]
  for (const name of names) {
    report({
      name,
      value: 0,
      id: "private",
      navigationURL: "/?search=Germany",
      entries: [{ target: "private question" }],
    })
  }
  report({ name: "CLS", value: Number.NaN })
  report({ name: "FCP", value: Infinity })
  report({ name: "LCP", value: "123" })
  report({ name: "private question", value: 10 })
  expect(events).toEqual(names.map((name) => ({ type: "vital", name, value: 0 })))
})

test("the page fallback reports once, focuses the heading and retries without disclosing the exception", async () => {
  const user = userEvent.setup()
  const retry = vi.fn()
  render(
    <StrictMode>
      <PageError error={new Error("Internal detail")} retry={retry} />
    </StrictMode>
  )
  expect(screen.getByRole("heading", { name: "We couldn’t load this view" })).toHaveFocus()
  expect(screen.getByRole("alert")).toHaveTextContent(/current selection/)
  expect(document.body).not.toHaveTextContent("Internal detail")
  expect(events).toEqual([{ type: "render_error", boundary: "page" }])
  await user.tab()
  expect(screen.getByRole("button", { name: "Try again" })).toHaveFocus()
  await user.keyboard("{Enter}")
  expect(retry).toHaveBeenCalledTimes(1)
})

test("the root fallback provides a complete English document independently of the failed layout", async () => {
  const user = userEvent.setup()
  const retry = vi.fn()
  const html = renderToStaticMarkup(<GlobalError error={{ digest: "private identifier" }} retry={retry} />)
  expect(html).toContain('<html lang="en">')
  expect(html).toContain("<title>Workspace unavailable · Market Operations</title>")
  expect(html).toContain("<body>")
  expect(html).toContain("We couldn’t load the workspace")
  expect(html).not.toContain("private identifier")
  render(<Recovery boundary="root" error={undefined} retry={retry} />)
  await user.click(screen.getByRole("button", { name: "Try again" }))
  expect(events).toEqual([{ type: "render_error", boundary: "root" }])
  expect(retry).toHaveBeenCalledTimes(1)
})

const digest = "2847105936"
const failure = () => Object.assign(new Error("Internal detail"), { digest, stack: "private stack" })

test("each measurement is beaconed as the same signal the event carries", () => {
  const send = stubBeacon(() => true)
  render(<WebVitals />)
  const report = register.mock.calls[0]?.[0]
  if (!report) throw new Error("Missing Web Vitals reporter")
  report({ name: "LCP", value: 812.5, navigationURL: "/?search=Germany", entries: [{ target: "private question" }] })
  report({ name: "private question", value: 10 })
  expect(events).toEqual([{ type: "vital", name: "LCP", value: 812.5 }])
  expect(send.mock.calls).toEqual([["/api/telemetry", JSON.stringify(events[0])]])
})

test("the page fallback beacons its boundary once with only the digest of the failure", () => {
  const send = stubBeacon(() => true)
  render(
    <StrictMode>
      <PageError error={failure()} retry={vi.fn()} />
    </StrictMode>
  )
  expect(events).toStrictEqual([{ type: "render_error", boundary: "page", digest }])
  expect(send.mock.calls).toEqual([["/api/telemetry", JSON.stringify(events[0])]])
})

test("the root fallback beacons the digest of a thrown value that is not an Error", () => {
  const send = stubBeacon(() => true)
  render(<GlobalError error={{ digest, message: "Internal detail" }} retry={vi.fn()} />, { container: document })
  expect(screen.getByRole("heading", { name: "We couldn’t load the workspace" })).toHaveFocus()
  expect(events).toStrictEqual([{ type: "render_error", boundary: "root", digest }])
  expect(send.mock.calls).toEqual([["/api/telemetry", JSON.stringify(events[0])]])
})

test.each([
  ["a string", "Internal detail"],
  ["nothing", undefined],
  ["null", null],
  ["a numeric digest", { digest: 2847105936 }],
  ["a digest longer than 64 characters", { digest: "d".repeat(65) }],
])("the fallback reports the boundary without a digest when the thrown value is %s", (_, error) => {
  const send = stubBeacon(() => true)
  render(<PageError error={error} retry={vi.fn()} />)
  expect(events).toStrictEqual([{ type: "render_error", boundary: "page" }])
  expect(send.mock.calls).toEqual([["/api/telemetry", '{"type":"render_error","boundary":"page"}']])
})

test("a beacon that throws leaves the fallback usable", async () => {
  const user = userEvent.setup()
  const retry = vi.fn()
  const send = stubBeacon(() => {
    throw new TypeError("Illegal invocation")
  })
  render(<PageError error={failure()} retry={retry} />)
  expect(send).toHaveBeenCalledTimes(1)
  expect(events).toEqual([{ type: "render_error", boundary: "page", digest }])
  expect(screen.getByRole("heading", { name: "We couldn’t load this view" })).toHaveFocus()
  await user.click(screen.getByRole("button", { name: "Try again" }))
  expect(retry).toHaveBeenCalledTimes(1)
})

test("a browser without sendBeacon still renders the fallback and publishes the event", async () => {
  const user = userEvent.setup()
  const retry = vi.fn()
  expect("sendBeacon" in navigator).toBe(false)
  render(<PageError error={failure()} retry={retry} />)
  expect(events).toEqual([{ type: "render_error", boundary: "page", digest }])
  await user.click(screen.getByRole("button", { name: "Try again" }))
  expect(retry).toHaveBeenCalledTimes(1)
})
