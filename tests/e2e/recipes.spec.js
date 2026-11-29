// Source recipes: remember which section went to which field on one compound's page, get it offered on another
// compound's page from the same site, and see it in Settings › Sources. Uses pasted text, so no site is contacted.
const { test, expect, closeDialog, API_HEADERS } = require('./fixtures');

const SITE = 'https://shop.e2e.invalid';
const pageText = name => `${name} Overview
${name} is a research compound described here at enough length to count as a real section of text on the page.

${name} Lifestyle
Pair with regular sleep, resistance training and adequate protein; avoid heavy alcohol while running a protocol.

Customer Reviews
Great product, fast shipping, would buy again from this shop.`;

async function openImport(page, request, name, site = SITE) {
  const list = await (await request.get('/api/compounds')).json();
  await page.goto(`/#compounds/${list.find(c => c.name === name).id}`);
  await page.locator('.detail-head [data-action="edit"]').click();
  const form = page.locator('#modal-form');
  const tools = form.locator('details.form-tools');
  if (!(await tools.evaluate(d => d.open))) await tools.locator(':scope > summary').click();
  await form.locator('[data-pi-paste-open]').click();
  await form.locator('[data-pi-text]').fill(pageText(name));
  await form.locator('[data-pi-source]').fill(`${site}/${name.toLowerCase()}`);
  await form.locator('[data-pi-read-text]').click();
  await expect(form.locator('.pc-section[data-si]').first()).toBeVisible();
  return form;
}

test('remember a section on one page, get it offered on another compound\'s page', async ({ page, request }) => {
  let form = await openImport(page, request, 'Semaglutide');
  await expect(form.locator('.pi-recipe')).toHaveCount(0);  // no recipe for this site yet
  const lifestyle = form.locator('.pc-section', { hasText: 'Semaglutide Lifestyle' });
  await lifestyle.locator('[data-target="lifestyle"]').click();
  await form.locator('[data-pi-remember]').click();
  await expect(form.locator('.pi-recipe')).toContainText('shop.e2e.invalid');
  await closeDialog(page);

  form = await openImport(page, request, 'Tirzepatide');
  const banner = form.locator('.pi-recipe');
  await expect(banner).toContainText('1 of 1 remembered section found');
  const remembered = form.locator('.pc-section.pi-remembered');
  await expect(remembered).toContainText('Tirzepatide Lifestyle');
  await expect(remembered.locator('.badge.ok')).toHaveText('Remembered: Lifestyle factors');
  await expect(form.locator('[name="lifestyle"]')).toHaveValue('');  // nothing filled until asked
  await banner.locator('[data-pi-recipe-apply]').click();
  await expect(form.locator('[name="lifestyle"]')).toHaveValue(/regular sleep, resistance training/);
  await closeDialog(page);

  await page.goto('/#settings');
  const card = page.locator('#recipes-card');
  await expect(card.locator('[data-recipe-name]')).toHaveValue('shop.e2e.invalid');
  await expect(card).toContainText('1 section');
  await card.locator('summary', { hasText: 'Remembered headings' }).click();
  await expect(card.locator('.recipe-map')).toContainText('{compound} lifestyle');
  const exp = await request.get('/api/source-recipes/export');
  expect((await exp.json()).recipes[0].host).toBe('shop.e2e.invalid');
});

test('a remembered site becomes a button with a menu to rename, forget, undo and delete', async ({ page, request }) => {
  let form = await openImport(page, request, 'Metformin', 'https://vendor2.e2e.invalid');
  await form.locator('.pc-section', { hasText: 'Metformin Lifestyle' }).locator('[data-target="lifestyle"]').click();
  await form.locator('[data-pi-remember]').click();
  const chip = form.locator('.recipe-chip', { hasText: 'vendor2.e2e.invalid' });
  await expect(chip.locator('[data-pi-recipe-run]')).toHaveText('vendor2.e2e.invalid');

  // the menu shows the address learned from the page (its address contained the name) and the remembered heading
  await chip.locator('.recipe-menu > summary').click();
  const menu = chip.locator('.recipe-menu-body');
  await expect(menu).toContainText('https://vendor2.e2e.invalid/{slug}');
  await expect(menu.locator('.recipe-map')).toContainText('{compound} lifestyle');

  // rename the button
  await menu.locator('[data-pi-recipe-rename]').fill('E2E Shop');
  await menu.locator('[data-pi-recipe-rename]').press('Enter');  // confirms the name; must not submit the compound form
  await expect(page.locator('#modal')).toBeVisible();
  const mine = form.locator('.recipe-chip', { hasText: 'E2E Shop' });
  await expect(mine.locator('[data-pi-recipe-run]')).toHaveText('E2E Shop');

  // forget the heading, then undo
  await mine.locator('.recipe-menu-body').locator('[data-pi-recipe-forget]').first().click();
  await expect(mine.locator('.recipe-menu-body')).toContainText('none');
  await mine.locator('[data-pi-recipe-undo]').click();
  await expect(mine.locator('.recipe-map')).toContainText('{compound} lifestyle');

  // Close, Esc and a click elsewhere each close the menu; the compound form stays open
  const isOpen = () => mine.locator('details').evaluate(d => d.open);
  await expect(mine.locator('[data-pi-recipe-delete]')).toBeVisible();
  await mine.locator('[data-pi-recipe-close]').click();
  await expect.poll(isOpen).toBe(false);
  await mine.locator('.recipe-menu > summary').click();
  await mine.locator('[data-pi-recipe-rename]').press('Escape');
  await expect.poll(isOpen).toBe(false);
  await expect(page.locator('#modal')).toBeVisible();
  await mine.locator('.recipe-menu > summary').click();
  await form.locator('h2').first().click();
  await expect.poll(isOpen).toBe(false);
  await expect(page.locator('#modal')).toBeVisible();

  // the button looks the compound up on the site (unreachable here, so it says so)
  page.expectedErrors.push(/status of 400/);
  await mine.locator('[data-pi-recipe-run]').click();
  await expect(form.locator('.pi-warn')).toContainText('E2E Shop');

  // delete
  page.once('dialog', d => d.accept());
  if (!(await mine.locator('details').evaluate(d => d.open))) await mine.locator('.recipe-menu > summary').click();
  await mine.locator('[data-pi-recipe-delete]').click();
  await expect(mine).toHaveCount(0);
  await closeDialog(page);
});

test('a paste-only source opens the paste box with the page address instead of fetching', async ({ page, request }) => {
  let form = await openImport(page, request, 'Modafinil', 'https://paste.e2e.invalid');
  await form.locator('.pc-section', { hasText: 'Modafinil Lifestyle' }).locator('[data-target="lifestyle"]').click();
  await form.locator('[data-pi-remember]').click();
  const chip = form.locator('.recipe-chip', { hasText: 'paste.e2e.invalid' });
  await chip.locator('.recipe-menu > summary').click();
  await chip.locator('[data-pi-recipe-paste]').check();
  await expect(page.locator('#toast')).toContainText('Paste only');
  await closeDialog(page);

  const list = await (await request.get('/api/compounds')).json();
  await page.goto(`/#compounds/${list.find(c => c.name === 'Tadalafil').id}`);
  await page.locator('.detail-head [data-action="edit"]').click();
  form = page.locator('#modal-form');
  const tools = form.locator('details.form-tools');
  if (!(await tools.evaluate(d => d.open))) await tools.locator(':scope > summary').click();
  await form.locator('.recipe-chip', { hasText: 'paste.e2e.invalid' }).locator('[data-pi-recipe-run]').click();
  await expect(form.locator('.pi-paste-guide')).toContainText('is paste only');
  await expect(form.locator('.pi-paste-guide a')).toHaveAttribute('href', 'https://paste.e2e.invalid/tadalafil');
  await expect(form.locator('[data-pi-source]')).toHaveValue('https://paste.e2e.invalid/tadalafil');
  await expect(form.locator('[data-pi-text]')).toBeFocused();
  await closeDialog(page);
});

test('New source: paste a page, pick fields, save, and try another compound', async ({ page }) => {
  await page.goto('/#settings');
  await page.locator('#recipes-card [data-new-source-open]').click();
  const form = page.locator('#modal2-form');
  await expect(form.locator('h2')).toHaveText('New source');
  await form.locator('[data-ns="name"]').fill('E2E Wiki');
  await form.locator('[data-ns="compound"]').fill('Semaglutide');
  await form.locator('[data-ns="url"]').fill('https://wiki.e2e.invalid/peptides/semaglutide');
  await form.locator('[data-ns="paste"]').check();
  await form.locator('[data-ns="text"]').fill(pageText('Semaglutide'));
  await form.locator('[data-ns-read]').click();
  const rows = form.locator('.ns-map tbody tr');
  await expect(rows).toHaveCount(3);
  await expect(form.locator('[data-ns="lookup"]')).toHaveValue('https://wiki.e2e.invalid/peptides/{slug}');
  await expect(form.locator('[data-ns-example]')).toContainText('https://wiki.e2e.invalid/peptides/tb-500');
  await rows.filter({ hasText: 'Semaglutide Lifestyle' }).locator('select').selectOption('lifestyle');
  await rows.filter({ hasText: 'Customer Reviews' }).locator('select').selectOption('');
  await form.locator('[data-ns-save]').click();
  await expect(page.locator('#toast')).toContainText('Saved “E2E Wiki”');
  await form.locator('[data-ns="try"]').fill('Tirzepatide');
  await form.locator('[data-ns-try-go]').click();  // paste only: shows the page to copy, nothing is fetched
  await expect(form.locator('[data-ns-try-out]')).toContainText('wiki.e2e.invalid/peptides/tirzepatide');
  await form.locator('[data-ns-close]').click();
  const item = page.locator('#recipes-card [data-recipe]', { hasText: 'wiki.e2e.invalid' });
  await expect(item.locator('[data-recipe-name]')).toHaveValue('E2E Wiki');
  await expect(item.locator('[data-recipe-paste]')).toBeChecked();
  await expect(page.locator('#recipes-card a[href="/api/source-recipes/example"]')).toBeVisible();
});

test('New source opens over the compound form and adds a button there', async ({ page, request }) => {
  const list = await (await request.get('/api/compounds')).json();
  await page.goto(`/#compounds/${list.find(c => c.name === 'Metformin').id}`);
  await page.locator('.detail-head [data-action="edit"]').click();
  const form = page.locator('#modal-form');
  const tools = form.locator('details.form-tools');
  if (!(await tools.evaluate(d => d.open))) await tools.locator(':scope > summary').click();
  await form.locator('[data-pi-new-source]').click();
  const ns = page.locator('#modal2-form');
  await expect(ns.locator('[data-ns="compound"]')).toHaveValue('Metformin');
  await ns.locator('[data-ns="name"]').fill('E2E Over Form');
  await ns.locator('[data-ns="url"]').fill('https://over.e2e.invalid/drugs/metformin');
  await ns.locator('[data-ns="paste"]').check();
  await ns.locator('[data-ns="text"]').fill(pageText('Metformin'));
  await ns.locator('[data-ns="url"]').press('Enter');  // Enter reads; it doesn't submit either form
  await ns.locator('.ns-map tbody tr', { hasText: 'Metformin Overview' }).locator('select').selectOption('summary');
  await ns.locator('[data-ns-save]').click();
  await expect(page.locator('#toast')).toContainText('Saved');
  await ns.locator('[data-ns-close]').click();
  await expect(page.locator('#modal')).toBeVisible();  // the compound form is still open
  await expect(form.locator('[data-pi-recipes] [data-pi-recipe-run]', { hasText: 'E2E Over Form' })).toBeVisible();
  await closeDialog(page);
});

test('a source menu near the right edge stays inside the form', async ({ page, request }) => {
  for (const n of ['alpha', 'bravo', 'charlie', 'delta', 'echo', 'foxtrot']) {  // enough buttons for one to sit at the right
    await request.post('/api/source-recipes', { headers: API_HEADERS, data: { host: `${n}.e2e.invalid`, name: `E2E Edge ${n}`,
      mapping: [{ heading: 'A rather long heading name that wraps in the menu', field: 'summary' }] } });
  }
  const list = await (await request.get('/api/compounds')).json();
  await page.goto(`/#compounds/${list.find(c => c.name === 'Tirzepatide').id}`);
  await page.locator('.detail-head [data-action="edit"]').click();
  const form = page.locator('#modal-form');
  const tools = form.locator('details.form-tools');
  if (!(await tools.evaluate(d => d.open))) await tools.locator(':scope > summary').click();
  // the chip whose ⋯ is furthest right
  const chips = form.locator('[data-pi-recipes] .recipe-chip');
  const rights = await chips.evaluateAll(els => els.map(e => e.getBoundingClientRect().right));
  const chip = chips.nth(rights.indexOf(Math.max(...rights)));
  await chip.locator('.recipe-menu > summary').click();
  const body = chip.locator('.recipe-menu-body'), box = await form.boundingBox(), menu = await body.boundingBox();
  expect(menu.x + menu.width).toBeLessThanOrEqual(box.x + box.width);
  expect(menu.x).toBeGreaterThanOrEqual(box.x);
  await expect(body.locator('[data-pi-recipe-close]')).toBeInViewport();
  expect(await form.evaluate(f => f.scrollWidth <= f.clientWidth + 1)).toBe(true);  // no sideways scroll
  await closeDialog(page);
});
