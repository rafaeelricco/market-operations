import data from "@/data.json";

export type MonthlyRevenue = {
  period: string;
  actual: number;
  forecast: number;
};

export function monthlyRevenue(marketId?: string): MonthlyRevenue[] {
  const months = data.meta.periods.map((period) => ({ period, actual: 0, forecast: 0 }));
  const byPeriod = new Map(months.map((month) => [month.period, month]));

  for (const row of data.series) {
    if (marketId && row.marketId !== marketId) continue;
    const month = byPeriod.get(row.period);
    if (!month) throw new Error(`Unexpected period: ${row.period}`);
    month.actual += row.actual;
    month.forecast += row.forecast;
  }
  return months;
}
