// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { expect, test } from "vitest";
import { MarketFilter } from "@/components/market-filter";

test("reads the URL and clears the market without dropping other filters", async () => {
  const user = userEvent.setup();
  const urls: string[] = [];
  render(
    <NuqsTestingAdapter
      searchParams="?market=de&view=analyst"
      onUrlUpdate={({ queryString }) => urls.push(queryString)}
    >
      <MarketFilter markets={[{ id: "de", name: "Germany" }]} />
    </NuqsTestingAdapter>,
  );

  const select = screen.getByRole("combobox", { name: "Market" });
  expect(select).toHaveDisplayValue("Germany");
  await user.selectOptions(select, "All markets");
  expect(urls).toEqual(["?view=analyst"]);
});
