// Regression tests for QA issues #3-#6 plus quote / reset helpers that do not need Grok.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { spawn } = require('child_process');
const { DatabaseSync } = require('node:sqlite');
const { startServer, stop, client, ROOT } = require('./helpers');
const { isTestCallQuote, quoteComparison } = require('../server/app');

test('isTestCallQuote flags role-play and the 555-0100 test number, not demo personas', () => {
  assert.equal(isTestCallQuote({ source: 'simulated_call_persona', number: '+15550101' }), false);
  assert.equal(isTestCallQuote({ source: 'simulated_call_persona', number: '+15550102' }), false);
  assert.equal(isTestCallQuote({ source: 'simulated_call_grok_roleplay', number: '+15550100' }), true);
  assert.equal(isTestCallQuote({ source: 'call', number: '+15550100' }), true);
  assert.equal(isTestCallQuote({ source: 'call', number: '+16175550199', kind: 'my_test' }), true);
});

test('quote comparison excludes simulated test-call quotes from the $3k vs $4.5k scope flag', () => {
  const wo = { required_items: ['Access equipment (boom lift or scaffold)'] };
  const quotes = [
    { id: 1, vendor_name: 'Vendor A', price: 3000, source: 'simulated_call_persona', number: '+15550101',
      inclusions: ['membrane repair'], exclusions: ['Access equipment (boom lift / scaffold)'] },
    { id: 2, vendor_name: 'Vendor B', price: 4500, source: 'simulated_call_persona', number: '+15550102',
      inclusions: ['membrane repair', 'Access equipment (boom lift rental and operator) included'], exclusions: [] },
    { id: 3, vendor_name: 'Roleplay Co', price: 4850, source: 'simulated_call_grok_roleplay', number: '+15550100',
      inclusions: ['everything including access equipment'], exclusions: [] },
  ];
  const c = quoteComparison(wo, quotes);
  assert.equal(c.test_call_count, 1);
  const testRow = c.rows.find(r => r.quote_id === 3);
  assert.equal(testRow.test_call, true);
  assert.equal(testRow.complete, false);
  assert.equal(testRow.in_comparison, false);
  assert.ok(testRow.flags.some(f => /Simulated test call/.test(f)));
  assert.equal(c.scope_difference, true);
  const complete = c.rows.filter(r => r.complete);
  assert.equal(complete.length, 1);
  assert.equal(complete[0].price, 4500);
  assert.match(c.summary, /4,500/);
  assert.ok(!/4,850/.test(c.summary || ''));
});

test('CLI reset refreshes a running server (issue #4)', async () => {
  const PORT = 3910;
  const srv = await startServer(PORT);
  const api = client(srv.base);
  const db = new DatabaseSync(path.join(srv.varDir, 'app.db'));
  db.exec("INSERT INTO work_orders (id,building_id,room,title,status,created_at,updated_at) VALUES ('WO-FAKE','BPS-049','204','stale','Open',datetime('now'),datetime('now'))");
  db.close();
  const before = (await api.get('/api/workorders')).body;
  assert.ok(before.some(w => w.id === 'WO-FAKE'));
  const seeded = (await api.get('/api/status')).body.seeded_at;
  const out = await new Promise((resolve, reject) => {
    const p = spawn(process.execPath, [path.join(ROOT, 'scripts', 'reset.js')], {
      env: { ...process.env, PORT: String(PORT), VAR_DIR: srv.varDir }, stdio: ['ignore', 'pipe', 'pipe'],
    });
    let s = ''; p.stdout.on('data', d => s += d); p.stderr.on('data', d => s += d);
    p.on('close', code => code === 0 ? resolve(s) : reject(new Error(s || 'exit ' + code)));
  });
  assert.match(out, /reset via the running server/);
  const after = await api.get('/api/workorders');
  assert.equal(after.status, 200);
  assert.equal(after.body.length, 0);
  const seeded2 = (await api.get('/api/status')).body.seeded_at;
  assert.ok(seeded2 && seeded2 !== seeded);
  await stop(srv);
});
