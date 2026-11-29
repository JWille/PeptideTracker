// Journal and the Dashboard's Dose diary: Record dose asks "where" to suit the route; notes; filters; the site map.
const { test, expect } = require('./fixtures');

test('Dose diary on the Dashboard; record an oral dose with how it went', async ({ page }) => {
  await page.goto('/#dashboard');
  await expect(page.locator('.card h2', { hasText: 'Dose diary' })).toBeVisible();
  await expect(page.locator('.card h2', { hasText: 'Injection sites' })).toHaveCount(0);
  await expect(page.locator('.card h2', { hasText: 'Recent doses' })).toHaveCount(0);
  await page.locator('.card', { hasText: 'Dose diary' }).getByRole('button', { name: 'Record dose' }).click();
  const form = page.locator('#modal-form');
  await expect(form.locator('h2')).toHaveText('Add dose');
  await form.locator('[name="compound"]').fill('E2E Oralide');
  await form.locator('[name="amount"]').fill('500');
  await form.locator('[name="route"]').selectOption('oral');
  await form.getByRole('button', { name: 'With food' }).click();
  await expect(form.getByRole('button', { name: 'With food' })).toHaveAttribute('aria-pressed', 'true');
  await form.locator('[name="feel"]').selectOption('4');
  await form.locator('[name="effects"]').fill('E2E calm afternoon');
  await form.getByRole('button', { name: 'Save' }).click();
  const item = page.locator('.jr-diary .jr-item', { hasText: 'E2E Oralide' });
  await expect(item).toContainText('Oral · With food');
  await expect(item).toContainText('★★★★☆');
  await expect(item).toContainText('Effects: E2E calm afternoon');
});

test('Journal: SubQ site from the map, a nasal choice, a note, and the route filter', async ({ page }) => {
  await page.goto('/#journal');
  await expect(page.locator('.tabs [data-tab="journal"]')).toHaveText('Journal');
  await page.getByRole('button', { name: 'Record dose' }).click();
  const form = page.locator('#modal-form');
  await form.locator('[name="compound"]').fill('E2E Injectide');
  await form.locator('[name="route"]').selectOption('subq');
  await form.locator('.where-map circle[data-site="Thigh R"]').click();
  await expect(form.locator('[data-where-select]')).toHaveValue('Thigh R');
  await expect(form.locator('.where-map circle[data-site="Thigh R"]')).toHaveClass(/picked/);
  // switching the route changes what Where offers
  await form.locator('[name="route"]').selectOption('nasal');
  await expect(form.getByRole('button', { name: 'Left nostril' })).toBeVisible();
  await form.locator('[name="route"]').selectOption('subq');
  await expect(form.locator('[data-where-select]')).toHaveValue('Thigh R');
  await form.getByRole('button', { name: 'Save' }).click();

  await page.getByRole('button', { name: 'Add note' }).click();
  await form.locator('[name="kind"]').selectOption('sleep');
  await form.locator('[name="text"]').fill('E2E slept well');
  await form.getByRole('button', { name: 'Save' }).click();

  const days = page.locator('#jr-days');
  await expect(days.locator('.jr-item', { hasText: 'E2E Injectide' })).toContainText('SubQ · Thigh R');
  await expect(days.locator('.jr-note', { hasText: 'E2E slept well' })).toContainText('Sleep');
  await expect(page.locator('#bodymap circle[data-site="Thigh R"]')).toBeVisible();  // the injection-site map is here now

  await page.locator('[data-jr="route"]').selectOption('subq');
  await expect(days.locator('.jr-note')).toHaveCount(0);
  await expect(days.locator('.jr-item', { hasText: 'E2E Injectide' })).toBeVisible();

  // a new dose for that site says when it was last used
  await page.getByRole('button', { name: 'Record dose' }).click();
  await form.locator('[name="route"]').selectOption('subq');
  await form.locator('[data-where-select]').selectOption('Thigh R');
  await expect(form.locator('[data-where-last]')).toHaveText('last used today');
  await form.getByRole('button', { name: 'Cancel' }).click();
});
