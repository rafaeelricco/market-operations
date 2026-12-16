# Parse at the edge

Decode raw input into the narrowest useful value as it enters the program. Keep the raw representation at
the boundary. Preserve distinctions the contract cares about, including absent fields, unknown ids and zero.
If inner code repeats a check, first examine the decoder and its return type.

## Choose the boundary

| Input            | Owner and outcome                                                                                                                                                                                                                                                    |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shipped dataset  | [ids.ts](../../../../domain/ids.ts) defines literal sets and guards. [catalog.ts](../../../../server/catalog.ts) and [metrics.ts](../../../../server/metrics.ts) use `expectId` when building indexes. Reject missing, duplicate or unknown keys before aggregating. |
| Country outlines | [world.ts](../../../../components/desk/map/world.ts) parses the file once with an exhaustive Zod record keyed by market id.                                                                                                                                          |
| URL              | [query.ts](../../../../components/desk/query.ts) owns `viewParsers` and `viewOf`. A valid market wins over a region. With neither, use the portfolio. Run the same parsers on both sides of the [page boundary](pages.md).                                           |
| Alert fields     | [alertDraft](../../../../domain/alerts.ts) converts threshold text into a number and owns range errors. Preview and submit each use the same schema at their entry point. A parsed draft needs no second parse.                                                      |
| Chat POST        | The [route](../../../../app/api/chat/route.ts) catches invalid JSON at the read, then validates with `chatRequest.safeParse`. Bad input becomes HTTP 400. Shipped fixtures are parsed when the module loads.                                                         |
| SSE              | [readChat](../../../../src/api/read-chat.ts) buffers complete frames. `eventOf` decodes JSON and validates `chatEvent` before dispatch. Keep token whitespace. Stop at malformed input.                                                                                  |
| Citation         | [evidenceOf](../../../../domain/citations.ts) resolves the optional wire fields into typed evidence. Preserve the source number and a readable fallback for unknown or conflicting ids.                                                                              |

## Preserve meaning

An absent market query can mean portfolio. An unknown market on a citation cannot justify a portfolio link.
A missing citation period can default to the latest period only on an otherwise valid address. An empty
citation stays unresolved. See [citations](stream.md#citations).

Use Zod `safeParse` for recoverable input problems and translate failures where the caller needs a
[typed outcome](errors.md). Use `parse` for shipped data whose invalidity should halt initialization.
Infer input and output types from the same schema when a transformation changes the representation.
Encode at the corresponding exit, for example `queryOf(view)` before a URL update.
