/*
The Desk reports local performance measurements and which fallback rendered.
Only named metrics and finite values cross this boundary. Navigation URLs and raw errors stay out of the event.
*/

"use client";

export { type Boundary, WebVitals, reportBoundary };

import { useReportWebVitals } from "next/web-vitals";

type Boundary = "page" | "root";
const VITALS = ["LCP", "INP", "CLS", "FCP", "TTFB"] as const;
type Signal =
  | { type: "vital"; name: (typeof VITALS)[number]; value: number }
  | { type: "render_error"; boundary: Boundary };

function emit(detail: Signal) {
  window.dispatchEvent(new CustomEvent("market-ops:telemetry", { detail }));
}

const reportVital: Parameters<typeof useReportWebVitals>[0] = (metric) => {
  const name = VITALS.find((key) => key === metric.name);
  if (name && Number.isFinite(metric.value)) {
    emit({ type: "vital", name, value: metric.value });
  }
};

function reportBoundary(boundary: Boundary) {
  emit({ type: "render_error", boundary });
}

function WebVitals() {
  useReportWebVitals(reportVital);
  return null;
}
