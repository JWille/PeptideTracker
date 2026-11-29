// Every browser test fails if the page logs a JavaScript error or console error.
const base = require('@playwright/test');

exports.test = base.test.extend({
  page: async ({ page }, use) => {
    const errors = [];
    page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
    page.on('console', m => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
    page.expectedErrors = [];  // a test that triggers an error on purpose lists a pattern for it here
    await use(page);
    const unexpected = errors.filter(e => !page.expectedErrors.some(rx => rx.test(e)));
    base.expect(unexpected, 'browser errors during the test').toEqual([]);
  },
});
exports.expect = base.expect;

// Write calls the app accepts (its CSRF guard wants these headers).
exports.API_HEADERS = { 'Content-Type': 'application/json', 'X-App': '1' };

// Close the shared edit dialog without its "discard changes?" confirm.
exports.closeDialog = page => page.evaluate(() => document.getElementById('modal').close());
