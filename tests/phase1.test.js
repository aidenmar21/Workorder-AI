// Phase 1 UX fixes: reset is not available in production, and double submits are safe (idempotency keys).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { DatabaseSync } = require('node:sqlite');
const { startServer, stop, client, ROOT } = require('./helpers');

const FIX = path.join(__dirname, 'fixtures');
function post(base, p, body, key) {
  return fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(key ? { 'Idempotency-Key': key } : {}) }, body: JSON.stringify(body || {}) })
    .then(async r => ({ status: r.status, replay: r.headers.get('idempotent-replay'), body: await r.json().catch(() => ({})) }));
}
function runReset(env) {
  return new Promise(resolve => {
    const p = spawn(process.execPath, [path.join(ROOT, 'scripts', 'reset.js')], { env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = ''; p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d);
    p.on('close', code => resolve({ code, out }));
  });
}
function reportBody(photo, extra = {}) {
  return { building_id: 'BPS-049', room: '225', note: 'idempotency test', photo,
    analysis: { title: 'Door will not latch', description: 'Observed: door does not latch.', category: 'Carpentry', urgency: 'Normal', scope_clarity: 'unclear' },
    analysis_source: 'fallback', final: { title: 'Door will not latch', description: 'Observed: door does not latch.', category: 'Carpentry', urgency: 'Normal' }, link_to: null, ...extra };
}

test('reset API and CLI are disabled when NODE_ENV=production; data is untouched', async () => {
  const PORT = 3911;
  const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'sf-prod-'));
  const srv = await startServer(PORT, dir, { NODE_ENV: 'production' });
  try {
    const db = new DatabaseSync(path.join(dir, 'app.db'));
    db.exec("INSERT INTO work_orders (id,building_id,room,title,status,created_at,updated_at) VALUES ('WO-KEEP','BPS-049','204','keep me','Open',datetime('now'),datetime('now'))");
    db.close();
    const r = await post(srv.base, '/api/admin/reset');
    assert.equal(r.status, 403);
    assert.match(r.body.error, /disabled/i);
    const cli = await runReset({ PORT: String(PORT), VAR_DIR: dir });  // NODE_ENV not set in the CLI, but the server refuses
    assert.notEqual(cli.code, 0);
    assert.match(cli.out, /refused/i);
    const cliProd = await runReset({ PORT: String(PORT), VAR_DIR: dir, NODE_ENV: 'production' });
    assert.notEqual(cliProd.code, 0);
    assert.match(cliProd.out, /production/i);
    const list = (await client(srv.base).get('/api/workorders')).body;
    assert.ok(list.some(w => w.id === 'WO-KEEP'), 'work order survived refused resets');
  } finally { await stop(srv); }
});

test('reset API works outside production (dev/test) so the CLI reset keeps working', async () => {
  const srv = await startServer(3912);
  try {
    const r = await post(srv.base, '/api/admin/reset');
    assert.equal(r.status, 200);
  } finally { await stop(srv); }
});

test('double submit: same Idempotency-Key creates one work order and one report; other cases', async () => {
  const PORT = 3913;
  const srv = await startServer(PORT);
  const api = client(srv.base);
  try {
    const photo = 'idem_test.jpg';
    fs.copyFileSync(path.join(FIX, 'light_out_room204.jpg'), path.join(srv.varDir, 'uploads', photo));
    const body = reportBody(photo);

    // Control: no key -> two concurrent identical submits make two work orders (this is the bug the key prevents).
    const [c1, c2] = await Promise.all([post(srv.base, '/api/reports', body), post(srv.base, '/api/reports', body)]);
    assert.equal(c1.status, 200); assert.equal(c2.status, 200);
    assert.notEqual(c1.body.work_order.id, c2.body.work_order.id);

    // Same key, concurrent (a double tap): one work order, one report, identical answers.
    const key = 'test-double-tap-0001';
    const before = (await api.get('/api/workorders')).body.length;
    const [a, b] = await Promise.all([post(srv.base, '/api/reports', body, key), post(srv.base, '/api/reports', body, key)]);
    assert.equal(a.status, 200); assert.equal(b.status, 200);
    assert.equal(a.body.work_order.id, b.body.work_order.id);
    assert.equal(a.body.report_id, b.body.report_id);
    assert.equal([a.replay, b.replay].filter(Boolean).length, 1, 'exactly one response is a replay');
    const after = (await api.get('/api/workorders')).body;
    assert.equal(after.length, before + 1);
    const detail = (await api.get('/api/workorders/' + a.body.work_order.id)).body;
    assert.equal(detail.reports.length, 1);

    // Same key later (a retry after a lost response): replayed from storage, nothing new created.
    const later = await post(srv.base, '/api/reports', body, key);
    assert.equal(later.status, 200); assert.equal(later.replay, 'true');
    assert.equal(later.body.work_order.id, a.body.work_order.id);
    assert.equal((await api.get('/api/workorders')).body.length, before + 1);

    // Same key, different request: refused, not replayed.
    const reuse = await post(srv.base, '/api/reports', reportBody(photo, { room: '226' }), key);
    assert.equal(reuse.status, 422);
    assert.match(reuse.body.error, /different request/);

    // Bad key format is a 400.
    const bad = await post(srv.base, '/api/reports', body, 'x');
    assert.equal(bad.status, 400);

    // Vendor/approval actions: add a phone twice with one key -> one number, both 200; approve twice -> one event.
    const wo = a.body.work_order.id;
    await post(srv.base, `/api/workorders/${wo}/move`, { route: 'outsourced', reason: 'idempotency test' });
    const phoneBody = { number: '+1 617 555 0123', label: 'Vendor X', kind: 'manual' };
    const [p1, p2] = await Promise.all([post(srv.base, `/api/workorders/${wo}/phones`, phoneBody, 'test-add-phone-0001'), post(srv.base, `/api/workorders/${wo}/phones`, phoneBody, 'test-add-phone-0001')]);
    assert.equal(p1.status, 200); assert.equal(p2.status, 200);
    let d = (await api.get('/api/workorders/' + wo)).body;
    assert.equal(d.phones.length, 1);
    // without a key the duplicate is rejected as before
    const dup = await post(srv.base, `/api/workorders/${wo}/phones`, phoneBody);
    assert.equal(dup.status, 400);
    const pid = d.phones[0].id;
    const [ap1, ap2] = await Promise.all([post(srv.base, `/api/workorders/${wo}/phones/${pid}/approve`, { approved: true }, 'test-approve-0001'), post(srv.base, `/api/workorders/${wo}/phones/${pid}/approve`, { approved: true }, 'test-approve-0001')]);
    assert.equal(ap1.status, 200); assert.equal(ap2.status, 200);
    d = (await api.get('/api/workorders/' + wo)).body;
    assert.equal(d.events.filter(e => e.type === 'phone_approved').length, 1);
  } finally { await stop(srv); }
});

test('idempotency keys survive a server restart (stored in SQLite)', async () => {
  const PORT = 3914;
  let srv = await startServer(PORT);
  const photo = 'idem_restart.jpg';
  fs.copyFileSync(path.join(FIX, 'leak_room204.jpg'), path.join(srv.varDir, 'uploads', photo));
  const body = reportBody(photo);
  const first = await post(srv.base, '/api/reports', body, 'test-restart-0001');
  assert.equal(first.status, 200);
  const dir = srv.varDir;
  await stop(srv);
  srv = await startServer(PORT, dir);
  try {
    const again = await post(srv.base, '/api/reports', body, 'test-restart-0001');
    assert.equal(again.status, 200); assert.equal(again.replay, 'true');
    assert.equal(again.body.work_order.id, first.body.work_order.id);
    assert.equal((await client(srv.base).get('/api/workorders')).body.length, 1);
  } finally { await stop(srv); }
});
