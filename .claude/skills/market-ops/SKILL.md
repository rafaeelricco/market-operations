---
name: market-ops
description: >
  Plan, implement, debug, refactor or review the Market Operations take-home.
  Use for the Next.js Desk, its market data, URL state, charts, alerts, streaming
  copilot, route handler and tests. Apply typed domain models, pure decisions
  and explicit effects across domain, server, API, Desk, UI and library modules.
---

# Market Operations

Start with the [workflow](references/flow.md), including for plans and reviews.
Read [ownership](references/ownership.md) for dependency boundaries.
Use the [domain map](references/domain.md) to find the existing owner and tests before introducing a type,
helper or dependency. Apply the [module documentation rules](references/documentation.md) when creating
modules or changing their responsibilities, comments, imports or exports.
Keep cognitive complexity at 10 or below per function, including library and test code.
Follow [functions](references/functions.md#cognitive-complexity) for violations.
Load only the references relevant to the change. Follow both sides of any client/server change.
