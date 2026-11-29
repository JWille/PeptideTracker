// Every tab renders something, without browser errors.
const { test, expect } = require('./fixtures');

const TABS = ['dashboard', 'inventory', 'orders', 'sources', 'compounds', 'protocols', 'log', 'calculator', 'settings'];

for (const tab of TABS) {
  test(`${tab} tab renders`, async ({ page }) => {
    await page.goto(`/#${tab}`);
    await expect(page.locator(`button[data-tab="${tab}"]`)).toBeVisible();
    await expect(page.locator('#view .card, #view table, #view section').first()).toBeVisible();
  });
}

test('demo banner is shown', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#demo-banner')).toContainText('Demo mode');
});
