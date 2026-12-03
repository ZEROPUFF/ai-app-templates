import { expect, test } from '@playwright/test'

test('home page renders the ledger shell', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.app-header__title')).toHaveText('简记账')
  await expect(page.getByText('记支出')).toBeVisible()
  await expect(page.getByText('当前余额（元）')).toBeVisible()
})
