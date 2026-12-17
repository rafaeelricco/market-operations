/*
Read a point inside a mark or label using fractions of its width and height.
Playwright's hover action cannot target a preview that passes clicks through to the chart.
*/

export { pointIn }

import type { Locator } from "@playwright/test"

function pointIn(target: Locator, x = 0.5, y = 0.5) {
  return target.evaluate(
    (node, position) => {
      const box = node.getBoundingClientRect()
      return { x: box.left + box.width * position.x, y: box.top + box.height * position.y }
    },
    { x, y }
  )
}
