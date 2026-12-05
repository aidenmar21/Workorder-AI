const E2E_VAR = process.env.E2E_VAR_DIR || '/tmp/workorder-ai-e2e';
module.exports = {
  testDir: './tests', testMatch: /.*\.spec\.js/, timeout: 15 * 60 * 1000, workers: 1, retries: 0,
  expect: { timeout: 90000 },
  reporter: [['list']],
  use: { baseURL: 'http://localhost:3903', viewport: { width: 1360, height: 900 }, actionTimeout: 30000 },
  webServer: { command: 'node --env-file-if-exists=.env scripts/reset.js && node --env-file-if-exists=.env server/app.js', url: 'http://localhost:3903/api/status', reuseExistingServer: false,
    env: { ...process.env, PORT: '3903', VAR_DIR: E2E_VAR, DEMO_MODE: '1' }, timeout: 30000 },
};
