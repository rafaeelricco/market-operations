import { expect, test, type Page } from "@playwright/test"

const markets = (page: Page) => page.getByRole("region", { name: "Markets", exact: true })
const marketFilter = (page: Page) => page.getByRole("searchbox", { name: "Filter markets by name" })
const revenue = (page: Page) => markets(page).getByRole("columnheader", { name: "Revenue", exact: true })
const watchlist = (page: Page) => markets(page).getByRole("button", { name: "Watchlist", exact: true })
const copyButton = (page: Page) => page.getByRole("button", { name: "Copy link to this view" })

function trackBoardRequests(page: Page) {
  const requests: string[] = []
  page.on("request", (request) => {
    if (request.headers().rsc === "1") requests.push(request.url())
  })
  return requests
}

async function stubClipboard(page: Page) {
  await page.addInitScript(() => {
    let copied = ""
    Object.defineProperty(navigator, "clipboard", {
      value: {
        async writeText(text: string) {
          copied = text
        },
        readText: async () => copied,
      },
    })
  })
}

async function copyLink(page: Page) {
  await copyButton(page).click()
  await expect(page.getByRole("status").filter({ hasText: "Link copied" })).toBeAttached()
  return page.evaluate(() => navigator.clipboard.readText())
}

test.use({ viewport: { width: 1440, height: 900 } })

test("Attention keeps a shared filter across tabs, reload and board history", async ({ page, context }) => {
  await stubClipboard(page)
  await page.goto("/?region=eu&show=watchlist")
  const panel = page.getByRole("complementary", { name: "Attention and copilot" })
  const atRisk = panel.getByRole("button", { name: "At risk", exact: true })
  const rows = panel.getByRole("listitem")
  await atRisk.click()
  await expect(rows).toHaveCount(4)
  await expect(panel).toContainText("4 of 6 markets shown")
  await panel.getByRole("button", { name: "Copilot", exact: true }).click()
  await panel.getByRole("button", { name: "Attention", exact: true }).click()
  await expect(atRisk).toHaveAttribute("aria-pressed", "true")
  const link = await copyLink(page)
  expect(new URL(link).searchParams.get("attention")).toBe("at_risk")

  const fresh = await context.newPage()
  await fresh.goto(link)
  await expect(fresh.getByRole("button", { name: "At risk", exact: true })).toHaveAttribute("aria-pressed", "true")
  await expect(fresh.getByRole("heading", { name: "Europe", level: 1 })).toBeVisible()
  await fresh.close()

  await panel.getByRole("button", { name: "France", exact: true }).click()
  await expect(page).toHaveURL(/market=fr/)
  await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false")
  await panel.getByRole("button", { name: "Off track" }).click()
  await expect(rows).toHaveCount(2)
  await page.reload()
  await expect(rows).toHaveCount(2)
  await page.goBack()
  await expect(rows).toHaveCount(4)
  await page.goForward()
  await expect(rows).toHaveCount(2)
  await panel.getByRole("button", { name: "All", exact: true }).click()
  await expect(rows).toHaveCount(6)
  await expect(page).not.toHaveURL(/attention=/)
  await expect(page).toHaveURL(/show=watchlist/)
})

test("filtering Attention while a reporting month loads keeps the new figures and the filter", async ({ page }) => {
  await page.goto("/?mode=analyst&market=de")
  const held = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  await page.route("**/*", async (route) => {
    if (route.request().headers().rsc !== "1") return route.continue()
    const response = await route.fetch()
    held.resolve()
    await release.promise
    await route.fulfill({ response })
  })

  try {
    await page.getByLabel("Reporting month").selectOption("2026-03")
    await held.promise
    await page.getByRole("button", { name: "Off track", exact: true }).click()
    await expect(page).toHaveURL(/attention=off_track/)
  } finally {
    release.resolve()
  }
  await expect(page.getByRole("region", { name: "Figures", exact: true })).toContainText("$1,211,930")
  await expect(page.getByRole("button", { name: "Off track", exact: true })).toHaveAttribute("aria-pressed", "true")
  await expect(page).toHaveURL(/period=2026-03/)
  await expect(page).toHaveURL(/attention=off_track/)
})

test("a copied link reproduces the Watchlist and sort without changing totals", async ({ page, context }) => {
  await stubClipboard(page)
  await page.goto("/?mode=analyst&fail=1#desk")
  await expect(page.getByRole("region", { name: "Figures", exact: true })).toContainText("$22,850,419")
  const requests = trackBoardRequests(page)
  const historyLength = await page.evaluate(() => window.history.length)

  await watchlist(page).click()
  await marketFilter(page).fill("Germany")
  await revenue(page).getByRole("button").click()
  const url = new URL(await copyLink(page))
  expect(Object.fromEntries(url.searchParams)).toMatchObject({
    fail: "1",
    mode: "analyst",
    show: "watchlist",
    search: "Germany",
    sort: "actual.desc",
  })
  expect(url.hash).toBe("#desk")
  await expect(page).toHaveURL(/sort=actual\.desc/)
  expect(await page.evaluate(() => window.history.length)).toBe(historyLength)
  expect(requests).toEqual([])

  const fresh = await context.newPage()
  await fresh.goto(url.href)
  await expect(watchlist(fresh)).toHaveAttribute("aria-pressed", "true")
  await expect(marketFilter(fresh)).toHaveValue("Germany")
  await expect(markets(fresh).getByRole("row")).toHaveCount(2)
  await expect(markets(fresh).getByRole("row", { name: /Germany/ })).toBeVisible()
  await expect(revenue(fresh)).toHaveAttribute("aria-sort", "descending")
  await expect(fresh.getByRole("region", { name: "Figures", exact: true })).toContainText("$22,850,419")
  await fresh.close()
})

test("a refresh keeps the original window in this tab only", async ({ page, context }) => {
  await page.goto("/?mode=analyst&product=calyx&region=eu&period=2025-06&from=2025-06&months=6&search=Germany&sort=actual.desc&show=watchlist")
  await page.getByRole("button", { name: "Explain" }).first().click()
  await page.getByRole("button", { name: /^Source 2,/ }).click({ timeout: 15_000 })
  await expect(page.getByRole("region", { name: "Sales record", exact: true })).toContainText("$1,211,930")
  const evidenceUrl = page.url()
  await expect.poll(() => page.evaluate(() => window.history.state?.evidenceOrigin)).toContain("from=2025-06")
  await page.reload()
  const back = page.getByRole("button", { name: "Back to Europe" })
  await expect(back).toBeVisible()
  await back.click()
  await expect(marketFilter(page)).toHaveValue("Germany")
  await expect(page).toHaveURL(/period=2025-06/)
  await expect(page).toHaveURL(/from=2025-06/)
  await expect(page).toHaveURL(/region=eu/)
  await expect(page).toHaveURL(/product=calyx/)
  await expect(revenue(page)).toHaveAttribute("aria-sort", "descending")

  const separate = await context.newPage()
  await separate.goto(evidenceUrl)
  await expect(separate.getByRole("button", { name: "Back to Germany" })).toBeVisible()
  await expect(separate).not.toHaveURL(/region=eu|product=calyx|from=2025-06/)
  await separate.close()
})

test("a map drill shares all three markets and preserves them through history", async ({ page, context }) => {
  await stubClipboard(page)
  await page.goto("/?mode=analyst&region=latam")
  const radar = page.getByRole("region", { name: "Market comparison" })
  const ranks = /Brazil ranks.*Mexico ranks.*China ranks/
  await radar.getByRole("button", { name: "Add comparison" }).click()
  await radar.getByLabel("Third market").selectOption("cn")
  await expect(radar.getByRole("img")).toHaveAccessibleName(ranks)
  await expect(page).toHaveURL(/compare2=cn/)
  const region = page.url()

  const map = page.getByRole("region", { name: "Geography" })
  const brazil = map.getByRole("button", { name: /^Brazil,/ })
  await brazil.press("Enter")
  await expect(page).toHaveURL(/market=br/)
  await expect(brazil).toHaveAttribute("aria-pressed", "true")
  await expect(radar.getByRole("img")).toHaveAccessibleName(ranks)
  await radar.getByRole("button", { name: "Show ranks as a table" }).click()
  await expect(radar.getByRole("columnheader")).toHaveText(["Measure", "Brazil", "Mexico", "China"])
  const drill = page.url()
  const link = await copyLink(page)
  const selection = { mode: "analyst", market: "br", compare: "mx", compare2: "cn" }
  for (const url of [drill, link]) expect(Object.fromEntries(new URL(url).searchParams)).toEqual(selection)
  const fresh = await context.newPage()
  await fresh.goto(link)
  await expect(fresh.getByRole("region", { name: "Market comparison" }).getByRole("img")).toHaveAccessibleName(ranks)
  await fresh.close()

  await page.reload()
  await expect(radar.getByRole("img")).toHaveAccessibleName(ranks)
  await page.goBack()
  await expect(page).toHaveURL(region)
  await expect(page.getByLabel("Region or market")).toHaveValue("latam")
  await expect(radar.getByRole("img")).toHaveAccessibleName(ranks)
  await page.goForward()
  await expect(page).toHaveURL(drill)
  await expect(page.getByLabel("Region or market")).toHaveValue("br")
  await expect(radar.getByRole("img")).toHaveAccessibleName(ranks)
})

test("selecting Mexico on the map keeps all three markets on return to LATAM and the next drill", async ({ page }) => {
  await page.goto("/?mode=analyst&market=br&compare=mx&compare2=cn")
  const map = page.getByRole("region", { name: "Geography" })
  const mexico = map.getByRole("button", { name: /^Mexico,/ })
  await mexico.press("Enter")
  const radar = page.getByRole("region", { name: "Market comparison" })
  await expect(radar.getByRole("img")).toHaveAccessibleName(/Mexico ranks.*Brazil ranks.*China ranks/)
  expect(Object.fromEntries(new URL(page.url()).searchParams)).toMatchObject({ market: "mx", compare: "br", compare2: "cn" })
  await mexico.press("Enter")
  await expect(page).toHaveURL(/region=latam/)
  await expect(radar.getByRole("img")).toHaveAccessibleName(/Brazil ranks.*Mexico ranks.*China ranks/)
  const brazil = map.getByRole("button", { name: /^Brazil,/ })
  await brazil.press("Enter")
  await expect(brazil).toHaveAttribute("aria-pressed", "true")
  await expect(radar.getByRole("img")).toHaveAccessibleName(/Brazil ranks.*Mexico ranks.*China ranks/)
  expect(Object.fromEntries(new URL(page.url()).searchParams)).toMatchObject({ market: "br", compare: "mx", compare2: "cn" })
})

test("drilling into the third market on the heatmap retains the regional primary", async ({ page }) => {
  await page.goto("/?mode=analyst&region=apac&compare2=in")
  await page.getByRole("button", { name: /^India, March 2026,/ }).press("Enter")
  const radar = page.getByRole("region", { name: "Market comparison" })
  await expect(radar.getByRole("img")).toHaveAccessibleName(/India ranks.*China ranks.*Japan ranks/)
  expect(Object.fromEntries(new URL(page.url()).searchParams)).toMatchObject({ market: "in", compare: "cn", compare2: "jp", period: "2026-03" })
  const india = page.getByRole("region", { name: "Geography" }).getByRole("button", { name: /^India,/ })
  await india.press("Enter")
  await expect(page).toHaveURL(/region=apac/)
  await expect(radar.getByRole("img")).toHaveAccessibleName(/Japan ranks.*China ranks.*India ranks/)
  expect(Object.fromEntries(new URL(page.url()).searchParams)).toMatchObject({ region: "apac", compare: "cn", compare2: "in", period: "2026-03" })
})
