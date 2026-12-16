// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import PageError from "@/app/error";
import GlobalError from "@/app/global-error";
import { Recovery } from "@/components/recovery";
import { WebVitals } from "@/components/web-vitals";

const register = vi.hoisted(() =>
  vi.fn<(report: (value: object) => void) => void>(),
);
vi.mock("next/web-vitals", () => ({ useReportWebVitals: register }));

const events: unknown[] = [];
function collect(event: Event) {
  if (event instanceof CustomEvent) events.push(event.detail);
}

beforeEach(() => {
  window.addEventListener("market-ops:telemetry", collect);
});

afterEach(() => {
  window.removeEventListener("market-ops:telemetry", collect);
  cleanup();
  events.length = 0;
  register.mockClear();
});

test("the same reporter accepts only named, finite measurements and omits navigation details", () => {
  const ui = render(<WebVitals />);
  const report = register.mock.calls[0]?.[0];
  if (!report) throw new Error("Missing Web Vitals reporter");
  ui.rerender(<WebVitals />);
  expect(register).toHaveBeenLastCalledWith(report);
  const names = ["LCP", "INP", "CLS", "FCP", "TTFB"];
  for (const name of names) {
    report({
      name,
      value: 0,
      id: "private",
      navigationURL: "/?search=Germany",
      entries: [{ target: "private question" }],
    });
  }
  report({ name: "CLS", value: Number.NaN });
  report({ name: "FCP", value: Infinity });
  report({ name: "LCP", value: "123" });
  report({ name: "private question", value: 10 });
  expect(events).toEqual(
    names.map((name) => ({ type: "vital", name, value: 0 })),
  );
});

test("the page fallback reports once, focuses the heading and retries without disclosing the exception", async () => {
  const user = userEvent.setup();
  const retry = vi.fn();
  render(
    <StrictMode>
      <PageError error={new Error("Internal detail")} retry={retry} />
    </StrictMode>,
  );
  expect(
    screen.getByRole("heading", { name: "We couldn’t load this view" }),
  ).toHaveFocus();
  expect(screen.getByRole("alert")).toHaveTextContent(/current selection/);
  expect(document.body).not.toHaveTextContent("Internal detail");
  expect(events).toEqual([{ type: "render_error", boundary: "page" }]);
  await user.tab();
  expect(screen.getByRole("button", { name: "Try again" })).toHaveFocus();
  await user.keyboard("{Enter}");
  expect(retry).toHaveBeenCalledTimes(1);
});

test("the root fallback provides a complete English document independently of the failed layout", async () => {
  const user = userEvent.setup();
  const retry = vi.fn();
  const html = renderToStaticMarkup(
    <GlobalError error={{ digest: "private identifier" }} retry={retry} />,
  );
  expect(html).toContain('<html lang="en">');
  expect(html).toContain(
    "<title>Workspace unavailable · Market Operations</title>",
  );
  expect(html).toContain("<body>");
  expect(html).toContain("We couldn’t load the workspace");
  expect(html).not.toContain("private identifier");
  render(<Recovery boundary="root" retry={retry} />);
  await user.click(screen.getByRole("button", { name: "Try again" }));
  expect(events).toEqual([{ type: "render_error", boundary: "root" }]);
  expect(retry).toHaveBeenCalledTimes(1);
});
