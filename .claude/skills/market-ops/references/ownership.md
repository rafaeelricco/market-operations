# Code ownership

Trace one action from entry to result. Identify who decides, who performs the effect and who owns its lifetime.
Consult the [domain map](domain.md) before adding a helper, schema or store.

## Modules

- Keep private types, decisions and helpers with the caller. Extract for a distinct responsibility, a dependency
  boundary or a second consumer of the same rule. A large cohesive file is fine.
- Keep schemas, limits and conversions with the feature defining them. Import its public names directly.
  See [documentation](documentation.md) for module headers and exports.
- Declare the smallest typed operation a consumer needs beside it. Supply concrete dependencies where the
  feature is wired. Break cycles by passing an operation there. Shared infrastructure stays independent of features.

## In this repo

| Location           | Responsibility                                                                                                                    |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| `app/`             | Compose the page and wire server reads. Keep the chat route a fixture backend within the [contract](../../../../CONTRACT.md).     |
| `components/desk/` | Feature views and hooks. The server Board builds frame models. Client owners handle input, focus, subscriptions and cancellation. |
| `components/ui/`   | Reusable primitives and the icon catalog. Accept props and callbacks. Keep feature dependencies out.                              |
| `domain/`          | Pure market decisions, shared types, labels and reporting rules. API types may be imported with `import type`.                    |
| `server/`          | Server-only reads and models. Only catalog and metrics read data.json. Board and the page consume runtime values.                 |
| `src/api/`         | Shared wire schemas and the cancellable client reader. The route owns fixtures.                                                   |
| `lib/`             | Reusable abstractions independent of the product, UI and platform.                                                                |
| `tests/`           | Vitest decision, integration and component tests. Playwright journeys live in `tests/e2e/`.                                       |

Use direct aliases from [tsconfig](../../../../tsconfig.json). Check [ESLint](../../../../eslint.config.mjs)
when moving imports. Keep the `server-only` marker on model modules. Client frames import model types only.
Keep Desk-specific work beside its owner. Introduce a shared service when separate screens need the same workflow.

## Desk features

- [Desk](../../../../components/desk/desk.tsx) owns the shell's state and focus across board changes.
  [Navigation](../../../../components/desk/navigation.tsx) renders the sidebar, header and reporting controls.
  Keep the panel and Attention feed beside the shell since both connect multiple features.
- Group the [alert sheet](../../../../components/desk/alerts/alert-sheet.tsx) with its save hook and operation.
  Keep conversation components, questions and the active reader hook in [copilot](../../../../components/desk/copilot/).
  Mount the hook in Desk so a panel change preserves the thread.
- Keep each chart with its interactive frame and any layout calculations in the same feature folder.
  Use [revenue](../../../../components/desk/revenue/) as the example. The server `-chart` module renders SVG,
  the client `-frame` module owns interaction and `-layout` holds shared geometry where needed.
  Keep [ECharts](../../../../components/desk/echarts.tsx) and other cross-feature renderers at the Desk root.

When [complexity](functions.md#cognitive-complexity) exceeds 10, keep extracted decisions and components
private to the module first. Promote them when another consumer or a dependency boundary requires it.

## One owner per lifetime

- Start with a named view and local logic. Derive display values during render. Keep transient input in the
  component, shared interactions in the nearest common owner and shareable selections in the [URL](pages.md).
- Keep pure transitions separate from effects. Views dispatch actions. The hook or component that starts work
  owns its cancellation. Features receive dependencies from their host and never import the host.
- The server page wires the read. Let the model builder choose scope, ranking and comparison, and let
  `metrics` own indexed lookups. Give a read only read capabilities. Call operations directly from the route
  or owner. Avoid a forwarding service that repeats their signatures.
- A change to a wire shape spans the schema, producer, decoder, decision, renderer and tests. Review both
  directions and verify the actual request and response together.

## Reorganizing code

For a proposal show the target tree and identify what moves, merges or disappears and why. For an approved
move update all consumers together, including tests, aliases and documentation. Preserve external contracts
and persisted formats unless the task changes them. Check for stale imports, collisions and dependency cycles.
