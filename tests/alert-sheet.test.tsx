// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeAll, expect, test, vi } from "vitest"
import { failure } from "@lib/error"
import type { Future } from "@lib/future"
import { AlertSheet } from "@desk/alerts"
import { catalog } from "@server/catalog"
import type { AlertRule, AlertSaveFailure } from "@domain/alerts"
import type { MarketSnapshot } from "@domain/catalog"
import type { Place } from "@domain/view"

type SaveAttempt = {
  rule: AlertRule
  simulateFailure: boolean
  succeed(): void
  fail(): void
  cancel(): void
}

const saveStarted = vi.fn<(save: SaveAttempt) => void>()

vi.mock("@desk/save-alert", () => ({
  saveAlert: (rule: AlertRule, options: { fail: boolean }): Pick<Future<AlertSaveFailure, AlertRule>, "fork"> => ({
    fork(reject, resolve) {
      const cancel = vi.fn()
      saveStarted({
        rule,
        simulateFailure: options.fail,
        succeed: () => resolve(rule),
        fail: () => reject(failure("unavailable")),
        cancel,
      })
      return cancel
    },
  }),
}))

function saveAttempt(number: number): SaveAttempt {
  const attempt = saveStarted.mock.calls[number - 1]?.[0]
  if (!attempt) throw new Error(`Expected alert save attempt ${number}`)
  return attempt
}

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.open = false
  }
})

afterEach(() => {
  cleanup()
  saveStarted.mockClear()
  vi.restoreAllMocks()
})

const snapshots: MarketSnapshot[] = [
  {
    id: "de",
    name: "Germany",
    regionId: "eu",
    attainment: 92,
    growth: 4,
    gap: -120_000,
  },
  {
    id: "fr",
    name: "France",
    regionId: "eu",
    attainment: 101,
    growth: -2,
    gap: 30_000,
  },
]

type SheetOptions = {
  place?: Place
  saved?: AlertRule[]
  failSaves?: boolean
}

function renderSheet({ place = { type: "market", id: "de" }, saved = [], failSaves = false }: SheetOptions = {}) {
  const onSaved = vi.fn<(rule: AlertRule) => void>()
  const onRemoved = vi.fn<(id: string) => void>()
  const dialog = (rules: AlertRule[]) => (
    <AlertSheet catalog={catalog} snapshots={snapshots} place={place} saved={rules} onSaved={onSaved} onRemoved={onRemoved} failSaves={failSaves} onClose={vi.fn()} />
  )
  const { rerender, unmount } = render(dialog(saved))
  return {
    onSaved,
    onRemoved,
    unmount,
    showSaved: (rules: AlertRule[]) => rerender(dialog(rules)),
    user: userEvent.setup(),
  }
}

test("a threshold of 180 for attainment shows the range error on the field", async () => {
  const { user } = renderSheet()
  const threshold = screen.getByRole("textbox", { name: "Threshold" })
  await user.clear(threshold)
  await user.type(threshold, "180")
  await user.click(screen.getByRole("button", { name: "Save alert" }))

  expect(await screen.findByText("Choose a value from 50.0% to 150.0%")).toBeInTheDocument()
  expect(threshold).toHaveAttribute("aria-invalid", "true")
  expect(saveStarted).not.toHaveBeenCalled()
})

test("each measure starts with its own valid threshold and immediately previews matches", async () => {
  const { user } = renderSheet()
  const threshold = screen.getByRole("textbox", { name: "Threshold" })
  function expectPreview(value: string, matches: number) {
    expect(threshold).toHaveValue(value)
    expect(threshold).toHaveAttribute("aria-invalid", "false")
    expect(screen.getByText(/of 1 market would trigger/)).toHaveTextContent(`${matches} of 1 market`)
  }

  expectPreview("95", 1)
  await user.click(screen.getByRole("radio", { name: "YoY growth" }))
  expectPreview("0", 0)
  await user.click(screen.getByRole("radio", { name: "Gap to forecast" }))
  expectPreview("-50000", 1)
  await user.click(screen.getByRole("radio", { name: "Forecast attainment" }))
  expectPreview("95", 1)
  expect(saveStarted).not.toHaveBeenCalled()
})

test("switching measures replaces an invalid gap and restores the range hint", async () => {
  const { user } = renderSheet()
  await user.click(screen.getByRole("radio", { name: "Gap to forecast" }))
  const threshold = screen.getByRole("textbox", { name: "Threshold" })
  await user.clear(threshold)
  await user.type(threshold, "-50500{Enter}")
  expect(threshold).toHaveAccessibleDescription("Use whole thousands of dollars")

  await user.click(screen.getByRole("radio", { name: "Forecast attainment" }))
  expect(threshold).toHaveValue("95")
  expect(threshold).toHaveAccessibleDescription("50.0% to 150.0%")
  expect(screen.getByText(/of 1 market would trigger/)).toBeInTheDocument()
  expect(saveStarted).not.toHaveBeenCalled()
})

test("the preview counts the markets the draft would trigger", () => {
  renderSheet({ place: { type: "portfolio" } })
  expect(screen.getByText(/of 2 markets would trigger in May 2026 across all products/)).toHaveTextContent("1 of 2 markets")
  expect(screen.getByRole("list", { name: "Markets that would trigger" })).toHaveTextContent("Germany92.0%")
})

test("the pending, failed and retried rule keep the exact threshold even after an edit", async () => {
  const { user } = renderSheet({ failSaves: true })
  const threshold = screen.getByRole("textbox", { name: "Threshold" })
  const original = "Germany · forecast attainment below 92.24%"
  await user.clear(threshold)
  await user.type(threshold, "92.24")
  await user.click(screen.getByRole("button", { name: "Save alert" }))
  expect(screen.getByRole("list", { name: "Active alerts" })).toHaveTextContent(original)
  act(saveAttempt(1).fail)
  expect(screen.getByRole("alert")).toHaveTextContent(original)
  await user.clear(threshold)
  await user.type(threshold, "92.2")
  await user.click(screen.getByRole("button", { name: "Retry" }))
  const retry = saveAttempt(2)
  expect(retry.rule.threshold).toBe(92.24)
  act(retry.succeed)
  expect(screen.getByRole("status")).toHaveTextContent(`Saved. ${original}.`)
  expect(threshold).toHaveValue("92.2")
})

test("a failed save rolls back the optimistic rule and keeps the draft for retry", async () => {
  const { user, onSaved } = renderSheet({ failSaves: true })
  const form = alertForm()
  const status = screen.getByRole("status")
  const threshold = screen.getByRole("textbox", { name: "Threshold" })
  const simulation = screen.getByRole("checkbox", {
    name: "Simulate a failed save",
  })
  await user.clear(threshold)
  await user.type(threshold, "90")
  await user.click(screen.getByRole("button", { name: "Save alert" }))

  expect(form).toHaveAttribute("aria-busy", "true")
  expect(threshold).toBeDisabled()
  expect(simulation).toBeDisabled()
  expect(screen.getByRole("button", { name: "Done" })).toBeDisabled()
  expect(screen.getByRole("button", { name: "Close alerts" })).toBeDisabled()
  expect(status).toHaveTextContent("Saving… Germany · forecast attainment below 90.0%.")
  expect(screen.getByRole("list", { name: "Active alerts" })).toHaveTextContent("Saving…")
  const first = saveAttempt(1)
  expect(first.simulateFailure).toBe(true)
  act(first.fail)

  expect(screen.getByRole("alert")).toHaveTextContent("Alerts are unavailable right now.")
  expect(screen.queryByRole("list", { name: "Active alerts" })).not.toBeInTheDocument()
  expect(form).toHaveAttribute("aria-busy", "false")
  expect(status).toBeEmptyDOMElement()
  expect(threshold).toBeEnabled()
  expect(threshold).toHaveValue("90")
  expect(simulation).not.toBeChecked()
  expect(onSaved).not.toHaveBeenCalled()

  await user.click(screen.getByRole("button", { name: "Retry" }))
  expect(screen.getByRole("list", { name: "Active alerts" })).toHaveTextContent("Saving…")
  const retry = saveAttempt(2)
  expect(retry.simulateFailure).toBe(false)
  act(retry.succeed)

  expect(first.rule).toMatchObject({ scope: "de", threshold: 90 })
  expect(onSaved).toHaveBeenCalledExactlyOnceWith(first.rule)
  expect(status).toHaveTextContent("Saved. Germany · forecast attainment below 90.0%.")
})

test("a successful save calls onSaved once", async () => {
  const { user, onSaved } = renderSheet()
  await user.click(screen.getByRole("button", { name: "Save alert" }))
  const save = saveAttempt(1)
  expect(save.simulateFailure).toBe(false)
  act(save.succeed)

  expect(onSaved).toHaveBeenCalledExactlyOnceWith(save.rule)
  expect(save.rule).toMatchObject({
    scope: "de",
    measure: "attainment",
    direction: "below",
    threshold: 95,
    frequency: "month-end",
  })
  expect(screen.getByRole("status")).toHaveTextContent("Saved. Germany · forecast attainment below 95.0%.")
})

test("unmounting during a save prevents a late success from adding a rule", async () => {
  const { user, onSaved, unmount } = renderSheet()
  await user.click(screen.getByRole("button", { name: "Save alert" }))
  expect(saveStarted).toHaveBeenCalledOnce()

  const save = saveAttempt(1)
  unmount()
  expect(save.cancel).toHaveBeenCalledTimes(1)
  act(save.succeed)

  expect(onSaved).not.toHaveBeenCalled()
})

test("a duplicate rule sets the scope error and saves nothing", async () => {
  const existing: AlertRule = {
    id: "r1",
    scope: "de",
    measure: "attainment",
    direction: "below",
    threshold: 90,
    frequency: "weekly",
  }
  const { user, onSaved } = renderSheet({ saved: [existing] })
  const newId = vi.spyOn(crypto, "randomUUID")
  await user.click(screen.getByRole("button", { name: "Save alert" }))

  const scope = screen.getByRole("combobox", { name: "Scope" })
  expect(await screen.findByText(/You already watch this measure and direction/)).toBeInTheDocument()
  expect(scope).toHaveAttribute("aria-invalid", "true")
  expect(saveStarted).not.toHaveBeenCalled()
  expect(onSaved).not.toHaveBeenCalled()
  expect(newId).not.toHaveBeenCalled()
  expect(screen.queryByRole("button", { name: "Retry" })).toBeNull()
})

test("only changes that resolve a rejected duplicate clear the scope warning", async () => {
  const { user, showSaved } = renderSheet()
  const save = screen.getByRole("button", { name: "Save alert" })
  const scope = screen.getByRole("combobox", { name: "Scope" })
  const threshold = screen.getByRole("textbox", { name: "Threshold" })
  function expectClear() {
    expect(scope).toHaveAttribute("aria-invalid", "false")
    expect(scope).not.toHaveAttribute("aria-describedby")
    expect(screen.queryByText(/You already watch/)).not.toBeInTheDocument()
  }

  await user.click(save)
  const first = saveAttempt(1)
  expectClear()
  act(first.succeed)
  showSaved([first.rule])
  expectClear()

  await user.click(save)
  expect(scope).toHaveFocus()
  await user.click(screen.getByRole("radio", { name: "Weekly digest" }))
  expect(scope).toHaveAccessibleDescription(/You already watch/)
  await user.clear(threshold)
  expect(scope).toHaveAccessibleDescription(/You already watch/)
  await user.type(threshold, "85")
  expect(scope).toHaveAccessibleDescription(/You already watch/)

  await user.click(screen.getByRole("radio", { name: "Rises above" }))
  expectClear()
  await user.click(screen.getByRole("radio", { name: "Falls below" }))
  await user.click(save)
  expect(scope).toHaveAccessibleDescription(/You already watch/)
  await user.click(screen.getByRole("radio", { name: "YoY growth" }))
  expectClear()

  await user.click(screen.getByRole("radio", { name: "Forecast attainment" }))
  await user.click(save)
  expect(scope).toHaveAccessibleDescription(/You already watch/)
  await user.selectOptions(scope, "fr")
  expectClear()
  await user.selectOptions(scope, "de")
  await user.click(save)
  expect(scope).toHaveAccessibleDescription(/You already watch/)
  await user.click(screen.getByRole("button", { name: /^Remove Germany/ }))
  showSaved([])
  expectClear()
  expect(scope).toHaveFocus()
  expect(saveStarted).toHaveBeenCalledOnce()
})

test("retry saves the failed rule without carrying over a duplicate error from an edited draft", async () => {
  const { user, showSaved } = renderSheet({ failSaves: true })
  const save = screen.getByRole("button", { name: "Save alert" })
  const scope = screen.getByRole("combobox", { name: "Scope" })
  await user.click(save)
  const first = saveAttempt(1)
  act(first.fail)
  const other: AlertRule = { ...first.rule, id: "other", scope: "fr" }
  showSaved([other])
  await user.selectOptions(scope, "fr")
  await user.click(save)
  expect(scope).toHaveAccessibleDescription(/You already watch/)

  await user.click(screen.getByRole("button", { name: "Retry" }))
  const retry = saveAttempt(2)
  expect(retry.rule).toEqual(first.rule)
  expect(scope).toHaveAttribute("aria-invalid", "false")
  act(retry.succeed)
  showSaved([other, first.rule])
  expect(scope).toHaveValue("fr")
  expect(scope).not.toHaveAttribute("aria-describedby")
})

test("late callbacks cannot replace a retry or append a rule twice", async () => {
  const { user, onSaved } = renderSheet({ failSaves: true })
  await user.click(screen.getByRole("button", { name: "Save alert" }))
  const first = saveAttempt(1)
  act(first.fail)

  const threshold = screen.getByRole("textbox", { name: "Threshold" })
  await user.clear(threshold)
  await user.type(threshold, "80")
  await user.click(screen.getByRole("button", { name: "Retry" }))
  const retry = saveAttempt(2)
  expect(retry.rule).toEqual(first.rule)
  act(() => {
    first.succeed()
    first.fail()
  })
  expect(onSaved).not.toHaveBeenCalled()
  expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled()

  act(retry.succeed)
  act(() => {
    retry.succeed()
    retry.fail()
  })
  expect(onSaved).toHaveBeenCalledExactlyOnceWith(first.rule)
  expect(screen.getByRole("status")).toHaveTextContent("Saved.")
  expect(screen.queryByRole("alert")).toBeNull()
})

test("removing only the last saved rule clears its confirmation", async () => {
  const { user, showSaved, onRemoved } = renderSheet()
  await user.click(screen.getByRole("button", { name: "Save alert" }))
  const { rule, succeed } = saveAttempt(1)
  act(succeed)
  showSaved([rule, { ...rule, id: "other", scope: "fr" }])

  await user.click(screen.getByRole("button", { name: /^Remove France/ }))
  expect(onRemoved).toHaveBeenCalledWith("other")
  expect(screen.getByRole("status")).toHaveTextContent("Saved. Germany")
  await user.click(screen.getByRole("button", { name: /^Remove Germany/ }))
  expect(onRemoved).toHaveBeenCalledWith(rule.id)
  expect(screen.getByRole("status")).toBeEmptyDOMElement()
})

const alertForm = () => {
  const button = screen.getByRole("button", { name: "Save alert" })
  const form = button.closest("form")
  if (!form) throw new Error("Expected the alert form")
  return form
}

test("two submits before React renders start just one save", async () => {
  const { onSaved } = renderSheet()
  const form = alertForm()
  await act(async () => {
    fireEvent.submit(form)
    fireEvent.submit(form)
  })
  expect(saveStarted).toHaveBeenCalledOnce()
  act(saveAttempt(1).succeed)
  expect(onSaved).toHaveBeenCalledTimes(1)
})

test("closing during validation cannot start a save after unmount", async () => {
  const { unmount, onSaved } = renderSheet()
  const form = alertForm()
  await act(async () => {
    fireEvent.submit(form)
    unmount()
  })
  expect(saveStarted).not.toHaveBeenCalled()
  expect(onSaved).not.toHaveBeenCalled()
})
