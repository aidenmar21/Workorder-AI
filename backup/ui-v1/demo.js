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
  a = await api.analyze('204', n, path.join(FIX, 'leak_room204.jpg'));
  const r2 = await submit(a, '204', n, { link_to: a.duplicate.match_id }); log(`2nd leak report linked=${r2.linked} -> ${r2.work_order.id}`);
  n = 'The light fixture over the back row of desks is out; that part of the room is dark.';
  a = await api.analyze('204', n, path.join(FIX, 'light_out_room204.jpg'));
  const light = (await submit(a, '204', n)).work_order; log(`Light report -> ${light.id} (${light.route})`);
  n = 'Strange sweet chemical smell in the room since this morning, no idea where it is coming from.';
  a = await api.analyze('313', n, path.join(FIX, 'leak_room204.jpg'));
  const odor = (await submit(a, '313', n)).work_order; log(`Odor report -> ${odor.id} (${odor.route})`);
  // In-house comparison job (scope is no longer auto-flipped; confirm it as admin if Grok's triage left it unclear)
  n = 'Six fluorescent fixtures in the corridor outside room 208 are out; the whole corridor is dark.';
  a = await api.analyze('208', n, path.join(FIX, 'light_out_room204.jpg'));
  let cmp = (await submit(a, '208', n)).work_order; log(`Corridor lights report -> ${cmp.id} (${cmp.route})`);
  if (!['clear', 'confirmed'].includes(cmp.scope_status)) cmp = (await api.post(`/api/workorders/${cmp.id}/scope`, { scope_notes: 'Replace lamps and failed ballasts on six corridor fixtures.' })).body;
  let lw = (await api.get(`/api/workorders/${light.id}`)).body;
  if (!['clear', 'confirmed'].includes(lw.scope_status)) await api.post(`/api/workorders/${light.id}/scope`, { scope_notes: 'Single lamp/ballast out in the fixture over the back row; replace lamp and ballast.' });
  let d = (await api.post(`/api/workorders/${leak.id}/scope`, { scope_notes: 'Roofer inspection confirmed a failed membrane seam and flashing on the flat roof section directly above Room 204 (about 200 sq ft). Section repair needed. Roof access requires a boom lift or scaffold.', category: 'Roofing' })).body;
  log(`Scope confirmed on ${leak.id} -> ${d.route}; estimate ${d.estimate.low}-${d.estimate.high}`);
  await api.post(`/api/workorders/${odor.id}/move`, { route: 'outsourced', reason: 'Needs an industrial hygienist / HVAC contractor to diagnose' }); log(`${odor.id} moved to Outsourced`);
  const vs = (await api.post(`/api/workorders/${leak.id}/vendor-search`)).body; log(`Vendor search: ${vs.source}, ${vs.data.vendors.length} vendors`);
  const real = vs.detail.phones.find(p => p.kind === 'grok_vendor');
  if (real) log(`Unapproved real vendor call -> HTTP ${(await api.post(`/api/workorders/${leak.id}/calls`, { phone_id: real.id })).status} (blocked)`);
  const t = await callNumber(odor.id, '+1-555-0100', 'My test number', 'my_test'); log(`Test number call simulated=${t.simulated} quote $${t.result.price}`);
  await callNumber(leak.id, '+1-555-0101', 'Vendor A'); d = (await callNumber(leak.id, '+1-555-0102', 'Vendor B')).detail;
  log(`Scope difference flagged: ${d.comparison.scope_difference}`);
  await api.post(`/api/workorders/${leak.id}/seed-vendors`); log('Seed vendor suggestions added (UNVERIFIED, NOT CALLED, not approved)');
  // Pin the in-house comparison job's cost (admin-entered, labeled DEMO) between the roof job's two cost bases so the rank change is visible.
  const rk0 = (await api.get('/api/ranking')).body;
  const roof0 = rk0.ranked.find(r => r.id === leak.id), cmp0 = [...rk0.ranked, ...rk0.unranked].find(r => r.id === cmp.id);
  const P = roof0.per_1k, Q = roof0.impact.score / 4.5, amount = Math.round(cmp0.impact.score / ((P + Q) / 2) * 1000);
  await api.post(`/api/workorders/${cmp.id}/cost-override`, { amount, reason: "DEMO: admin-entered internal cost for 6 fixtures (chosen to sit between the roof job's two cost bases)" });
  log(`Roof Grok estimate $${roof0.cost.cost} midpoint (${P.toFixed(1)}/1k) vs $4,500 quote (${Q.toFixed(1)}/1k); comparison job cost override $${amount}`);
  const before = (await api.get('/api/ranking')).body.ranked.map(r => `${r.rank}:${r.id}`).join(' ');
  d = (await api.post(`/api/workorders/${leak.id}/quotes/${d.quotes.find(q => q.price === 4500).id}/select`)).body;
  const after = (await api.get('/api/ranking')).body.ranked.map(r => `${r.rank}:${r.id}`).join(' ');
  log(`Shared ranking before [${before}] after selecting $4,500 [${after}]`);
  log(`Done. Open ${BASE}/#/outsourced`);
})().catch(e => { console.error(e); process.exit(1); });
