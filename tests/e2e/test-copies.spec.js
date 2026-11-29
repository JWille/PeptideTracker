// Saved copies of tests are optional and quiet: a folded "Keep a local copy" on the card and in the form, a small mark
// in the list once saved. Uses a .invalid address, so no real lab site is contacted.
const { test, expect, API_HEADERS } = require('./fixtures');

// 1x1 PNG
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

async function newOrder(request, product) {
  const url = `https://lab.invalid/tests/e2e-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const res = await request.post('/api/orders', { headers: API_HEADERS,
    data: { order_date: '2026-11-01', product, test1: url, received: true } });
  expect(res.ok()).toBeTruthy();
  return { id: (await res.json()).id, url };
}

test('card offers a folded, optional copy; adding one shows it on the card and marks the list', async ({ page, request }) => {
  const { id } = await newOrder(request, 'Semaglutide 10mg');
  await page.goto('/#orders');
  const row = page.locator(`tr[data-id="${id}"]`);
  await expect(row.locator('.tc-mark')).toHaveCount(0);  // nothing shown while there is no copy
  await row.click();

  const offer = page.locator('#modal-form details.tc-offer');
  await expect(offer.locator('summary')).toHaveText('Keep a local copy (optional)');
  await expect(offer.locator('[data-tc-save]')).toBeHidden();  // folded away until asked for
  await offer.locator('summary').click();

  // The app can't reach the site: the reason shows quietly inside the unfolded options.
  page.expectedErrors.push(/status of 400/);
  await offer.locator('[data-tc-save]').click();
  await expect(page.locator('#modal-form details.tc-offer[open] .tc-why')).toBeVisible();

  await page.locator('#modal-form [data-tc-file]').setInputFiles({ name: 'coa.png', mimeType: 'image/png', buffer: PNG });
  const saved = page.locator('#modal-form .tc-block.saved');
  await expect(saved).toContainText('Saved copy');
  await expect(saved).toContainText('image');
  await expect(saved.locator('img.tc-preview')).toBeVisible();
  await expect(saved.getByRole('link', { name: 'Saved copy', exact: true })).toHaveAttribute('href', /^\/test-copies\/[0-9a-f]{32}\.png$/);

  await page.evaluate(() => document.getElementById('modal').close());
  await expect(page.locator(`tr[data-id="${id}"] .tc-mark`)).toHaveText('📄');
});

test('edit form shows the optional copy under the test field, and Remove takes a copy away', async ({ page, request }) => {
  const { id, url } = await newOrder(request, 'Tirzepatide 10mg');
  await page.goto('/#orders');
  await page.locator(`tr[data-id="${id}"]`).click();
  await page.locator('#modal-form [data-card-edit]').click();
  const form = page.locator('#modal-form');
  await expect(form.locator('h2')).toHaveText('Edit order');
  await expect(form.locator('.tc-form details.tc-offer summary')).toContainText('Keep a local copy of lab.invalid');

  await request.post('/api/test-copies/upload', { headers: API_HEADERS, data: { url, name: 'coa.png', data: PNG.toString('base64') } });
  await page.evaluate(() => document.getElementById('modal').close());
  await page.reload();
  await page.locator(`tr[data-id="${id}"]`).click();
  await page.locator('#modal-form .tc-block.saved').getByRole('button', { name: 'Remove' }).click();
  await expect(page.locator('#modal-form details.tc-offer')).toBeVisible();
});

test('Settings keeps the try-all scan folded under Advanced', async ({ page, request }) => {
  await newOrder(request, 'Metformin 500mg');
  await page.goto('/#settings');
  const card = page.locator('#tc-card');
  await expect(card).toContainText('Optional local copies');
  await expect(card.locator('[data-tc-backup]')).toBeHidden();
  await card.locator('.tc-advanced > summary').click();
  await expect(card.locator('[data-tc-backup]')).toBeVisible();
});
