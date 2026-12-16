# Names

## Rules

Readers trust the name before they read the body.

- Values and pure functions: named for what they return. `total(order)` or
  `totalOf(order)`, not `getTotal`.
- Verbs only for effects: `saveOrder`, `sendEmail`. They show where the code
  touches the outside world.
- Edge conversions: `parseOrder`, `toDto`, `fromRow`, or the schema the
  project uses to decode and encode.
- Predicates: `isExpired`, `hasAccess`.
- Vague words (`handle`, `process`, `manage`, `data`, `info`, `util`) mean the
  thing has no single job yet. Find the job first.
- Read a module name with its folder. Use a short noun for a concept (`orders/projection/titles`) and a
  verb and object for an action (`orders/command/renameOrder`). Keep the part that distinguishes neighboring
  modules. A suffix such as `.store` earns its place only when the module actually builds a store.
