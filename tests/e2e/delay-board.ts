import type { Page } from "@playwright/test"

export async function delayBoard(page: Page) {
  const held = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  await page.route("**/*", async (route) => {
    if (route.request().headers().rsc !== "1") return route.continue()
    const response = await route.fetch()
    held.resolve()
    await release.promise
    await route.fulfill({ response })
  })
  return { held: held.promise, release: release.resolve }
}
