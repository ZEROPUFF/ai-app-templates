import { expect, test } from '@playwright/test'

test('home page renders the finance dashboard', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.app-header__title')).toHaveText('财务管家')
  await expect(page.getByText('总资产（元）')).toBeVisible()
  await expect(page.getByText('最近账单')).toBeVisible()
})
