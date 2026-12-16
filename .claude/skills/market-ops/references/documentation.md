# Module documentation

A reader should understand the module's role and execution before reaching its exports.

## Where

Give every TypeScript and JavaScript source module in `app/`, `components/`, `src/api/`, `server/`, `domain/` and `lib/` a header. The app entry, tests and files outside these source folders may omit the header.

The header is the only prose comment in project JavaScript and TypeScript. This includes declarations,
tests, tools, configuration, prototypes and embedded scripts. Preserve upstream attribution and functional
directives such as `// @vitest-environment jsdom` in the positions their tools require. Leave generated files alone.

## Shape

Start with the role. Add the other parts in this order only when they help the reader.

1. **Role.** Name the module's job in one sentence ending in a period.
2. **Ownership.** Explain what the main export owns and what callers can rely on.
3. **Flow.** For several stages or branches, draw the call path in ASCII. Number ordered stages.
4. **Failures.** Close with the outcomes callers observe on failure or cancellation.

A type, schema or data module ends after the role or one additional sentence.

## Syntax

- Put `/*` on line one and `*/` on its own line. Start prose in column zero without a leading star.
- Use backticks for identifiers. Indent diagrams four spaces. Use `|`, `|--`, `-->`, `+-->` and `v` for branches and flow.
- Allow at most 12 body lines including blanks, 115 columns per line and spaces for indentation.
- Leave a blank line after the header. In a client entry keep `"use client";` as the first statement,
  before any exports or imports. A comment above the directive leaves it in the directive prologue.

## Leave out

Omit argument and return lists, author, date, license boilerplate and change history. Preserve existing attribution.
Keep out function-level narration, workaround notes, implementation justifications, and lists of names already
visible in the imports and exports. Describe stages and outcomes instead of individual lines.

## Imports and exports

- Put one `export { … };` list before the imports. Mark each type with `type` and put types before values.
  Keep declarations local. Preserve the public names and aliases. Keep private helpers out of the list.
- Use named exports. Where Next.js requires a default page or layout, export the local component as
  `default` in the list. Route handlers expose named HTTP methods. Keep defaults required by configuration loaders
  and preserve public aliases. Retain direct declarations where Next.js
  requires static analysis of route segment settings such as `runtime`.
- Use `@lib`, `@domain`, `@server`, `@api`, `@desk` and `@ui` aliases according to [tsconfig.json](../../../../tsconfig.json).
  Import directly from the owner. Keep type-only imports explicit so client modules can use server model
  shapes without pulling the dataset into the bundle.
- Preserve side-effect import order and individual Reicon entry points in the [icon catalog](../../../../components/ui/icons.ts).
  Avoid new re-export barrels. Review changed exports with their callers on both sides of a server/client boundary.

## Example

The [copilot hook](../../../../components/desk/use-copilot.ts) exposes a type and a value. Its header explains
what happens to work that outlives an action.

```ts
/*
The copilot conversation and its active reader.

Each question gets a fresh run id, even when the user repeats the same question.

    ask
        |-- 1. halt        cancel the previous read
        |-- 2. dispatch    append the new turn
        +--> 3. readChat   deliver events for this run

Stop keeps the partial text. Reset clears the thread. Both cancel the active read.
*/

"use client";

export { type Copilot, useCopilot };
```

## Check

Run the bundled [header checker](../scripts/check_header.py) from the repository root for each changed header.

```sh
python3 .claude/skills/market-ops/scripts/check_header.py lib/future.ts
```

The checker validates delimiters, line count, width and indentation. Review the wording, directive placement,
comment policy and export list separately. Run the [project checks](verify.md) for source changes.
