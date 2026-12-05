// Demo mode (sample jobs), "Call for actual quote" (simulated), Notify employees, re-pricing on a team switch,
// and manual quotes. Uses live Grok (XAI_API_KEY).
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const { startServer, stop, client } = require('./helpers');
const { JOBS } = require('../server/seed');

let mock, srv, api; const seen = [];
before(async () => {
  mock = http.createServer((req, res) => {
    let b = ''; req.on('data', d => b += d); req.on('end', () => {
      const m = JSON.parse(b); seen.push({ method: m.method, auth: req.headers.authorization, session: req.headers['mcp-session-id'], args: m.params && m.params.arguments });
      if (!('id' in m)) { res.writeHead(202); return res.end(); }
      const result = m.method === 'initialize' ? { protocolVersion: '2025-03-26', capabilities: { tools: {} }, serverInfo: { name: 'mock', version: '1' } }
        : m.method === 'tools/list' ? { tools: [{ name: 'list_calls', inputSchema: { type: 'object', properties: {} } }, { name: 'start_call', inputSchema: { type: 'object', properties: { to: { type: 'string' }, instructions: { type: 'string' } }, required: ['to', 'instructions'] } }] }
        : { content: [{ type: 'text', text: 'Vendor (Atlas Elevator): A diagnostic callback is $480 for the first 2 hours, includes fault reading and reset. Parts are extra. Earliest is Thursday.' }] };
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Mcp-Session-Id': 's-1' });
      res.end(`data: ${JSON.stringify({ jsonrpc: '2.0', id: m.id, result })}\n\n`);
    });
  });
  await new Promise(r => mock.listen(3931, r));
  srv = await startServer(3932, undefined, { DEMO_MODE: '1', DEMO_CALL_NUMBER: '+1 617 555 0142' });
  api = client(srv.base);
});
after(async () => { if (srv) await stop(srv); if (mock) mock.close(); });

test('demo mode opens with sample jobs split between In-house and Outsourced', async () => {
  const list = (await api.get('/api/workorders')).body;
  assert.equal(list.length, JOBS.length);
  assert.ok(list.filter(w => w.route === 'in_house').length >= 3 && list.filter(w => w.route === 'outsourced').length >= 3);
  assert.ok(list.every(w => w.urgency && w.urgency_reason && w.estimate && w.route_source === 'sample'));
  const st = (await api.get('/api/status')).body;
  assert.equal(st.demo.on, true); assert.equal(st.demo.call_number, '+1 617 555 0142'); assert.equal(st.telephony.active, 'simulated');
  assert.equal((await api.post('/api/admin/reset')).body.sample, true);
  assert.equal((await api.get('/api/workorders')).body.length, JOBS.length, 'reset reloads the sample jobs');
});

test('settings: the quote number is validated and saved', async () => {
  assert.equal((await api.post('/api/settings', { demo_call_number: 'call me' })).status, 400);
  const r = (await api.post('/api/settings', { demo_call_number: '+1 (617) 555-0143' })).body;
  assert.equal(r.demo_call_number, '+16175550143');
  assert.equal((await api.get('/api/status')).body.demo.call_number, '+16175550143');
});

test('Call for actual quote: approves the number for this job only, previews, then places a simulated call', async () => {
  const pv = (await api.post('/api/workorders/WO-0002/call-for-quote', {})).body;
  assert.equal(pv.number, '+16175550143'); assert.equal(pv.approved, true); assert.equal(pv.telephony.simulated, true);
  const other = (await api.get('/api/workorders/WO-0003')).body;
  assert.ok(!other.phones.some(p => p.number === '+16175550143'), 'not approved for other jobs');
  const c = await api.post('/api/workorders/WO-0002/calls', { phone_id: pv.phone_id, preview_id: pv.preview_id, token: pv.token });
  assert.equal(c.status, 200, JSON.stringify(c.body));
  assert.equal(c.body.simulated, true); assert.ok(c.body.result.price > 0);
});

test('Notify employees: in-house only, logged with the right team', async () => {
  const d0 = (await api.get('/api/workorders/WO-0004')).body;
  assert.equal(d0.route, 'in_house');
  const r = (await api.post('/api/workorders/WO-0004/notify', {})).body;
  assert.equal(r.team, 'District electricians'); assert.match(r.message, /WO-0004/);
  assert.ok(r.detail.notified_at); assert.ok(r.detail.events.some(e => e.type === 'notified'));
  assert.equal((await api.post('/api/workorders/WO-0001/notify', {})).status, 400, 'outsourced jobs are not notified');
});

test('switching an in-house job to Outsourced makes Grok re-price it as an estimated quote', async () => {
  const before = (await api.get('/api/workorders/WO-0008')).body;
  const d = (await api.post('/api/workorders/WO-0008/move', { route: 'outsourced', reason: 'test' })).body;
  assert.equal(d.route, 'outsourced');
  assert.equal(d.estimate.source, 'grok'); assert.equal(d.estimate.status, 'estimated', d.estimate.rationale);
  assert.equal(d.estimate.route, 'outsourced');
  assert.ok(d.events.at(-1).type === 'estimated');
  assert.notDeepEqual(d.estimate.at, before.estimate.at);
});

test('admin can type in a quote by hand', async () => {
  assert.equal((await api.post('/api/workorders/WO-0003/quotes', { vendor_name: 'X', price: 'abc' })).status, 400);
  const d = (await api.post('/api/workorders/WO-0003/quotes', { vendor_name: 'Boiler Bros', price: '$1,950', inclusions: 'Ignition repair\nParts', exclusions: '' })).body;
  const q = d.quotes.find(x => x.price === 1950);
  assert.ok(q && q.source === 'manual'); assert.deepEqual(q.inclusions, ['Ignition repair', 'Parts']);
});
