import { expect, test } from '@playwright/test'

test('home page renders the monthly summary shell', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.app-header__title')).toHaveText('记账本')
  await expect(page.locator('.summary-card__label')).toContainText('结余')
  await expect(page.getByText('记支出')).toBeVisible()
  await expect(page.locator('.month-switcher__label')).toBeVisible()
})

test('bill list page exposes search and filters', async ({ page }) => {
  await page.goto('/#/bills')
  await expect(page.locator('.bills__search input')).toBeVisible()
  await expect(page.locator('.chips__item')).toHaveCount(3)
})
