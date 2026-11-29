// Recent reads in Import from page: a read is kept, listed for its compound, re-opened from the saved copy and deleted.
// Uses pasted text, so no site is contacted.
const { test, expect, API_HEADERS, closeDialog } = require('./fixtures');

const TEXT = `Readtide Overview
Readtide is a research compound described here at enough length to count as a real section of text on the page.

Readtide Storage
Keep the powder in the fridge and the mixed vial cold; use it within four weeks of mixing.`;

async function openTools(page, id) {
  await page.goto(`/#compounds/${id}`);
  await page.locator('.detail-head [data-action="edit"]').click();
  const form = page.locator('#modal-form');
  const tools = form.locator('details.form-tools');
  if (!(await tools.evaluate(d => d.open))) await tools.locator(':scope > summary').click();
  return form;
}

test('a read is kept, opened from the saved copy, and deleted', async ({ page, request }) => {
  const c = await (await request.post('/api/compounds', { headers: API_HEADERS, data: { name: 'E2E Readtide' } })).json();
  let form = await openTools(page, c.id);
  await form.locator('[data-pi-paste-open]').click();
  await form.locator('[data-pi-text]').fill(TEXT);
  await form.locator('[data-pi-source]').fill('https://reads.e2e.invalid/readtide');
  await form.locator('[data-pi-read-text]').click();
  await expect(form.locator('.pc-section[data-si]').first()).toBeVisible();
  const history = form.locator('[data-pi-history]');
  await expect(history.locator(':scope > details > summary')).toContainText('Recent reads (1');
  await closeDialog(page);

  form = await openTools(page, c.id);
  await expect(form.locator('#page-import-result .pc-section')).toHaveCount(0);
  await form.locator('[data-pi-history] > details > summary').click();
  const row = form.locator('[data-pi-history] [data-read-id]').first();
  await expect(row).toContainText('pasted text');
  await expect(row.locator('[data-pi-read-again]')).toHaveCount(0);  // pasted text can't be read live again
  await row.locator('[data-pi-read-open]').click();
  await expect(form.locator('.pi-saved')).toContainText('Saved copy from');
  await expect(form.locator('.pc-section', { hasText: 'Readtide Storage' })).toBeVisible();
  await form.locator('.pc-section', { hasText: 'Readtide Storage' }).locator('[data-target="storage"]').click();
  await expect(form.locator('[name="storage"]')).toHaveValue(/Keep the powder in the fridge/);

  await form.locator('[data-pi-history] [data-read-id]').first().locator('[data-pi-read-del]').click();
  await expect(form.locator('[data-pi-history] [data-read-id]')).toHaveCount(0);
  await closeDialog(page);
});
