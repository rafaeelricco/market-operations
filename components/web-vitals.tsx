/*
The Desk reports performance measurements and which fallback rendered.
Only a named metric with a finite value, or a boundary name with its optional digest, crosses this boundary.
Navigation URLs, performance entries and raw errors stay out of the signal.

    emit
        |-- 1. dispatchEvent --> `market-ops:telemetry` on the window
        +--> 2. sendBeacon   --> the same signal as JSON to `/api/telemetry`

A browser without `sendBeacon`, or one that refuses the beacon, drops the signal without throwing.
*/

"use client"

export { type Boundary, WebVitals, reportBoundary }

import { useReportWebVitals } from "next/web-vitals"
import { type Signal, signal } from "@api/telemetry-contract"

type Boundary = Extract<Signal, { type: "render_error" }>["boundary"]

function beacon(body: string): boolean {
  try {
    return navigator.sendBeacon?.("/api/telemetry", body) ?? false
  } catch {
    return false
  }
}

function emit(detail: Signal) {
  window.dispatchEvent(new CustomEvent("market-ops:telemetry", { detail }))
  beacon(JSON.stringify(detail))
}

const reportVital: Parameters<typeof useReportWebVitals>[0] = (metric) => {
  const vital = signal.safeParse({ type: "vital", name: metric.name, value: metric.value })
  if (vital.success) emit(vital.data)
}

function reportBoundary(boundary: Boundary, digest?: string) {
  emit(digest === undefined ? { type: "render_error", boundary } : { type: "render_error", boundary, digest })
}

function WebVitals() {
  useReportWebVitals(reportVital)
  return null
}
