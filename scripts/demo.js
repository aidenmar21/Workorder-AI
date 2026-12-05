// Populate a RUNNING app with the full demo scenario (live Grok; calls SIMULATED).
// Usage: npm run demo   (BASE_URL defaults to http://localhost:3000; resets the app first)
const path = require('path');
const { client } = require('../tests/helpers');
const BASE = process.env.BASE_URL || 'http://localhost:3000';
const api = client(BASE);
const FIX = path.join(__dirname, '..', 'tests', 'fixtures');
const log = (...a) => console.log('•', ...a);

async function submit(a, room, note, extra = {}) {
  const r = await api.post('/api/reports', { building_id: 'BPS-049', room, note, photo: a.photo, analysis: a.analysis, analysis_source: a.analysis_source,
    final: { title: a.analysis.title, description: a.analysis.description, category: a.analysis.category, urgency: a.analysis.urgency, ...(extra.final || {}) }, link_to: extra.link_to || null });
  if (r.status !== 200) throw new Error(JSON.stringify(r.body));
  return r.body;
}
async function callNumber(wo, number, label, kind = 'manual') {
  let d = (await api.post(`/api/workorders/${wo}/phones`, { number, label, kind })).body;
  const p = d.phones.find(x => x.number === '+' + number.replace(/\D/g, ''));
  await api.post(`/api/workorders/${wo}/phones/${p.id}/approve`, { approved: true });
  const pv = (await api.post(`/api/workorders/${wo}/calls/preview`, { phone_id: p.id })).body;
  log(`Preview ${pv.number} (${pv.mode}): ${pv.script.questions.length} questions`);
  return (await api.post(`/api/workorders/${wo}/calls`, { phone_id: p.id, preview_id: pv.preview_id, token: pv.token })).body;
}

(async () => {
  await api.post('/api/admin/reset'); log('Reset to fresh state');
  let n = 'Water is dripping from the ceiling near the windows, tiles are stained and there is a bucket on the floor.';
  let a = await api.analyze('204', n, path.join(FIX, 'leak_room204.jpg'));
  const leak = (await submit(a, '204', n)).work_order; log(`Leak report -> ${leak.id} (${leak.route})`);
  n = "Ceiling in 204 is leaking again after last night's rain, the brown stain over the windows is bigger.";
  a = await api.analyze('204', n);
  const r2 = await submit(a, '204', n, { link_to: a.duplicate.match_id }); log(`2nd leak report linked=${r2.linked} -> ${r2.work_order.id}`);
  n = 'The light fixture over the back row of desks is out; that part of the room is dark.';
  a = await api.analyze('204', n, path.join(FIX, 'light_out_room204.jpg'));
  const light = (await submit(a, '204', n)).work_order; log(`Light report -> ${light.id} (${light.route})`);
  n = 'Strange sweet chemical smell in the room since this morning, no idea where it is coming from.';
  a = await api.analyze('313', n);
  const odor = (await submit(a, '313', n)).work_order; log(`Odor report -> ${odor.id} (${odor.route})`);
  let d = (await api.post(`/api/workorders/${leak.id}/scope`, { scope_notes: 'Roofer inspection confirmed a failed membrane seam and flashing on the flat roof section directly above Room 204 (about 200 sq ft). Section repair needed. Roof access requires a boom lift or scaffold.', category: 'Roofing' })).body;
  log(`Scope confirmed on ${leak.id} -> ${d.route}; estimate ${d.estimate.low}-${d.estimate.high}`);
  await api.post(`/api/workorders/${odor.id}/move`, { route: 'outsourced', reason: 'Needs an industrial hygienist / HVAC contractor to diagnose' }); log(`${odor.id} moved to Outsourced`);
  const vs = (await api.post(`/api/workorders/${leak.id}/vendor-search`)).body; log(`Vendor search: ${vs.source}, ${vs.data.vendors.length} vendors`);
  const real = vs.detail.phones.find(p => p.kind === 'grok_vendor');
  if (real) log(`Unapproved real vendor call -> HTTP ${(await api.post(`/api/workorders/${leak.id}/calls`, { phone_id: real.id })).status} (blocked)`);
  const t = await callNumber(odor.id, '+1-555-0100', 'My test number', 'my_test'); log(`Test number call simulated=${t.simulated} quote $${t.result.price}`);
  await callNumber(leak.id, '+1-555-0101', 'Vendor A'); d = (await callNumber(leak.id, '+1-555-0102', 'Vendor B')).detail;
  log(`Scope difference flagged: ${d.comparison.scope_difference}`);
  const before = (await api.get('/api/ranking')).body.ranked.map(r => `${r.rank}:${r.id}`).join(' ');
  d = (await api.post(`/api/workorders/${leak.id}/quotes/${d.quotes.find(q => q.price === 4500).id}/select`)).body;
  const after = (await api.get('/api/ranking')).body.ranked.map(r => `${r.rank}:${r.id}`).join(' ');
  log(`Shared ranking before [${before}] after selecting $4,500 [${after}]`);
  log(`Done. Open ${BASE}/#/outsourced`);
})().catch(e => { console.error(e); process.exit(1); });
