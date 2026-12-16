"use client";

import { useEffect, useRef } from "react";
import { init, use as registerCharts } from "echarts/core";
import { LineChart } from "echarts/charts";
import { GridComponent, TooltipComponent } from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
import { formatPeriod, usd } from "@/lib/format";
import type { MonthlyRevenue } from "@/lib/revenue";

registerCharts([LineChart, GridComponent, TooltipComponent, SVGRenderer]);

export function RevenueChart({ months }: { months: MonthlyRevenue[] }) {
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const styles = getComputedStyle(element);
    const chart = init(element, undefined, { renderer: "svg" });
    chart.setOption({
      animation: false,
      color: ["--color-chart-1", "--color-chart-2"].map((key) => styles.getPropertyValue(key)),
      grid: { top: 16, left: 56, right: 30, bottom: 32 },
      textStyle: { fontFamily: styles.fontFamily, color: styles.color },
      tooltip: { trigger: "axis", confine: true, valueFormatter: usd.format },
      xAxis: {
        type: "category",
        data: months.map(({ period }) => formatPeriod(period)),
        boundaryGap: false,
        axisTick: { show: false },
        axisLine: { show: false },
        axisLabel: { hideOverlap: true, margin: 14 },
      },
      yAxis: {
        type: "value",
        scale: true,
        splitNumber: 4,
        axisLabel: { formatter: (value: number) => `$${+(value / 1e6).toFixed(2)}M` },
      },
      series: [
        { name: "Actual", type: "line", showSymbol: false, lineStyle: { width: 3 },
          areaStyle: { opacity: 0.06 }, data: months.map((m) => m.actual) },
        { name: "Forecast", type: "line", showSymbol: false, lineStyle: { type: "dashed" },
          data: months.map((m) => m.forecast) },
      ],
    });
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(element);
    return () => {
      observer.disconnect();
      chart.dispose();
    };
  }, [months]);

  return <div ref={container} aria-hidden="true" className="h-64 text-muted-foreground sm:h-80" />;
}
