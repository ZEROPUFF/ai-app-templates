import { expect, test } from '@playwright/test'

test('home page renders the app shell', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.app-header__title')).toHaveText('ApkFactoryApp')
  await expect(page.getByText('模板状态')).toBeVisible()
})
