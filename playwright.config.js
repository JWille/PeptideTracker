// Browser tests: npm run test:e2e (or npm test for unit + browser tests).
// Starts the app in demo mode (a throwaway database of sample data) on port 8799, so your own data is never touched.
// Uses the Microsoft Edge already installed on Windows; set PW_CHANNEL=chrome (or "chromium" after
// `npx playwright install chromium`) to use another browser.
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: 'tests/e2e',
  workers: 1,               // one demo database is shared, so run the specs one after another
  fullyParallel: false,
  timeout: 30000,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:8799',
    channel: process.env.PW_CHANNEL || 'msedge',
    headless: true,
    viewport: { width: 1280, height: 800 },
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'python app.py --demo --no-browser --port 8799',
    url: 'http://127.0.0.1:8799/api/state',
    reuseExistingServer: false,
    timeout: 30000,
  },
});
