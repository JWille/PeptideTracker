// The Future Buys tab: add a deal with a picture and a source, see the days left, close it, paste a screenshot.
const { test, expect, API_HEADERS } = require('./fixtures');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const inDays = n => {  // local YYYY-MM-DD, like the date input
  const d = new Date(); d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

test('add a deal with several items, a picture and a source, then mark it bought', async ({ page, request }) => {
  await request.post('/api/sources', { headers: API_HEADERS, data: { name: 'E2E Deal Shop', icon: '🏷️' } });
  await page.goto('/#buys');
  await expect(page.locator('.tabs [data-tab="buys"]')).toContainText('Future Buys');
  await page.getByRole('button', { name: 'Add future buy' }).click();
  const form = page.locator('#modal-form');
  await expect(form.locator('h2')).toHaveText('Add future buy');
  await form.locator('[name="item"]').fill('E2E Kit deal');
  await form.locator('[name="source"]').selectOption('E2E Deal Shop');
  const row = n => form.locator('[data-bi-row]').nth(n);
  await row(0).locator('[data-c="item"]').fill('E2E GHK-Cu');
  await row(0).locator('[data-c="dose_text"]').fill('50mg');
  await row(0).locator('[data-c="quantity"]').fill('2');
  await row(0).locator('[data-c="price"]').fill('45');
  await row(0).locator('[data-c="price"]').press('Enter');  // Enter adds a line, it doesn't save
  await expect(form.locator('[data-bi-row]')).toHaveCount(2);
  await row(1).locator('[data-c="item"]').fill('E2E KPV');
  await row(1).locator('[data-c="price"]').fill('30');
  await form.getByRole('button', { name: 'Add item' }).click();
  await row(2).locator('[data-c="item"]').fill('E2E Skipped');
  await row(2).locator('[data-c="price"]').fill('500');
  await row(2).locator('[data-c="mark"]').selectOption('skip');
  await form.locator('[name="expires_on"]').fill(inDays(3));
  await form.locator('[name="link"]').fill('example.com/e2e-deal');
  await expect(form.locator('.img-pill')).toHaveCount(0);
  await form.locator('[data-img-file]').setInputFiles({ name: 'ad.png', mimeType: 'image/png', buffer: PNG });
  await expect(form.locator('.img-item')).toHaveCount(1);
  await expect(form.locator('.img-pill')).toHaveCount(0);  // no pill details on an ad picture
  await form.getByRole('button', { name: 'Save' }).click();

  const card = page.locator('.buy-card', { hasText: 'E2E Kit deal' });
  await expect(card).toBeVisible();
  await expect(card.locator('.badge')).toHaveText('3 days left');
  await expect(card.locator('.badge')).toHaveClass(/warn/);
  await expect(card).toContainText('E2E Deal Shop');
  await expect(card).toContainText('$120.00 total');  // 2 × 45 + 30; the skipped line isn't counted
  await expect(card.locator('.buy-lines li')).toHaveCount(3);
  await expect(card.locator('.buy-lines li.skip')).toContainText('E2E Skipped');
  await expect(card.locator('.buy-art img')).toHaveAttribute('src', /^\/images\//);
  await expect(card.getByRole('link', { name: /Open ad/ })).toHaveAttribute('href', 'https://example.com/e2e-deal');

  await card.click();
  await form.locator('[name="status"]').selectOption('bought');
  await form.getByRole('button', { name: 'Save' }).click();
  const closed = page.locator('.buy-closed');
  await expect(closed.locator('summary')).toContainText('Closed');
  await expect(closed.locator('.buy-card', { hasText: 'E2E Kit deal' })).toBeHidden();  // folded away
  await closed.locator('summary').click();
  await expect(closed.locator('.buy-card', { hasText: 'E2E Kit deal' }).locator('.badge')).toHaveText('Bought');
});

test('a pasted screenshot becomes the ad picture', async ({ page }) => {
  await page.goto('/#buys');
  await page.getByRole('button', { name: 'Add future buy' }).click();
  const form = page.locator('#modal-form');
  await form.locator('[name="item"]').fill('E2E Pasted deal');
  await form.locator('[data-bi-row] [data-c="item"]').fill('E2E Pasted item');
  await form.locator('[name="notes"]').focus();
  await page.evaluate(async b64 => {
    const bytes = Uint8Array.from(atob(b64), ch => ch.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], 'clip.png', { type: 'image/png' }));
    document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  }, PNG.toString('base64'));
  await expect(form.locator('.img-item')).toHaveCount(1);
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('.buy-card', { hasText: 'E2E Pasted deal' }).locator('.buy-art img')).toBeVisible();
  await expect(page.locator('.buy-card', { hasText: 'E2E Pasted deal' }).locator('.badge')).toHaveText('No end date');
});

test('compound page charts paid and quoted prices; a deal item shows the last price paid', async ({ page, request }) => {
  const post = (path, data) => request.post('/api/' + path, { headers: API_HEADERS, data });
  const c = await (await post('compounds', { name: 'E2E Pricetide' })).json();
  await post('orders', { order_date: '2026-01-05', product: 'E2E Pricetide', dose_text: '10mg', pack_size: '10', price: 100, source: 'E2E Price Shop' });
  await post('orders', { order_date: '2026-02-05', product: 'E2E Pricetide', dose_text: '10mg', pack_size: '10', price: 80, source: 'E2E Price Shop' });
  await post('future_buys', { item: 'E2E price deal', items: [{ item: 'E2E Pricetide', dose_text: '10mg', pack_size: '10', price: 60 }] });

  await page.goto(`/#compounds/${c.id}`);
  const sec = page.locator('#sec-prices');
  await expect(sec.locator('h2')).toHaveText('Price history');
  await expect(sec.locator('.price-chip', { hasText: 'Latest paid' })).toContainText('$0.800/mg');
  await expect(sec.locator('.price-chip', { hasText: 'Lowest quote' })).toContainText('$0.600/mg');
  await expect(sec.locator('svg.chart circle')).toHaveCount(3);
  await expect(sec.locator('svg.chart circle[fill="var(--surface)"]')).toHaveCount(1);  // the quote is hollow
  await sec.getByRole('button', { name: 'Per vial' }).click();
  await expect(page.locator('#sec-prices .price-chip', { hasText: 'Latest paid' })).toContainText('$8.00/vial');
  await page.locator('#sec-prices').getByRole('button', { name: 'Per mg' }).click();  // the toggle still works after a redraw
  await expect(page.locator('#sec-prices .price-chip', { hasText: 'Latest paid' })).toContainText('/mg');
  await page.locator('#sec-prices summary').click();
  await expect(page.locator('#sec-prices tbody tr')).toHaveCount(3);

  await page.goto('/#buys');
  await page.getByRole('button', { name: 'Add future buy' }).click();
  const row = page.locator('#modal-form [data-bi-row]').first();
  await row.locator('[data-c="item"]').fill('E2E Pricetide');
  await row.locator('[data-c="dose_text"]').fill('10mg');
  await row.locator('[data-c="pack_size"]').fill('10');
  await row.locator('[data-c="price"]').fill('72');
  await expect(row.locator('[data-bi-hint]')).toHaveText('Last paid $0.800/mg · this $0.720/mg, 10% lower');
  await expect(row.locator('[data-bi-hint]')).toHaveClass(/good/);
});
test('deals ending soon: tab count, Dashboard group and one desktop notification a day', async ({ page, request }) => {
  await page.addInitScript(() => {  // a stand-in for the browser's notifications that records what was shown
    window.__notes = [];
    window.Notification = class { constructor(title, opts) { window.__notes.push({ title, ...opts }); } close() {} };
    window.Notification.permission = 'granted';
    window.Notification.requestPermission = async () => 'granted';
  });
  await request.post('/api/future_buys', { headers: API_HEADERS, data: { item: 'E2E Reminder deal', expires_on: inDays(2),
    items: [{ item: 'E2E Remind A' }, { item: 'E2E Remind B' }] } });
  await page.goto('/#dashboard');
  const group = page.locator('.list li', { hasText: 'E2E Reminder deal' });
  await expect(group).toContainText('2 days left');
  await expect(group).toContainText('E2E Remind A, E2E Remind B');
  await expect(page.locator('.tabs [data-tab="buys"] .tab-count')).toBeVisible();
  expect(await page.evaluate(() => window.__notes.length)).toBe(0);  // off until turned on in Settings

  await page.goto('/#settings');
  await page.locator('#buy-notify').check();
  await expect.poll(() => page.evaluate(() => window.__notes.map(n => n.title))).toContain('E2E Reminder deal: 2 days left');
  await page.reload();
  await page.waitForTimeout(500);
  const titles = await page.evaluate(() => window.__notes.map(n => n.title));
  expect(titles).not.toContain('E2E Reminder deal: 2 days left');  // once a day
});
test('Bought → orders turns ticked deal items into orders', async ({ page, request }) => {
  await request.post('/api/future_buys', { headers: API_HEADERS, data: { item: 'E2E Order deal', source: 'E2E Deal Shop',
    items: [{ item: 'E2E Ordered A', dose_text: '10mg', quantity: 2, price: 25 }, { item: 'E2E Ordered B', price: 40 }] } });
  await page.goto('/#buys');
  const card = page.locator('.buy-card', { hasText: 'E2E Order deal' });
  await card.getByRole('button', { name: 'Bought → orders' }).click();
  const form = page.locator('#modal-form');
  await expect(form.locator('h2')).toHaveText('Bought → orders');
  await form.locator('.buy-order-list li', { hasText: 'E2E Ordered B' }).locator('input').uncheck();
  await form.getByRole('button', { name: 'Create orders' }).click();
  await expect(page.locator('#toast')).toContainText('Created 1 order');
  await expect(card.locator('.buy-lines li', { hasText: 'E2E Ordered A' })).toContainText('Bought');
  await page.goto('/#orders');
  const order = page.locator('#tbl-orders tr', { hasText: 'E2E Ordered A' });
  await expect(order).toContainText('$50.00');
  await expect(order).toContainText('E2E Deal Shop');
});
test('the ad picture opens a viewer; the rest of the card and Edit open the form', async ({ page }) => {
  await page.goto('/#buys');
  const name = await page.evaluate(async () => {  // a tall "phone screenshot" ad
    const c = document.createElement('canvas'); c.width = 270; c.height = 600;
    const g = c.getContext('2d'); g.fillStyle = '#c33'; g.fillRect(0, 0, 270, 600);
    const r = await fetch('/api/images', { method: 'POST', headers: { 'X-App': '1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: c.toDataURL('image/png').split(',')[1] }) });
    return (await r.json()).name;
  });
  await page.evaluate(n => fetch('/api/future_buys', { method: 'POST', headers: { 'X-App': '1', 'Content-Type': 'application/json' },
    body: JSON.stringify({ item: 'E2E Viewer deal', images: [{ kind: 'file', name: n, caption: 'The ad' }],
      items: [{ item: 'E2E Viewer item', price: 10 }] }) }), name);
  await page.reload();
  const card = page.locator('.buy-card', { hasText: 'E2E Viewer deal' });
  // a tall picture stays in its box, above the title
  const art = await card.locator('.buy-art').boundingBox(), title = await card.locator('.title').boundingBox();
  const img = await card.locator('.buy-art img').boundingBox();
  expect(img.y + img.height).toBeLessThanOrEqual(art.y + art.height + 0.5);
  expect(art.y + art.height).toBeLessThanOrEqual(title.y);

  await card.locator('.buy-art').click();
  const viewer = page.locator('#img-viewer');
  await expect(viewer).toBeVisible();
  await expect(viewer.locator('.iv-title')).toHaveText('E2E Viewer deal · The ad');
  await expect(viewer.getByRole('link', { name: /Open full size/ })).toHaveAttribute('href', `/images/${name}`);
  await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
  await expect(page.locator('#modal')).toBeHidden();  // the picture doesn't open the form

  await card.locator('.buy-lines li, .muted', { hasText: '$10.00' }).first().click();  // any other part opens the form
  const form = page.locator('#modal-form');
  await expect(form.locator('h2')).toHaveText('Edit future buy');
  await form.locator('img.img-thumb').click();  // the form's thumbnail opens the viewer on top
  await expect(viewer).toBeVisible();
  await viewer.locator('[data-iv-close]').click();
  await expect(viewer).toBeHidden();
  await expect(page.locator('#modal')).toBeVisible();  // the form stays open
  await form.getByRole('button', { name: 'Cancel' }).click();
  await card.getByRole('button', { name: 'Edit' }).click();
  await expect(form.locator('h2')).toHaveText('Edit future buy');
  await form.getByRole('button', { name: 'Cancel' }).click();
});