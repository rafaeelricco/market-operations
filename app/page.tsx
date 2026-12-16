import { ChartNoAxesCombined, CalendarDays } from "lucide-react";
import data from "@/data.json";
import { MarketFilter } from "@/components/market-filter";
import { RevenueChart } from "@/components/revenue-chart";
import { formatPeriod, usd } from "@/lib/format";
import { monthlyRevenue } from "@/lib/revenue";

const markets = data.markets.map(({ id, name }) => ({ id, name }));

export default async function Home({ searchParams }: PageProps<"/">) {
  const { market } = await searchParams;
  const selected = markets.find(({ id }) => id === market);
  const months = monthlyRevenue(selected?.id);
  const latest = months[months.length - 1];

  if (!latest) throw new Error("Missing reporting periods");
  return (
    <>
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-4 sm:px-8">
          <ChartNoAxesCombined aria-hidden className="text-primary" />
          <span className="font-semibold tracking-tight">Market Operations</span>
          <span className="ml-auto flex items-center gap-2 text-sm text-muted-foreground">
            <CalendarDays aria-hidden size={16} />
            {formatPeriod(latest.period)}
          </span>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-8 sm:py-12">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-[28px] font-semibold tracking-tight">
            {selected?.name ?? "Portfolio"} overview
          </h1>
          <MarketFilter markets={markets} />
        </div>
        <section className="rounded-xl border bg-card p-4 shadow-xs sm:p-7">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-sm font-medium text-muted-foreground">
                Revenue · {formatPeriod(latest.period)}
              </h2>
              <p className="mt-1 text-3xl font-semibold tracking-tight">{usd.format(latest.actual)}</p>
            </div>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <span className="w-5 border-t-[3px] border-chart-1" /> Actual
              <span className="ml-3 w-5 border-t-2 border-dashed border-chart-2" /> Forecast
            </div>
          </div>
          <RevenueChart months={months} />
          <details className="mt-4 border-t pt-4 text-sm">
            <summary className="w-fit cursor-pointer font-medium text-primary">Monthly data</summary>
            <table className="mt-3 w-full text-right tabular-nums">
              <caption className="sr-only">Monthly revenue in USD</caption>
              <thead><tr><th className="text-left">Month</th><th>Actual</th><th>Forecast</th></tr></thead>
              <tbody>
                {months.map(({ period, actual, forecast }) => (
                  <tr key={period} className="border-t">
                    <th scope="row" className="py-2 text-left font-normal">{formatPeriod(period)}</th>
                    <td>{usd.format(actual)}</td>
                    <td>{usd.format(forecast)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </section>
      </main>
    </>
  );
}
