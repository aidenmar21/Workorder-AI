// End-to-end API verification against a fresh database with LIVE Grok calls (XAI_API_KEY required).
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { startServer, stop, client } = require('./helpers');

const FIX = path.join(__dirname, 'fixtures');
let srv, api; const S = {}; const PORT = 3902;
const results = [];
function check(name, fn) { return test(name, async () => { try { await fn(); results.push(['PASS', name]); } catch (e) { results.push(['FAIL', name, e.message]); throw e; } }); }

before(async () => { assert.ok(process.env.XAI_API_KEY, 'XAI_API_KEY must be set'); srv = await startServer(PORT); api = client(srv.base); });
after(async () => { if (srv) await stop(srv); console.log('\nAPI VERIFICATION SUMMARY'); for (const r of results) console.log(r.join(' | ')); });

async function submit(a, room, note, extra = {}) {
  return (await api.post('/api/reports', { building_id: 'BPS-049', room, note, photo: a.photo, analysis: a.analysis, analysis_source: a.analysis_source,
    final: { title: a.analysis.title, description: a.analysis.description, category: a.analysis.category, urgency: a.analysis.urgency, ...(extra.final || {}) }, link_to: extra.link_to || null })).body;
}

check('API rejects analyze and submit without a photo', async () => {
  const fd = new FormData();
  fd.append('building_id', 'BPS-049'); fd.append('room', '204'); fd.append('note', 'ceiling drip');
  const r1 = await fetch(srv.base + '/api/reports/analyze', { method: 'POST', body: fd });
  const j1 = await r1.json();
  assert.equal(r1.status, 400);
  assert.match(j1.error, /photo is required/i);
  const r2 = await api.post('/api/reports', { building_id: 'BPS-049', room: '204', note: 'ceiling drip',
    final: { title: 'Leak', description: 'drip', category: 'Roofing' } });
  assert.equal(r2.status, 400);
  assert.match(r2.body.error, /photo is required/i);
});

check('Report with photo+note: Grok drafts editable description/category; staff edit is kept', async () => {
  const note = 'Water is dripping from the ceiling near the windows, tiles are stained and there is a bucket on the floor.';
  const a = await api.analyze('204', note, path.join(FIX, 'leak_room204.jpg'));
  assert.equal(a.analysis_source, 'grok', 'Grok analysis failed: ' + a.analysis_error);
  assert.ok(a.photo && a.analysis.description && a.analysis.category);
  assert.match(a.analysis.description, /^Observed:/m); assert.match(a.analysis.description, /^Location:/m); assert.match(a.analysis.description, /^Suspected cause \(UNVERIFIED\):/m);
  assert.ok(a.analysis.description.split('\n').length <= 4, 'max 4 lines');
  assert.equal(a.duplicate.match_id, null);
  const edited = a.analysis.description + ' Reported by Ms. Rivera (edited by staff).';
  const r = await submit(a, '204', note, { final: { description: edited } });
  S.leak = r.work_order.id; S.leakAnalysis = a.analysis;
  const d = (await api.get('/api/workorders/' + S.leak)).body;
  assert.equal(d.reports.length, 1); assert.equal(d.reports[0].edited, 1);
  assert.equal(d.reports[0].final_description, edited); assert.equal(d.reports[0].grok_description, a.analysis.description);
  assert.ok(d.reports[0].photo);
});

check('Second report of the same Room 204 leak is linked to the same work order', async () => {
  const note = 'Ceiling in 204 is leaking again after last night\'s rain, the brown stain over the windows is bigger.';
  const a = await api.analyze('204', note, path.join(FIX, 'leak_room204.jpg'));
  assert.equal(a.duplicate.match_id, S.leak, 'Grok did not suggest linking: ' + JSON.stringify(a.duplicate));
  const r = await submit(a, '204', note, { link_to: a.duplicate.match_id });
  assert.equal(r.linked, true); assert.equal(r.work_order.id, S.leak);
  const d = (await api.get('/api/workorders/' + S.leak)).body;
  assert.equal(d.reports.length, 2);
  assert.ok(d.events.some(e => e.type === 'report_linked'));
});

check('Cannot link a report to a closed work order (issue #5)', async () => {
  const note = 'A different ceiling stain in room 201, not the 204 leak.';
  const a = await api.analyze('201', note, path.join(FIX, 'leak_room204.jpg'));
  const r = await submit(a, '201', note);
  const id = r.work_order.id;
  const closed = await api.post(`/api/workorders/${id}/close`, {});
  assert.equal(closed.status, 200);
  assert.equal(closed.body.status, 'Closed');
  const a2 = await api.analyze('201', 'Same stain is worse.', path.join(FIX, 'leak_room204.jpg'));
  const bad = await api.post('/api/reports', { building_id: 'BPS-049', room: '201', note: 'Same stain is worse.',
    photo: a2.photo, analysis: a2.analysis, analysis_source: a2.analysis_source,
    final: { title: a2.analysis.title, description: a2.analysis.description, category: a2.analysis.category }, link_to: id });
  assert.equal(bad.status, 400);
  assert.match(bad.body.error, /closed work order/i);
  // Candidates on analyze should also omit the closed WO
  assert.ok(!(a2.candidates || []).some(c => c.id === id));
});


check('Broken light in Room 204 creates a separate work order', async () => {
  const note = 'The light fixture over the back row of desks is out; that part of the room is dark.';
  const a = await api.analyze('204', note, path.join(FIX, 'light_out_room204.jpg'));
  assert.equal(a.candidates.length, 1);
  assert.equal(a.duplicate.match_id, null, 'Grok wrongly matched the light to the leak');
  const r = await submit(a, '204', note);
  assert.equal(r.linked, false); assert.notEqual(r.work_order.id, S.leak);
  S.light = r.work_order.id;
  assert.equal(r.work_order.category, 'Electrical');
});

check('Light is routed In-House with Grok explanation; no circular scope auto-flip', async () => {
  let d = (await api.get('/api/workorders/' + S.light)).body;
  assert.equal(d.route, 'in_house', d.route_reason); assert.equal(d.route_source, 'grok'); assert.ok(d.route_reason.length > 20);
  assert.ok(!d.events.some(e => e.type === 'scope_clear'), 'the Grok-routes-in-house => scope-clear auto-flip is removed');
  S.lightScopeFromGrok = d.scope_status;
  if (d.scope_status !== 'clear') { // scope comes only from Grok's own triage or the admin; here the admin confirms it
    d = (await api.post(`/api/workorders/${S.light}/scope`, { scope_notes: 'Single lamp/ballast out in the fixture over the back row; replace lamp and ballast.' })).body;
    assert.equal(d.route, 'in_house', d.route_reason);
  }
  assert.ok(['clear', 'confirmed'].includes(d.scope_status));
  const e = d.estimate;
  assert.equal(e.status, 'estimated'); assert.ok(['public_benchmark', 'mixed'].includes(e.basis), e.basis);
  assert.ok(e.low <= 250, `light-out lower bound should not exceed ~$250, got ${e.low}`);
  assert.ok(e.benchmarks_used.length >= 1 && e.benchmarks_used.every(b => /^https?:\/\//.test(b.source_url) && /BENCHMARK ESTIMATE/.test(b.label)));
  S.lightEstimate = e;
});

check('Routing prompt no longer makes the unsupported "~19,000 in-house tickets" claim', async () => {
  const src = require('fs').readFileSync(path.join(__dirname, '..', 'server', 'ai.js'), 'utf8');
  assert.ok(!/19,000/.test(src));
  const d = (await api.get('/api/workorders/' + S.leak)).body; // active leak with unknown cause must not be routed in-house
  assert.notEqual(d.route, 'in_house');
});

check('Unclear job goes to Needs Review and shows Insufficient data', async () => {
  const note = 'Strange sweet chemical smell in the room since this morning, no idea where it is coming from.';
  const a = await api.analyze('313', note, path.join(FIX, 'leak_room204.jpg'));
  const r = await submit(a, '313', note);
  S.odor = r.work_order.id;
  const d = (await api.get('/api/workorders/' + S.odor)).body;
  assert.equal(d.route, 'needs_review', d.route_reason);
  assert.equal(d.estimate.status, 'insufficient_data');
});

check('Urgent unscoped/unpriced job stays visible (not ranked)', async () => {
  const rk = (await api.get('/api/ranking')).body;
  assert.ok(rk.urgent.some(u => u.id === S.leak), 'leak should be in urgent list before scope is confirmed');
  assert.ok(!rk.ranked.some(r => r.id === S.leak));
});

check('Confirmed roof repair is routed Outsourced; estimate shows dataset sources + assumptions', async () => {
  const d = (await api.post(`/api/workorders/${S.leak}/scope`, { scope_notes: 'Roofer inspection confirmed a failed membrane seam and flashing on the flat roof section directly above Room 204 (about 200 sq ft). Section repair needed. Roof access requires a boom lift or scaffold.', category: 'Roofing' })).body;
  assert.equal(d.scope_status, 'confirmed'); assert.equal(d.route, 'outsourced', d.route_reason);
  assert.ok(d.required_items.some(i => /access|lift|scaffold/i.test(i)), 'required items: ' + JSON.stringify(d.required_items));
  assert.equal(d.estimate.status, 'estimated', JSON.stringify(d.estimate.rationale));
  assert.ok(d.estimate.low > 0 && d.estimate.high >= d.estimate.low);
  assert.ok(d.estimate.high >= 2500, `outsourced roof seam repair upper bound should not sit below ~$2,500, got ${d.estimate.high}`);
  assert.ok(['public_benchmark', 'mixed'].includes(d.estimate.basis), d.estimate.basis);
  assert.ok(d.estimate.benchmarks_used.length >= 1 && d.estimate.benchmarks_used.every(b => /^https?:\/\//.test(b.source_url) && /not a quote/.test(b.label)));
  assert.ok(d.estimate.high > d.estimate.comparable_stats.p90 * 1.5, 'outsourced estimate is not capped at +50% of the dataset P90');
  assert.ok(['low', 'medium', 'high'].includes(d.estimate.confidence));
  assert.ok(d.estimate.sources.length >= 5 && d.estimate.sources.every(s => /^WO-S-/.test(s.id)));
  assert.ok(d.estimate.cited_ids.length >= 1); assert.ok(d.estimate.assumptions.length >= 1);
  assert.ok(d.events.filter(e => e.type === 'routed').length >= 2, 'routing history kept');
  S.leakEstimate = d.estimate; console.log(`estimates: roof ${d.estimate.low}-${d.estimate.high} (${d.estimate.basis}); light ${S.lightEstimate?.low}-${S.lightEstimate?.high} (${S.lightEstimate?.basis})`);
});

check('Admin can move a job without losing history', async () => {
  const beforeEv = (await api.get('/api/workorders/' + S.odor)).body.events;
  const d = (await api.post(`/api/workorders/${S.odor}/move`, { route: 'outsourced', reason: 'Call an industrial hygienist / HVAC contractor to diagnose' })).body;
  assert.equal(d.route, 'outsourced'); assert.equal(d.route_source, 'admin');
  assert.equal(d.events.length, beforeEv.length + 1);
  for (const e of beforeEv) assert.ok(d.events.some(x => x.id === e.id && x.summary === e.summary));
  assert.ok(d.events.at(-1).type === 'moved' && d.events.at(-1).detail.from === 'needs_review');
});

check('Seed vendor suggestions are labeled unverified, never approved, never called', async () => {
  const r = (await api.post(`/api/workorders/${S.leak}/seed-vendors`)).body;
  assert.ok(r.added >= 3 && /UNVERIFIED, NOT CALLED/.test(r.label));
  const seeds = r.detail.phones.filter(p => p.kind === 'seed_unverified');
  assert.ok(seeds.length >= 3 && seeds.every(p => !p.approved && /^https?:\/\//.test(p.source_url)));
  const blocked = await api.post(`/api/workorders/${S.leak}/calls`, { phone_id: seeds[0].id });
  assert.equal(blocked.status, 403);
  assert.equal(r.detail.calls.filter(c => c.status === 'completed').length, 0);
});

check('In-house comparison job (corridor lights) is created and routed In-House', async () => {
  const note = 'Six fluorescent fixtures in the corridor outside room 208 are out; the whole corridor is dark.';
  const a = await api.analyze('208', note, path.join(FIX, 'light_out_room204.jpg'));
  const r = await submit(a, '208', note); S.cmp = r.work_order.id;
  let d = (await api.get('/api/workorders/' + S.cmp)).body;
  assert.equal(d.route, 'in_house', d.route_reason);
  if (!['clear', 'confirmed'].includes(d.scope_status)) d = (await api.post(`/api/workorders/${S.cmp}/scope`, { scope_notes: 'Replace lamps and failed ballasts on six corridor fixtures.' })).body;
  assert.equal(d.route, 'in_house', d.route_reason);
});

check('One shared ranking includes both pages with per-job explanations', async () => {
  const rk = (await api.get('/api/ranking')).body;
  const ids = rk.ranked.map(r => r.id);
  assert.ok(ids.includes(S.leak) && ids.includes(S.light), JSON.stringify(rk.unranked));
  for (const r of rk.ranked) { assert.match(r.explanation, /impact per \$1k/); assert.doesNotMatch(r.explanation, /undefined/); }
  const ih = (await api.get('/api/workorders?route=in_house')).body, os = (await api.get('/api/workorders?route=outsourced')).body;
  assert.equal(ih.find(w => w.id === S.light).ranking.rank, rk.ranked.find(r => r.id === S.light).rank);
  assert.equal(os.find(w => w.id === S.leak).ranking.rank, rk.ranked.find(r => r.id === S.leak).rank);
  S.rankBefore = Object.fromEntries(rk.ranked.map(r => [r.id, r.rank]));
});

check('Grok live web search finds real local vendors with source links', async () => {
  const r = (await api.post(`/api/workorders/${S.leak}/vendor-search`)).body;
  assert.equal(r.source, 'grok_live_search', r.error);
  assert.ok(r.data.vendors.length >= 1);
  for (const v of r.data.vendors) assert.match(v.source_url, /^https?:\/\//);
  S.realVendorPhone = r.detail.phones.find(p => p.kind === 'grok_vendor');
  assert.ok(S.realVendorPhone && !S.realVendorPhone.approved);
});

check('Unapproved numbers are blocked server-side', async () => {
  const r1 = await api.post(`/api/workorders/${S.leak}/calls`, { phone_id: S.realVendorPhone.id });
  assert.equal(r1.status, 403); assert.equal(r1.body.blocked, true);
  const r2 = await api.post(`/api/workorders/${S.leak}/calls`, { number: '+1 617 555 0199' });
  assert.equal(r2.status, 403);
  // a number approved for one work order is NOT approved for another
  let d = (await api.post(`/api/workorders/${S.odor}/phones`, { number: '+1-555-0100', label: 'My test number', kind: 'my_test' })).body;
  const p = d.phones[0];
  d = (await api.post(`/api/workorders/${S.leak}/phones`, { number: '+1-555-0100', label: 'My test number', kind: 'my_test' })).body;
  const pLeak = d.phones.find(x => x.number === '+15550100');
  await api.post(`/api/workorders/${S.odor}/phones/${p.id}/approve`, { approved: true });
  const r3 = await api.post(`/api/workorders/${S.leak}/calls`, { phone_id: pLeak.id });
  assert.equal(r3.status, 403, 'approval must be per work order');
  const d2 = (await api.get('/api/workorders/' + S.leak)).body;
  assert.equal(d2.calls.filter(c => c.status === 'blocked').length, 4);
  S.testPhoneOdor = p;
});

check('Approved test number call succeeds (SIMULATED) with diagnostic pricing for an unclear job', async () => {
  const pv = (await api.post(`/api/workorders/${S.odor}/calls/preview`, { phone_id: S.testPhoneOdor.id })).body;
  assert.equal(pv.number, '+15550100'); assert.equal(pv.mode, 'diagnostic'); assert.ok(pv.script.questions.length >= 2);
  const noPreview = await api.post(`/api/workorders/${S.odor}/calls`, { phone_id: S.testPhoneOdor.id });
  assert.equal(noPreview.status, 400, 'dialing without preview must fail');
  const c = (await api.post(`/api/workorders/${S.odor}/calls`, { phone_id: S.testPhoneOdor.id, preview_id: pv.preview_id, token: pv.token })).body;
  assert.equal(c.simulated, true);
  const q = c.detail.quotes[0];
  assert.ok(q.price > 0 && q.inclusions.length && q.exclusions.length && q.availability, JSON.stringify(q));
  assert.equal(q.quote_type, 'diagnostic');
});

async function addApproveCall(wo, number, label) {
  let d = (await api.post(`/api/workorders/${wo}/phones`, { number, label, kind: 'manual' })).body;
  const p = d.phones.find(x => x.number === number.replace(/[^\d+]/g, '').replace(/^\+?1?/, '+1'));
  await api.post(`/api/workorders/${wo}/phones/${p.id}/approve`, { approved: true });
  const pv = (await api.post(`/api/workorders/${wo}/calls/preview`, { phone_id: p.id })).body;
  assert.equal(pv.mode, 'repair_quote');
  return (await api.post(`/api/workorders/${wo}/calls`, { phone_id: p.id, preview_id: pv.preview_id, token: pv.token })).body;
}

check('$3,000 quote excluding access equipment vs $4,500 including it: scope difference flagged', async () => {
  const a = await addApproveCall(S.leak, '+1-555-0101', 'Vendor A (SIMULATED)');
  const b = await addApproveCall(S.leak, '+1-555-0102', 'Vendor B (SIMULATED)');
  const d = b.detail;
  const qa = d.quotes.find(q => q.price === 3000), qb = d.quotes.find(q => q.price === 4500);
  assert.ok(qa && qb && qa.simulated && qb.simulated);
  assert.equal(d.comparison.scope_difference, true);
  const ra = d.comparison.rows.find(r => r.quote_id === qa.id), rb = d.comparison.rows.find(r => r.quote_id === qb.id);
  assert.equal(ra.complete, false); assert.ok(ra.flags.some(f => /EXCLUDES/.test(f)));
  assert.equal(rb.complete, true); assert.match(d.comparison.summary, /not an apples-to-apples/);
  S.qb = qb.id;
});

check('A roleplayed test-number quote is labeled and excluded from the comparable comparison', async () => {
  const d0 = (await api.get('/api/workorders/' + S.leak)).body;
  assert.equal(d0.comparison.scope_difference, true);
  let d = (await api.get('/api/workorders/' + S.leak)).body;
  let p = d.phones.find(x => x.number === '+15550100');
  if (!p) {
    d = (await api.post(`/api/workorders/${S.leak}/phones`, { number: '+1-555-0100', label: 'My test number', kind: 'my_test' })).body;
    p = d.phones.find(x => x.number === '+15550100');
  }
  await api.post(`/api/workorders/${S.leak}/phones/${p.id}/approve`, { approved: true });
  const pv = (await api.post(`/api/workorders/${S.leak}/calls/preview`, { phone_id: p.id })).body;
  const c = (await api.post(`/api/workorders/${S.leak}/calls`, { phone_id: p.id, preview_id: pv.preview_id, token: pv.token })).body;
  d = c.detail;
  const testQ = d.quotes.find(q => q.test_call || q.number === '+15550100' || q.source === 'simulated_call_grok_roleplay');
  assert.ok(testQ, 'expected a test-call quote');
  const row = d.comparison.rows.find(r => r.quote_id === testQ.id);
  assert.equal(row.test_call, true);
  assert.equal(row.in_comparison, false);
  assert.equal(row.complete, false);
  assert.equal(d.quotes.filter(q => q.price === 3000 || q.price === 4500).length, 2);
  assert.equal(d.comparison.scope_difference, true);
  const sel = await api.post(`/api/workorders/${S.leak}/quotes/${testQ.id}/select`);
  assert.equal(sel.status, 400);
  assert.match(sel.body.error, /not comparables|test-call/i);
  assert.ok(d.comparison.rows.find(r => r.price === 4500 && r.complete));
});

check('Selecting the complete $4,500 quote updates the shared ranking vs the in-house comparison job; Grok estimate stays visible', async () => {
  // Grok's new estimates can put the roof job anywhere relative to $4,500, so the demo pins the in-house comparison
  // job's cost (admin-entered, labeled) BETWEEN the roof job's two cost bases, which makes the rank change deterministic.
  const rk0 = (await api.get('/api/ranking')).body;
  const roof0 = rk0.ranked.find(r => r.id === S.leak), cmp0 = [...rk0.ranked, ...rk0.unranked].find(r => r.id === S.cmp);
  const P = roof0.per_1k, Q = roof0.impact.score / 4.5;
  assert.ok(Math.abs(P - Q) / Q > 0.05, `roof estimate midpoint ($${roof0.cost.cost}) is too close to $4,500 for a visible rank change; rerun`);
  const T = (P + Q) / 2, amount = Math.round(cmp0.impact.score / T * 1000);
  const ov = (await api.post(`/api/workorders/${S.cmp}/cost-override`, { amount, reason: 'DEMO: admin-entered internal cost for 6 fixtures (chosen to sit between the roof job\'s two cost bases)' })).body;
  assert.equal(ov.rank.cost.cost, amount); assert.ok(ov.estimate.status === 'estimated' || ov.estimate.status === 'insufficient_data'); // Grok estimate still on the record
  const before = (await api.get('/api/ranking')).body;
  const d = (await api.post(`/api/workorders/${S.leak}/quotes/${S.qb}/select`)).body;
  const afterRk = (await api.get('/api/ranking')).body;
  const rb = id => before.ranked.find(r => r.id === id).rank, ra = id => afterRk.ranked.find(r => r.id === id).rank;
  assert.equal(afterRk.ranked.find(r => r.id === S.leak).cost.cost, 4500); assert.match(afterRk.ranked.find(r => r.id === S.leak).cost.basis, /Selected quote/);
  assert.deepEqual(d.estimate.low, S.leakEstimate.low); assert.deepEqual(d.estimate.high, S.leakEstimate.high);
  assert.ok(d.original_estimate && d.original_estimate.status); // first-ever Grok estimate is also kept
  console.log(`rank change: roof ${rb(S.leak)} -> ${ra(S.leak)} (${P.toFixed(1)} -> ${(Q).toFixed(1)}/1k) vs in-house comparison ${rb(S.cmp)} -> ${ra(S.cmp)} (${T.toFixed(1)}/1k); light ${rb(S.light)} -> ${ra(S.light)}`);
  assert.notEqual(Math.sign(rb(S.leak) - rb(S.cmp)), Math.sign(ra(S.leak) - ra(S.cmp)), 'roof job and in-house comparison job must swap order');
  assert.notEqual(rb(S.leak), ra(S.leak));
});

check('Admin priority override changes the shared ranking and is explained', async () => {
  const d = (await api.post(`/api/workorders/${S.leak}/priority`, { override: 'critical', reason: 'Rain forecast; classroom closed' })).body;
  assert.equal(d.rank.rank, 1); assert.match(d.rank.explanation, /override: CRITICAL/); assert.doesNotMatch(d.rank.explanation, /undefined/);
  const d2 = (await api.post(`/api/workorders/${S.leak}/priority`, { override: null })).body;
  assert.ok(d2.rank.rank > 1);
  assert.equal(d2.events.filter(e => e.type === 'priority_override').length, 2);
});

check('State persists across a server restart', async () => {
  const before = (await api.get('/api/workorders/' + S.leak)).body;
  await stop(srv); srv = await startServer(PORT, srv.varDir); api = client(srv.base);
  const after = (await api.get('/api/workorders/' + S.leak)).body;
  assert.equal(after.selected_quote_id, before.selected_quote_id); assert.equal(after.events.length, before.events.length);
  assert.equal(after.reports.length, 2); assert.equal(after.rank.rank, before.rank.rank);
});
