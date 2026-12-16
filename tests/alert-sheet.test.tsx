// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { failure } from "@lib/error";
import type { Future } from "@lib/future";
import { AlertSheet } from "@desk/alerts";
import { catalog } from "@server/catalog";
import type { AlertRule, AlertSaveFailure } from "@domain/alerts";
import type { MarketSnapshot } from "@domain/catalog";

type Pending = {
  rule: AlertRule;
  settle(): void;
  succeed(): void;
  fail(): void;
  cancel(): void;
};
const pending: Pending[] = [];

vi.mock("@desk/save-alert", () => ({
  saveAlert: (
    rule: AlertRule,
    options: { fail: boolean },
  ): Pick<Future<AlertSaveFailure, AlertRule>, "fork"> => ({
    fork(reject, resolve) {
      const succeed = () => resolve(rule);
      const fail = () => reject(failure("unavailable"));
      const cancel = vi.fn();
      pending.push({
        rule,
        settle: options.fail ? fail : succeed,
        succeed,
        fail,
        cancel,
      });
      return cancel;
    },
  }),
}));

function activeSave(): Pending {
  const save = pending.at(-1);
  if (!save) throw new Error("Expected an active alert save");
  return save;
}

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal(
    this: HTMLDialogElement,
  ) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.open = false;
  };
});

beforeEach(() => {
  pending.length = 0;
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const settleAll = () =>
  act(() => {
    pending.splice(0).forEach((p) => p.settle());
  });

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
];

const sheet = (props: Partial<Parameters<typeof AlertSheet>[0]> = {}) => {
  const onSaved = vi.fn<(rule: AlertRule) => void>();
  const onRemoved = vi.fn<(id: string) => void>();
  const dialog = (saved: AlertRule[]) => (
    <AlertSheet
      catalog={catalog}
      snapshots={snapshots}
      place={{ type: "market", id: "de" }}
      saved={saved}
      onSaved={onSaved}
      onRemoved={onRemoved}
      failSaves={false}
      onClose={vi.fn()}
      {...props}
    />
  );
  const { rerender, unmount } = render(dialog([]));
  return {
    onSaved,
    onRemoved,
    unmount,
    showSaved: (saved: AlertRule[]) => rerender(dialog(saved)),
    user: userEvent.setup(),
  };
};

test("a threshold of 180 for attainment shows the range error on the field", async () => {
  const { user } = sheet();
  const threshold = screen.getByRole("textbox", { name: "Threshold" });
  await user.clear(threshold);
  await user.type(threshold, "180");
  await user.click(screen.getByRole("button", { name: "Save alert" }));

  expect(
    await screen.findByText("Choose a value from 50.0% to 150.0%"),
  ).toBeInTheDocument();
  expect(threshold).toHaveAttribute("aria-invalid", "true");
  expect(pending).toHaveLength(0);
});

test("the preview counts the markets the draft would trigger", () => {
  sheet({ place: { type: "portfolio" } });
  expect(
    screen.getByText(/of 2 markets would trigger in May 2026/),
  ).toHaveTextContent("1 of 2 markets");
  expect(
    screen.getByRole("list", { name: "Markets that would trigger" }),
  ).toHaveTextContent("Germany92.0%");
});

test("a failed save shows Saving, then the failure, keeps the draft, and Retry saves it", async () => {
  const { user, onSaved } = sheet({ failSaves: true });
  const form = alertForm();
  const status = screen.getByRole("status");
  const threshold = screen.getByRole("textbox", { name: "Threshold" });
  const simulation = screen.getByRole("checkbox", {
    name: "Simulate a failed save",
  });
  await user.clear(threshold);
  await user.type(threshold, "90");
  await user.click(screen.getByRole("button", { name: "Save alert" }));

  expect(form).toHaveAttribute("aria-busy", "true");
  expect(threshold).toBeDisabled();
  expect(simulation).toBeDisabled();
  expect(screen.getByRole("button", { name: "Done" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Close alerts" })).toBeDisabled();
  expect(status).toHaveTextContent(
    "Saving… Germany · forecast attainment below 90.0%.",
  );
  expect(screen.getByRole("list", { name: "Active alerts" })).toHaveTextContent(
    "Saving…",
  );
  settleAll();

  expect(screen.getByRole("alert")).toHaveTextContent(
    "Alerts are unavailable right now.",
  );
  expect(
    screen.queryByRole("list", { name: "Active alerts" }),
  ).not.toBeInTheDocument();
  expect(form).toHaveAttribute("aria-busy", "false");
  expect(status).toBeEmptyDOMElement();
  expect(threshold).toBeEnabled();
  expect(threshold).toHaveValue("90");
  expect(simulation).not.toBeChecked();
  expect(onSaved).not.toHaveBeenCalled();

  await user.click(screen.getByRole("button", { name: "Retry" }));
  expect(screen.getByRole("list", { name: "Active alerts" })).toHaveTextContent(
    "Saving…",
  );
  settleAll();
  expect(onSaved).toHaveBeenCalledTimes(1);
  expect(onSaved.mock.calls[0]?.[0]).toMatchObject({
    scope: "de",
    threshold: 90,
  });
  expect(status).toHaveTextContent(
    "Saved. Germany · forecast attainment below 90.0%.",
  );
});

test("a successful save calls onSaved once", async () => {
  const { user, onSaved } = sheet();
  await user.click(screen.getByRole("button", { name: "Save alert" }));
  settleAll();

  expect(onSaved).toHaveBeenCalledTimes(1);
  expect(onSaved.mock.calls[0]?.[0]).toMatchObject({
    scope: "de",
    measure: "attainment",
    direction: "below",
    threshold: 95,
    frequency: "month-end",
  });
  expect(screen.getByRole("status")).toHaveTextContent(
    "Saved. Germany · forecast attainment below 95.0%.",
  );
});

test("unmounting during a save prevents a late success from adding a rule", async () => {
  const { user, onSaved, unmount } = sheet();
  await user.click(screen.getByRole("button", { name: "Save alert" }));
  expect(pending).toHaveLength(1);

  const save = activeSave();
  unmount();
  expect(save.cancel).toHaveBeenCalledTimes(1);
  settleAll();

  expect(onSaved).not.toHaveBeenCalled();
});

test("a duplicate rule sets the scope error and saves nothing", async () => {
  const existing: AlertRule = {
    id: "r1",
    scope: "de",
    measure: "attainment",
    direction: "below",
    threshold: 90,
    frequency: "weekly",
  };
  const { user, onSaved } = sheet({ saved: [existing] });
  const newId = vi.spyOn(crypto, "randomUUID");
  await user.click(screen.getByRole("button", { name: "Save alert" }));

  const scope = screen.getByRole("combobox", { name: "Scope" });
  expect(
    await screen.findByText(/You already watch this measure and direction/),
  ).toBeInTheDocument();
  expect(scope).toHaveAttribute("aria-invalid", "true");
  expect(pending).toHaveLength(0);
  expect(onSaved).not.toHaveBeenCalled();
  expect(newId).not.toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
});

test("late callbacks cannot replace a retry or append a rule twice", async () => {
  const { user, onSaved } = sheet({ failSaves: true });
  await user.click(screen.getByRole("button", { name: "Save alert" }));
  const first = activeSave();
  settleAll();

  const threshold = screen.getByRole("textbox", { name: "Threshold" });
  await user.clear(threshold);
  await user.type(threshold, "80");
  await user.click(screen.getByRole("button", { name: "Retry" }));
  const retry = activeSave();
  expect(retry.rule).toEqual(first.rule);
  act(() => {
    first.succeed();
    first.fail();
  });
  expect(onSaved).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();

  settleAll();
  act(() => {
    retry.succeed();
    retry.fail();
  });
  expect(onSaved).toHaveBeenCalledExactlyOnceWith(first.rule);
  expect(screen.getByRole("status")).toHaveTextContent("Saved.");
  expect(screen.queryByRole("alert")).toBeNull();
});

test("removing only the last saved rule clears its confirmation", async () => {
  const { user, showSaved, onRemoved } = sheet();
  await user.click(screen.getByRole("button", { name: "Save alert" }));
  const { rule } = activeSave();
  settleAll();
  showSaved([rule, { ...rule, id: "other", scope: "fr" }]);

  await user.click(screen.getByRole("button", { name: /^Remove France/ }));
  expect(onRemoved).toHaveBeenCalledWith("other");
  expect(screen.getByRole("status")).toHaveTextContent("Saved. Germany");
  await user.click(screen.getByRole("button", { name: /^Remove Germany/ }));
  expect(onRemoved).toHaveBeenCalledWith(rule.id);
  expect(screen.getByRole("status")).toBeEmptyDOMElement();
});

const alertForm = () => {
  const button = screen.getByRole("button", { name: "Save alert" });
  const form = button.closest("form");
  if (!form) throw new Error("Expected the alert form");
  return form;
};

test("two submits before React renders start just one save", async () => {
  const { onSaved } = sheet();
  const form = alertForm();
  await act(async () => {
    fireEvent.submit(form);
    fireEvent.submit(form);
  });
  expect(pending).toHaveLength(1);
  settleAll();
  expect(onSaved).toHaveBeenCalledTimes(1);
});

test("closing during validation cannot start a save after unmount", async () => {
  const { unmount, onSaved } = sheet();
  const form = alertForm();
  await act(async () => {
    fireEvent.submit(form);
    unmount();
  });
  expect(pending).toHaveLength(0);
  settleAll();
  expect(onSaved).not.toHaveBeenCalled();
});
