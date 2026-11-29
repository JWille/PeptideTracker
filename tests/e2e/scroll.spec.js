// Long lists keep their place: after Pull one, after saving an edit, and when opening a group. A new tab starts at the top.
const { test, expect, API_HEADERS, closeDialog } = require('./fixtures');

const listTop = page => page.locator('#tbl-inventory > .table-wrap').evaluate(w => w.scrollTop);
const toBottom = page => page.locator('#tbl-inventory > .table-wrap').evaluate(w => { w.scrollTop = w.scrollHeight; return w.scrollTop; });

test('the inventory list keeps its scroll position after Pull one and after saving an edit', async ({ page, request }) => {
  for (let i = 0; i < 25; i++) {
    await request.post('/api/inventory', { headers: API_HEADERS, data: { item: `Scroll filler ${String(i).padStart(2, '0')}`, on_hand_count: 3, strength: 5, unit: 'mg' } });
  }
  await page.goto('/#inventory');
  await expect(page.locator('#tbl-inventory tbody tr').first()).toBeVisible();
  const bottom = await toBottom(page);
  expect(bottom).toBeGreaterThan(200);  // the list really scrolls

  await page.locator('#tbl-inventory [data-action="open-vial"]').last().click();
  await expect(page.locator('#toast')).toContainText('Pulled one');
  await expect.poll(() => listTop(page)).toBeGreaterThan(bottom - 60);

  const before = await toBottom(page);
  await page.locator('#tbl-inventory tbody tr[data-id]').last().click();
  await page.locator('#modal-form [data-card-edit]').click();
  await page.locator('#modal-form [name="notes"]').fill('edited at the bottom of the list');
  await page.locator('#modal-form').getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('#modal')).toBeHidden();
  await expect.poll(() => listTop(page)).toBeGreaterThan(before - 60);

  // another tab and back starts at the top again
  await page.locator('button[data-tab="orders"]').click();
  await expect(page.locator('#tbl-orders')).toBeVisible();
  await page.locator('button[data-tab="inventory"]').click();
  await expect(page.locator('#tbl-inventory > .table-wrap')).toBeVisible();
  expect(await listTop(page)).toBe(0);
  await closeDialog(page).catch(() => {});
});
