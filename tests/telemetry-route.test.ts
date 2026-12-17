import { afterEach, beforeEach, expect, test, vi } from "vitest"
import { POST } from "@/app/api/telemetry/route"

const log = vi.spyOn(console, "info")

beforeEach(() => {
  log.mockImplementation(() => undefined)
})

afterEach(() => {
  log.mockReset()
})

const post = (body: string | null) => POST(new Request("http://localhost/api/telemetry", { method: "POST", body }))

function loggedLines(): unknown[] {
  return log.mock.calls.map((line) => {
    expect(line).toEqual([expect.any(String)])
    return JSON.parse(String(line[0]))
  })
}

test.each([
  ["a Web Vital", { type: "vital", name: "LCP", value: 812.5 }],
  ["a zero layout shift", { type: "vital", name: "CLS", value: 0 }],
  ["a render error with a digest", { type: "render_error", boundary: "page", digest: "2847105936" }],
  ["a render error with a 64-character digest", { type: "render_error", boundary: "root", digest: "d".repeat(64) }],
  ["a render error without a digest", { type: "render_error", boundary: "root" }],
])("accepts %s and logs one line holding the parsed signal", async (_, signal) => {
  const response = await post(JSON.stringify(signal))
  expect(response.status).toBe(204)
  expect(await response.text()).toBe("")
  expect(loggedLines()).toStrictEqual([{ source: "market-ops", ...signal }])
})

test("a beacon sent as text/plain is read as JSON", async () => {
  const signal = { type: "vital", name: "FCP", value: 240 }
  const request = new Request("http://localhost/api/telemetry", {
    method: "POST",
    body: new Blob([JSON.stringify(signal)], { type: "text/plain;charset=UTF-8" }),
  })
  expect((await POST(request)).status).toBe(204)
  expect(loggedLines()).toStrictEqual([{ source: "market-ops", ...signal }])
})

test.each([
  ["a text value", '{"type":"vital","name":"LCP","value":"1"}'],
  ["an infinite value", '{"type":"vital","name":"LCP","value":1e999}'],
  ["a missing value", '{"type":"vital","name":"LCP","value":null}'],
  ["an unknown metric", '{"type":"vital","name":"private question","value":1}'],
  ["a URL beside a vital", '{"type":"vital","name":"LCP","value":1,"url":"/?search=Germany"}'],
  ["a URL beside a render error", '{"type":"render_error","boundary":"page","url":"/?search=Germany"}'],
  ["a message beside a render error", '{"type":"render_error","boundary":"page","message":"Internal detail"}'],
  ["an unknown boundary", '{"type":"render_error","boundary":"desk"}'],
  ["a 65-character digest", JSON.stringify({ type: "render_error", boundary: "page", digest: "d".repeat(65) })],
  ["a numeric digest", '{"type":"render_error","boundary":"page","digest":2847105936}'],
  ["an unknown signal", '{"type":"click","target":"private"}'],
  ["a JSON string", '"vital"'],
  ["invalid JSON", "{"],
  ["an empty body", ""],
  ["no body", null],
])("rejects %s without logging", async (_, body) => {
  const response = await post(body)
  expect(response.status).toBe(400)
  expect(await response.text()).toBe("")
  expect(log).not.toHaveBeenCalled()
})
