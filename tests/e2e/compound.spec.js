// The compound page: starter badges, anecdotal experiences, Use as protocol, community-sourced sections.
const { test, expect, API_HEADERS, closeDialog } = require('./fixtures');

async function compoundId(request, name) {
  const list = await (await request.get('/api/compounds')).json();
  return list.find(c => c.name === name).id;
}

test('starter compound shows Evidence and Starter badges and the experiences section', async ({ page, request }) => {
  await page.goto(`/#compounds/${await compoundId(request, 'Semaglutide')}`);
  await expect(page.locator('.detail-title')).toHaveText('Semaglutide');
  const chips = page.locator('.detail-head .chips');
  await expect(chips).toContainText('Approved label');
  await expect(chips).toContainText('Starter');
  await expect(page.locator('#sec-experiences h2')).toHaveText('Anecdotal experiences');
  await expect(page.locator('#sec-chart, #sec-dosage, [id^="sec-"]').first()).toBeVisible();
});

test('add an experience through the form', async ({ page, request }) => {
  await page.goto(`/#compounds/${await compoundId(request, 'Tirzepatide')}`);
  await page.locator('#sec-experiences [data-action="add-experience"]').click();
  const form = page.locator('#modal-form');
  await expect(form.locator('h2')).toHaveText('Add experience');
  await form.locator('[name="source_type"]').selectOption('forum');
  await form.locator('[name="source_name"]').fill('e2e forum user');
  await form.locator('[name="dose_amount"]').fill('5');
  await form.locator('[name="dose_unit"]').fill('mg');
  await form.locator('[name="frequency"]').fill('weekly');
  await form.locator('[name="rating"]').fill('4');
  await form.locator('[name="outcome"]').fill('Appetite down');
  await form.getByRole('button', { name: 'Save' }).click();
  const item = page.locator('.exp-item', { hasText: 'e2e forum user' });
  await expect(item).toBeVisible();
  await expect(item).toContainText('5 mg · weekly');
  await expect(item.locator('.exp-stars')).toHaveText('★★★★☆');
});

test('pasted text fills the experience form', async ({ page, request }) => {
  await page.goto(`/#compounds/${await compoundId(request, 'Metformin')}`);
  await page.locator('#sec-experiences [data-action="add-experience"]').click();
  const form = page.locator('#modal-form');
  await form.locator('.exp-fill summary').click();
  await form.locator('[data-exp-text]').fill('Ran 500 mg every 3 days orally for 4 weeks');
  await form.locator('[data-exp-paste]').click();
  await expect(form.locator('[name="frequency"]')).toHaveValue('every 3 days');
  await expect(form.locator('[name="dose_amount"]')).toHaveValue('500');
  await expect(form.locator('[name="duration"]')).toHaveValue('4 weeks');
  await closeDialog(page);
});

test('Add my experience starts from the protocol and dose log', async ({ page, request }) => {
  await page.goto(`/#compounds/${await compoundId(request, 'Semaglutide')}`);
  await page.locator('[data-action="my-experience"]').click();
  const form = page.locator('#modal-form');
  await expect(form.locator('[name="source_type"]')).toHaveValue('me');
  await expect(form.locator('[name="duration"]')).toHaveValue(/doses logged/);
  await closeDialog(page);
});

test('Use as protocol opens the new protocol', async ({ page, request }) => {
  const id = await compoundId(request, 'Tadalafil');
  const res = await request.post('/api/experiences', { headers: API_HEADERS,
    data: { compound_id: id, source_type: 'podcast', source_name: 'e2e show', dose_amount: 5, dose_unit: 'mg', frequency: 'daily' } });
  expect(res.ok()).toBeTruthy();
  await page.goto(`/#compounds/${id}`);
  page.once('dialog', d => d.accept());
  await page.locator('.exp-item', { hasText: 'e2e show' }).getByRole('button', { name: 'Use as protocol' }).click();
  const form = page.locator('#modal-form');
  await expect(form.locator('h2')).toHaveText('Edit protocol');
  await expect(form.locator('[name="notes"]')).toHaveValue(/Anecdotal protocol, from e2e show/);
  await closeDialog(page);
});

test('Results & timeline and Stacking are marked community-sourced', async ({ page, request }) => {
  const id = await compoundId(request, 'Modafinil');
  const res = await request.put(`/api/compounds/${id}`, { headers: API_HEADERS,
    data: { results_timeline: 'Week 1: alert', stacking: 'Often with caffeine' } });
  expect(res.ok()).toBeTruthy();
  await page.goto(`/#compounds/${id}`);
  for (const sec of ['#sec-results', '#sec-stacking']) {
    await expect(page.locator(`${sec} .card-head`)).toContainText('Community-sourced');
    await expect(page.locator(`${sec} p.muted`).first()).toContainText('not from labels or trials');
  }
});

test('Bioregulator type and research category: badges, form option and list filter', async ({ page, request }) => {
  const id = await compoundId(request, 'Tesamorelin');
  const res = await request.put(`/api/compounds/${id}`, { headers: API_HEADERS, data: { category: 'Bioregulator', categories: 'bioregulator' } });
  expect(res.ok()).toBeTruthy();
  await page.goto(`/#compounds/${id}`);
  const chips = page.locator('.detail-head .chips');
  await expect(chips).toContainText('Bioregulator');
  await expect(chips.locator('[data-cat="bioregulator"]')).toContainText('🧬 Bioregulators');

  await page.locator('.detail-head [data-action="edit"]').click();
  await expect(page.locator('#modal-form [name="category"]')).toHaveValue('Bioregulator');
  const options = await page.locator('#modal-form [name="category"] option').allTextContents();
  expect(options).toContain('Bioregulator');
  await closeDialog(page);

  await chips.locator('[data-cat="bioregulator"]').click();
  await expect(page).toHaveURL(/#compounds$/);
  const rows = page.locator('#view table tbody tr[data-id]:visible');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Tesamorelin');
});
