// Settings: starter compounds card, compounds file export / import, CSV exports.
const { test, expect } = require('./fixtures');

test('starter compounds card reports the shipped set', async ({ page, request }) => {
  const seed = await (await request.get('/api/seed')).json();
  await page.goto('/#settings');
  const card = page.locator('#seed-card');
  await expect(card).toContainText(`comes with ${seed.count} established compounds`);
  await expect(card).toContainText('Last update');
});

test('compounds file exports and re-imports without changes', async ({ page, request }) => {
  const res = await request.get('/api/compounds-file');
  expect(res.headers()['content-disposition']).toMatch(/compounds-\d{4}-\d{2}-\d{2}\.json/);
  const text = await res.text();
  expect(JSON.parse(text).compounds.length).toBeGreaterThanOrEqual(20);
  await page.goto('/#settings');
  await expect(page.getByRole('link', { name: 'Export compounds' })).toHaveAttribute('href', '/api/compounds-file');
  await page.locator('#compounds-import-form [name="file"]').setInputFiles({ name: 'compounds.json', mimeType: 'application/json', buffer: Buffer.from(text) });
  await page.getByRole('button', { name: 'Import compounds' }).click();
  await expect(page.locator('#compounds-import-result')).toContainText('0 added');
});

test('export list includes experiences.csv', async ({ page, request }) => {
  await page.goto('/#settings');
  await expect(page.getByRole('link', { name: 'experiences.csv' })).toBeVisible();
  const csv = await (await request.get('/api/export/experiences.csv')).text();
  expect(csv.replace(/^﻿/, '')).toMatch(/^id,compound_id,source_type/);
});
