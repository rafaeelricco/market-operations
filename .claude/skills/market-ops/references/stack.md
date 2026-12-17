# Stack

Check [package.json](../../../../package.json), [TypeScript aliases](../../../../tsconfig.json) and the
nearest implementation. Use strict TypeScript, Next.js App Router and React with the versions installed here.

## Next 16

Follow [AGENTS.md](../../../../AGENTS.md). Before writing code, read the relevant guide in
`node_modules/next/dist/docs/` and heed deprecations. Start with `app/getting-started/server-and-client-components.md`,
`layouts-and-pages.md` or `route-handlers.md` in that directory as appropriate. Page `searchParams` and `params`
are promises. `pnpm typecheck` runs `next typegen` for route-aware types such as `PageProps<"/">`.

## Patterns and where they live here

| Concern                          | Use                                                                                                                                   |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Domain code                      | `@domain/<module>` from the [domain map](domain.md)                                                                                   |
| Functional values and async work | `@lib/<module>` resolves to `lib/`. See [lib](lib.md)                                                                                 |
| Page data                        | Server model builders and serializable props. Keep the fact table on the server                                                       |
| Shared selection                 | nuqs with [view parsers and transitions](pages.md). Import shared parser factories and loaders from `nuqs/server`, hooks from `nuqs`  |
| Local interaction                | React state for local facts, reducers for transitions, refs for imperative handles                                                    |
| Validation                       | Zod at the [edge](edge.md), React Hook Form with `zodResolver` for [alerts](forms.md)                                                 |
| Assistant                        | Streaming POST via injected `fetch`, shared Zod schemas and a cancellable [reader](stream.md)                                         |
| Presentation                     | Tailwind, Fluid/shadcn primitives and Reicon via `components/ui/icons.ts`. Follow [design](design.md) and [data views](data-views.md) |

## Conventions

- Use the existing tags. A turn and an alert submission have `status`, an input or failure has `type`, and
  the answer has `kind`. Preserve tags on the wire.
- Keep the owner's absence semantics. A null view product means all products. A missing previous month is
  a valid `null`. Keep omitted fields distinct from explicit nulls when decoding. Pass plain data across the React boundary.
- Model recoverable failures as values. Use a local union for fallible decisions and `Future` for
  work with a typed rejection or cancellation. Use [`Stream<E, T>`](lib.md#stream) for successive values.
  Keep native promises at framework and platform boundaries.
- Use the closed id sets and `Period` in `domain/ids.ts`. Round at display time through `domain/format.ts`.
- Use the project [import and export conventions](documentation.md). Inspect the actual module before
  assuming a helper or component exists.

## React

Derive values during render. Start user actions in event handlers. Reserve effects for external synchronization,
such as a modal dialog, a subscription or a mounted resource. Keep acquisition and cleanup together.
For work started by an event, retain its cancel handle and clean up when the owner unmounts.
Wait for real completion signals. The route's simulated token pacing is a fixture behavior.
