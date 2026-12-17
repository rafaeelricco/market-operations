import { expect, test, type Page } from "@playwright/test"

const salesRecord = (page: Page) => page.getByRole("region", { name: "Sales record", exact: true })

async function ask(page: Page, question: string) {
  const input = page.getByRole("textbox", { name: "Ask the copilot" })
  await input.fill(question)
  await input.press("Enter")
  const answer = page.getByRole("article", { name: `Answer to: ${question}` })
  await expect(answer.getByRole("button", { name: "Copy", exact: true })).toBeVisible({ timeout: 15_000 })
  return answer
}

async function openCopilot(page: Page, url: string) {
  await page.goto(url)
  await page.getByRole("navigation", { name: "Monitor" }).getByRole("button", { name: "Copilot" }).click()
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await openCopilot(page, "/?product=calyx&period=2025-07")
})

test("a market name cannot override dates outside the demo", async ({ page }) => {
  await expect(page.getByText(/prepared answers.*Say “here” or “this month” to ask about the current view/)).toBeVisible()
  for (const question of ["Will sales in Germany grow in 2027?", "Forecast for Germany in Sept 2026", "How will Germany perform in six months?"]) {
    const answer = await ask(page, question)
    await expect(answer).toContainText("No answer")
    await expect(answer).toContainText("May 2026")
    await expect(answer.getByRole("region", { name: "Sales records" })).toHaveCount(0)
    await expect(answer).not.toContainText("High confidence")
  }
})

test("an unsupported metric gets suggestions without regional sales evidence", async ({ page }) => {
  const answer = await ask(page, "Compare APAC and Europe on profit margin")
  await expect(answer).toContainText("No cited data")
  await expect(answer).toContainText("I don’t have a prepared answer")
  await expect(answer).not.toContainText("11.5%")
  await expect(answer.getByRole("region", { name: "Sales records" })).toHaveCount(0)
})

test("a mismatched month offers a supported question without claiming an unrelated decline", async ({ page }) => {
  const may = await ask(page, "Why did Germany’s revenue dip in May 2026?")
  await expect(may).toContainText("Low confidence")
  await expect(may).toContainText("No cited data")
  await expect(may).toContainText("Why did Germany’s revenue dip in March 2026?")
  await expect(may).not.toContainText("narrow the question")
  await expect(may).not.toContainText("$452,949")
  await expect(may.getByRole("region", { name: "Sales records" })).toHaveCount(0)

  const march = await ask(page, "Why did Germany’s revenue dip in March 2026?")
  await expect(march.getByText("Copilot", { exact: true })).toBeVisible()
  await expect(march).toContainText("High confidence")
  const scope = march.getByText("Germany · Feb – Mar 2026", { exact: true })
  await expect(scope).toBeVisible()
  expect(await scope.evaluate((label) => label.scrollWidth <= label.clientWidth)).toBe(true)
  await march.getByRole("button", { name: /^Source 2, Germany/ }).click()
  await expect(salesRecord(page).getByText("Source data", { exact: true })).toBeVisible()
  await expect(salesRecord(page)).toContainText("$1,211,930")
})

test("quarter-to-date totals and monthly flags open distinct source records", async ({ page }) => {
  const answer = await ask(page, "Which markets are at risk this quarter, and why?")
  await expect(answer).toContainText("$121,110 above forecast")
  await expect(answer).toContainText("United Kingdom ($117,597 below forecast)")
  const record = salesRecord(page)
  await answer.getByRole("button", { name: /^Source 3, United Kingdom/ }).click()
  await expect(record).toContainText("At risk")
  await expect(record).toContainText("$2,068,011")
  await expect(record).toContainText("−$117,597")
  await expect(page).not.toHaveURL(/product=calyx/)
  await answer.getByRole("button", { name: /^Source 1, Portfolio/ }).click()
  await expect(record).toContainText("Portfolio · Apr 2026")
  await expect(record).not.toContainText("Snapshot")
})

test("a low-confidence answer stays in the conversation after opening its source and asking again", async ({ page }) => {
  const miss = await ask(page, "What is behind the forecast miss?")
  await expect(miss).toContainText("Low confidence")
  await miss.getByRole("button", { name: /^Source 1, Portfolio/ }).click()
  await expect(salesRecord(page)).toContainText("+$101,971")

  const followUp = await ask(page, "Will sales grow next year?")
  await expect(followUp).toContainText("No answer")
  await expect(miss).toBeVisible()
})

test("“here” and “this month” are answered from the view the question was asked in", async ({ page }) => {
  const question = "Why did revenue dip here this month?"
  await openCopilot(page, "/?market=de&period=2026-03")
  await expect(page.getByText("Sent with your question: Germany · Mar 2026", { exact: true })).toBeVisible()
  const germany = await ask(page, question)
  await expect(germany.getByText("Copilot", { exact: true })).toBeVisible()
  await expect(germany.getByText("AI-generated", { exact: true })).toBeVisible()
  await expect(germany.getByText("Asked from Germany · Mar 2026", { exact: true })).toBeVisible()
  const sources = germany.getByRole("region", { name: "Sales records" }).getByRole("button")
  await expect(sources).toHaveCount(3)
  await expect(sources.nth(1)).toHaveAccessibleName("Open source 2 Germany · Mar 2026")

  await openCopilot(page, "/?market=fr&period=2026-03")
  const france = await ask(page, question)
  await expect(france.getByText("Asked from France · Mar 2026", { exact: true })).toBeVisible()
  await expect(france).toContainText("No cited data")
  await expect(france.getByRole("region", { name: "Sales records" })).toHaveCount(0)
})
