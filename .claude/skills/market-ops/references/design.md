# Design

Use the [Desk reference](design-system.md) for visual intent and interaction requirements.
The [app theme](../../../../app/globals.css), [installed components](#components) and
[view parsers](../../../../components/desk/query.ts) own the implementation. Keep prototype CSS, imports, scripts and URL
examples out of product code.

## Tokens and utilities

- Use semantic Tailwind utilities from `@theme`. Place a gray `bg-surface-2` frame over `bg-canvas`, inset
  `bg-surface` by 4px and use `bg-recessed` for tracks. Use `text-ink`, `text-ink-2`, `text-muted`, `border-line`
  and `border-line-strong`. Primary actions use `bg-action`. Shared shadcn names map to these tokens.
- Reserve lime for selection and citations. Pair `bg-lime` with `text-lime-ink` and use `bg-lime-soft` for selected
  rows. Use positive, negative and warning roles with a sign, label or glyph. Keep [chart marks](data-views.md)
  legible without color. Avoid gradients, side stripes, glows, decorative pills, emoji and uppercase eyebrows.
- Use the 4px spacing grid. Controls are 32px or 28px compact. Corners nest from `rounded-frame` (14px) to
  `rounded-inset` (10px), `rounded-control` (8px) and `rounded-chip` (6px). Use `shadow-ring` for separation,
  `shadow-raised` for a raised selection and `shadow-floating` for overlays.
- Set page titles and figures in Geist (`font-display`, medium). Use Inter (`font-sans`) for UI and tables.
  Keep tabular numbers and normal tracking below 20px. The app uses the light theme.
- Check a utility against the theme before using it. Avoid raw hex, palette ramps and invented tokens. Keep
  component styles in utilities and reserve global CSS for tokens, base styles and shared primitives.
  Use [cn](../../../../components/ui/utils.ts) with the caller's `className` last. Test custom utilities for merge conflicts.

## Components

Compose existing pieces first. Extend a shared primitive only when its behavior belongs to all callers.

| Module                                                      | Use                                                                                                                                       |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| [Desk frame](../../../../components/desk/frame.tsx)         | `Frame` for titled sections and tools, `StatusMark` for status, and `Delta` for signed changes.                                           |
| [NativeSelect](../../../../components/ui/native-select.tsx) | Native choices with `NativeSelectOption` and `NativeSelectOptGroup`. Pair each control with its label.                                    |
| [Toggle](../../../../components/ui/toggle.tsx)              | Segmented choices with roving keyboard focus. [IconSwap](../../../../components/ui/icon-swap.tsx) switches two views with `aria-pressed`. |
| [GlideList](../../../../components/ui/glide-list.tsx)       | Style table rows or `data-glide-item` entries. Mark the selected entry with `data-selected` and expose its semantic state.                |
| [Tooltips](../../../../components/ui/tooltip.tsx)           | Mount once. Use `data-tip` and optional `data-tip-key` for delayed labels, [Kbd](../../../../components/ui/kbd.tsx) for shortcuts.        |
| [Spark](../../../../components/desk/spark-chart.tsx)        | Render trends on the server with an accessible summary of the selected month and range.                                                   |

The [navigation rail](../../../../components/desk/navigation.tsx) owns the product mark.
Import icons through [icons.ts](../../../../components/ui/icons.ts). Add individual Reicon exports from
`reicon-react/icons/<Name>` and reuse each glyph consistently. Use 16px icons or 14px in dense rows.
Hide decorative icons with `aria-hidden`. Supply icon-only controls with accessible names independent of tooltips.

For a new primitive, check the [Fluid registry configuration](../../../../components.json), then adapt the
installed component in `components/ui/` to the app's tokens, icons and accessibility conventions.

## Layout and states

- Reflow frames at the sheet's container width. Paired frames stack below 720px. The panel docks from 1100px
  viewport width and floats below it. Below 768px navigation uses a drawer. Check narrow and wide layouts
  with real figures and long labels ([verify](verify.md)).
- Use [surfaceStep](../../../../components/desk/surface.ts) for overlays. Keep the background inert for a modal, focus inside
  it while open and restore focus on close. Expose current navigation with `aria-current` and toggles with
  `aria-pressed`. Keep the global 2px focus outline or an equally visible replacement.
- Use `hover:` for pointer feedback and `ease-desk` for transitions. Keep reduced-motion feedback immediate,
  without travel or smooth scrolling. Never rely on an animation deadline to finish an action.
- Show disabled reasons, lower opacity and use a disabled cursor. Pair `aria-invalid` with a described message
  and the destructive ring. Announce progress through `role="status"` and actionable errors through
  `role="alert"`. Offer a way out of empty states and keep unrelated controls usable.

## Shared decisions

Propose an unfamiliar screen or interaction before building it. For a change to a shared token or a mismatch
between the theme and reference, explain the impact and resolve it with the user if outside the approved scope.
Keep unrelated screens unchanged.
