// Populate a RUNNING app with the full demo scenario (live Grok; calls SIMULATED).
// Usage: npm run demo   (BASE_URL defaults to http://localhost:3000; resets the app first)
// The same scenario can be loaded from the UI: Demo → "Load sample scenario".
const { client, runScenario } = require('../server/demo');
const BASE = process.env.BASE_URL || 'http://localhost:3000';
const api = client(BASE);

(async () => {
  const r = await api.post('/api/admin/reset');
  if (r.status !== 200) throw new Error(`Reset failed: ${r.body.error || r.status}`);
  console.log('• Reset to fresh state');
  await runScenario(api, m => console.log('•', m));
  console.log(`Done. Open ${BASE}/#/admin`);
})().catch(e => { console.error(e); process.exit(1); });
