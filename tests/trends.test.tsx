// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { createLoader } from "nuqs/server";
import { afterEach, expect, test } from "vitest";
import { Spark } from "@desk/frame";
import { Kpis } from "@desk/kpis";
import { MarketsFrame } from "@desk/markets";
import { viewOf, viewParsers } from "@desk/query";
import { ViewProvider } from "@desk/use-view";
import { dollars, percent } from "@domain/format";
import { kpisModel, marketsModel } from "@server/overview";

const load = createLoader(viewParsers);
afterEach(cleanup);

test("KPI trends describe their own year and the selected month in the correct units", () => {
  const query = "?market=de&period=2026-03&months=6";
  render(
    <NuqsTestingAdapter searchParams={query}>
      <ViewProvider>
        <Kpis model={kpisModel(viewOf(load(query)))} />
      </ViewProvider>
    </NuqsTestingAdapter>,
  );

  const trend = (name: string) =>
    within(screen.getByRole("region", { name })).getByRole("img");
  expect(trend("Revenue")).toHaveAccessibleName(
    "Revenue for Germany, 12-month trend, down overall. $1,914,010 in June 2025 to $1,676,586 in May 2026. Low $1,211,930, high $2,074,059. Selected March 2026, $1,211,930.",
  );
  expect(trend("Forecast attainment")).toHaveAccessibleName(
    /Forecast attainment for Germany, 12-month trend, up overall.*Low 91\.1%, high 92\.7%.*Selected March 2026, 92\.2%/,
  );
  expect(trend("Year over year")).toHaveAccessibleName(
    /Year-over-year revenue growth for Germany.*Low −31\.0%, high \+0\.4%.*Selected March 2026, −31\.0%/,
  );
  expect(screen.getAllByRole("img")).toHaveLength(3);
});

test("each market row retains its button and names its revenue trend at the first month", () => {
  const query = "?market=de&period=2024-06&mode=analyst";
  const model = marketsModel(viewOf(load(query)));
  render(
    <NuqsTestingAdapter searchParams={query}>
      <ViewProvider>
        <MarketsFrame model={model} dense />
      </ViewProvider>
    </NuqsTestingAdapter>,
  );

  for (const market of model.rows) {
    const row = within(
      screen.getByRole("row", { name: new RegExp(`^${market.name} `) }),
    );
    expect(row.getByRole("button", { name: market.name })).toHaveAttribute(
      "aria-pressed",
      String(market.id === model.selected),
    );
    const trend = row.getByRole("img");
    expect(trend).toHaveAccessibleName(
      new RegExp(`^${market.name} revenue, 12-month trend`),
    );
    expect(trend.getAttribute("aria-label")).toContain(
      `in May 2025. Low ${dollars(Math.min(...market.spark))}, high ${dollars(Math.max(...market.spark))}. Selected June 2024, ${dollars(market.actual)}.`,
    );
  }
});

test("equal endpoints with a zero in between describe the range and preserve the zero", () => {
  render(
    <Spark
      label="Attainment"
      values={[80, 0, 80]}
      selected={1}
      period="2025-01"
      format={percent}
      baseline={100}
    />,
  );
  expect(screen.getByRole("img")).toHaveAccessibleName(
    "Attainment, 3-month trend, no net change. 80.0% in December 2024 to 80.0% in February 2025. Low 0.0%, high 80.0%. Selected January 2025, 0.0%.",
  );
});

test("an empty series explains the missing trend without announcing a zero", () => {
  render(
    <Spark
      label="Revenue"
      values={[]}
      selected={0}
      period="2026-05"
      format={dollars}
    />,
  );
  expect(screen.queryByRole("img")).toBeNull();
  expect(screen.getByText("Revenue trend unavailable.")).toBeInTheDocument();
});
