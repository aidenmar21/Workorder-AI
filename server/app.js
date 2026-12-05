const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const dbm = require('./db');
const ds = require('./dataset');
const ai = require('./ai');
const grok = require('./grok');
const tel = require('./telephony');
const ranking = require('./ranking');
const sample = require('./seed');
// DEMO_MODE=1 (the default): Workorder AI opens with sample jobs, sample photos on the report form, and staff reports pinned on top.
const demoOn = () => process.env.DEMO_MODE !== '0';

const db = () => dbm.get();
const now = () => new Date().toISOString();
grok.setLogger(l => { try { db().prepare('INSERT INTO grok_log (ts,purpose,model,ok,ms,error) VALUES (?,?,?,?,?,?)').run(now(), l.purpose, l.model, l.ok, l.ms, l.error); } catch {} });

const app = express();
app.use(express.json({ limit: '15mb' }));

// ---- Idempotency (double taps, retries on flaky Wi-Fi) ----
// A client may send `Idempotency-Key: <opaque id>` on any POST under /api. The first request with a key runs
// normally; its 2xx response is stored in SQLite. A repeat with the same key and the same request replays the stored
// response (header `Idempotent-Replay: true`) instead of running again. A duplicate that arrives while the first is
// still in flight waits for it and gets the same answer. Reusing a key for a different request is a 422.
// Requests without the header behave exactly as before (CLI, tests, curl).
const inflightKeys = new Map();
function idempotency(req, res, next) {
  const key = req.get('Idempotency-Key');
  if (req.method !== 'POST' || !key) return next();
  if (!/^[\w.:-]{8,128}$/.test(key)) return res.status(400).json({ error: 'Invalid Idempotency-Key: use 8 to 128 letters, digits, dots, dashes, underscores or colons.' });
  const fp = crypto.createHash('sha256').update(`${req.method} ${req.originalUrl.split('?')[0]} ${JSON.stringify(req.body || {})}`).digest('hex');
  const replay = (status, body) => { res.set('Idempotent-Replay', 'true'); res.status(status).json(body); };
  const reused = () => res.status(422).json({ error: 'This Idempotency-Key was already used for a different request.' });
  const row = db().prepare('SELECT fingerprint, status, response FROM idempotency_keys WHERE key=?').get(key);
  if (row) return row.fingerprint === fp ? replay(row.status, JSON.parse(row.response)) : reused();
  const pending = inflightKeys.get(key);
  if (pending) return pending.fp !== fp ? reused() : pending.promise.then(r => replay(r.status, r.body));
  let done; const promise = new Promise(r => { done = r; });
  const entry = { fp, promise }; inflightKeys.set(key, entry);
  const release = (status, body) => {
    if (inflightKeys.get(key) !== entry) return;
    try {
      if (status >= 200 && status < 300) {
        db().prepare("DELETE FROM idempotency_keys WHERE created_at < ?").run(new Date(Date.now() - 24 * 3600 * 1000).toISOString());
        db().prepare('INSERT OR IGNORE INTO idempotency_keys(key, fingerprint, status, response, created_at) VALUES (?,?,?,?,?)').run(key, fp, status, JSON.stringify(body), new Date().toISOString());
      }
    } finally { inflightKeys.delete(key); done({ status, body }); }
  };
  const origJson = res.json.bind(res);
  res.json = body => { release(res.statusCode, body); return origJson(body); };
  res.on('finish', () => release(res.statusCode, { error: 'Request finished without a JSON body.' })); // safety net; json() normally releases first
  next();
}
app.use('/api', idempotency);
app.use(express.static(path.join(__dirname, '..', 'public')));
app.use('/uploads', express.static(dbm.UPLOAD_DIR));
const upload = multer({ dest: dbm.UPLOAD_DIR, limits: { fileSize: 10 * 1024 * 1024 } });

const ah = fn => (req, res) => fn(req, res).catch(e => { console.error(e); res.status(500).json({ error: String(e.message || e) }); });
const J = (s, d) => { try { return s ? JSON.parse(s) : d; } catch { return d; } };
function event(wo_id, type, summary, detail = {}, actor = 'system') {
  db().prepare('INSERT INTO events (wo_id,ts,type,actor,summary,detail) VALUES (?,?,?,?,?,?)').run(wo_id, now(), type, actor, summary, JSON.stringify(detail));
}
function getWO(id) { return db().prepare('SELECT * FROM work_orders WHERE id=?').get(id); }
function touch(id, fields) {
  const keys = Object.keys(fields);
  db().prepare(`UPDATE work_orders SET ${keys.map(k => `${k}=?, `).join('')}updated_at=? WHERE id=?`).run(...keys.map(k => fields[k]), now(), id);
}
const ROUTE_LABEL = { in_house: 'In-House', outsourced: 'Outsourced', needs_review: 'Needs Review' };

// ---------- status / dataset ----------
app.get('/api/status', (req, res) => {
  const g = db().prepare('SELECT COUNT(*) n, SUM(ok) ok FROM grok_log').get();
  const lastErr = db().prepare('SELECT ts,purpose,error FROM grok_log WHERE ok=0 ORDER BY id DESC LIMIT 1').get();
  res.json({ grok: { configured: grok.available(), model: grok.MODEL, search_model: grok.SEARCH_MODEL, calls: g.n, ok: g.ok || 0, last_error: lastErr || null },
    telephony: tel.status(), labor_rate_usd: ds.LABOR_RATE, demo: { on: demoOn(), call_number: callNumber() }, seeded_at: db().prepare("SELECT v FROM meta WHERE k='seeded_at'").get()?.v,
    dataset: 'Enlaye/Grokathon data/schools (PUBLIC + DERIVED + SIMULATED files)' });
});
app.get('/api/buildings', (req, res) => res.json(ds.mapBuildings()));
app.get('/api/buildings/:id/map', (req, res) => {
  const m = ds.floorMap(req.params.id);
  if (!m.building) return res.status(404).json({ error: 'unknown building' });
  m.open_work_orders = db().prepare("SELECT id, room, title, category, route FROM work_orders WHERE building_id=? AND status!='Closed'").all(req.params.id);
  res.json(m);
});

// ---------- reporting ----------
class HttpErr extends Error { constructor(status, msg) { super(msg); this.status = status; } }
function checkRoom(building_id, room) {
  const building = ds.buildingInfo(building_id);
  if (!building || !room) throw new HttpErr(400, 'building_id and room required');
  if (!Object.values(ds.floorMap(building_id).floors).flat().includes(String(room))) throw new HttpErr(400, `Room ${room} is not on the ${building.name} floor map`);
  return building;
}
function savePhoto(file) {
  if (!file) throw new HttpErr(400, 'A photo is required to continue');
  const ext = (file.mimetype.split('/')[1] || 'jpg').replace('jpeg', 'jpg');
  const photo = `${file.filename}.${ext}`;
  fs.renameSync(file.path, path.join(dbm.UPLOAD_DIR, photo));
  return { photo, dataUrl: `data:${file.mimetype};base64,${fs.readFileSync(path.join(dbm.UPLOAD_DIR, photo)).toString('base64')}` };
}
const openInRoom = (building_id, room) => db().prepare("SELECT id,title,description,category,room FROM work_orders WHERE building_id=? AND room=? AND status!='Closed'").all(building_id, room);
const httpAh = fn => ah(async (req, res) => { try { await fn(req, res); } catch (e) { if (e.status) return res.status(e.status).json({ error: e.message }); throw e; } });

app.post('/api/reports/analyze', upload.single('photo'), httpAh(async (req, res) => {
  const { building_id, room, note } = req.body;
  const building = checkRoom(building_id, room);
  const { photo, dataUrl } = savePhoto(req.file);
  const a = await ai.analyzeReport({ building, room, note, photo: dataUrl });
  const candidates = openInRoom(building_id, room);
  const dup = await ai.findDuplicate({ report: { room, ...a.data }, candidates });
  res.json({ analysis: a.data, analysis_source: a.source, analysis_error: a.error, photo, candidates, duplicate: dup.data, duplicate_source: dup.source });
}));

async function createReport({ building_id, room, note, photo, analysis = {}, analysis_source, final, link_to, reporter = 'Staff' }) {
  if (!final || !final.description || !final.category) throw new HttpErr(400, 'final description and category required');
  const photoName = photo ? path.basename(String(photo)) : '';
  if (!photoName || !fs.existsSync(path.join(dbm.UPLOAD_DIR, photoName))) throw new HttpErr(400, 'A photo is required to submit a report (including when linking to an existing work order)');
  const edited = (final.description !== analysis.description || final.category !== analysis.category) ? 1 : 0;
  const insReport = wo_id => db().prepare(`INSERT INTO reports (wo_id,building_id,room,reporter,note,photo,grok_description,grok_category,final_description,final_category,edited,grok_source,created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(wo_id, building_id, room, reporter, note || '', photoName, analysis.description || null, analysis.category || null, final.description, final.category, edited, analysis_source || 'grok', now()).lastInsertRowid;
  if (link_to) {
    const wo = getWO(link_to);
    if (!wo || wo.room !== room || wo.building_id !== building_id) throw new HttpErr(400, 'Can only link to an open work order in the same room');
    if (wo.status !== 'Open') throw new HttpErr(400, 'Cannot link to a closed work order');
    const rid = insReport(wo.id);
    event(wo.id, 'report_linked', `Staff report #${rid} linked as the same issue`, { report_id: rid, description: final.description }, reporter);
    touch(wo.id, {});
    await doRoute(wo.id, 'report_linked'); // more reports can raise the impact, so Grok re-checks urgency
    return { work_order: getWO(wo.id), linked: true, report_id: rid };
  }
  const n = db().prepare('SELECT COUNT(*) n FROM work_orders').get().n + 1;
  const id = `WO-${String(n).padStart(4, '0')}`;
  const scope = analysis.scope_clarity === 'clear' ? 'clear' : 'unclear';
  db().prepare(`INSERT INTO work_orders (id,building_id,room,title,description,category,urgency,hazards,affected_area,dataset_patterns,scope_status,required_items,status,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(id, building_id, room, final.title || analysis.title || `Issue in Room ${room}`, final.description, final.category,
    final.urgency || analysis.urgency || 'Normal', JSON.stringify(analysis.hazards || {}), analysis.affected_area || 'room', JSON.stringify(analysis.dataset_patterns || []),
    scope, '[]', 'Open', now(), now());
  const rid = insReport(id);
  event(id, 'created', `Work order created from staff report #${rid}${edited ? ' (staff edited Grok\'s description/category)' : ''}`,
    { report_id: rid, grok_description: analysis.description, grok_category: analysis.category, final }, reporter);
  await doRoute(id, 'created');
  await doEstimate(id);
  return { work_order: getWO(id), linked: false, report_id: rid };
}
app.post('/api/reports', httpAh(async (req, res) => res.json(await createReport(req.body))));

// One step for staff: photo + optional note in, finished work order out. Grok writes it up, checks for the same
// problem already open in the room (links it when confident), sets urgency by impact, routes and prices it.
const AUTO_LINK_CONFIDENCE = 0.7;
const PIN_REASON = 'Your report (demo): pinned to the top';
app.post('/api/reports/quick', upload.single('photo'), httpAh(async (req, res) => {
  const { building_id, room, note, reporter } = req.body;
  const building = checkRoom(building_id, room);
  const { photo, dataUrl } = savePhoto(req.file);
  const a = await ai.analyzeReport({ building, room, note, photo: dataUrl });
  const dup = await ai.findDuplicate({ report: { room, ...a.data }, candidates: openInRoom(building_id, room) });
  const link = dup.data.match_id && Number(dup.data.confidence ?? 0) >= AUTO_LINK_CONFIDENCE ? dup.data.match_id : null;
  const r = await createReport({ building_id, room, note, photo, analysis: a.data, analysis_source: a.source, reporter: reporter || 'Staff',
    final: { title: a.data.title, description: a.data.description, category: a.data.category, urgency: a.data.urgency }, link_to: link });
  if (demoOn()) { // demo: what you just reported goes to the very top, above the sample jobs
    touch(r.work_order.id, { priority_override: 'critical', override_reason: PIN_REASON });
    event(r.work_order.id, 'priority_override', 'Demo: your report is pinned to the top of the list', { override: 'critical' }, 'system');
  }
  res.json({ ...r, job: detail(r.work_order.id), analysis_source: a.source, duplicate: dup.data });
}));

async function doRoute(id, why) {
  const wo = getWO(id);
  const reports = db().prepare('SELECT * FROM reports WHERE wo_id=?').all(id);
  const r = await ai.route(wo, reports, ds.buildingInfo(wo.building_id));
  const d = r.data, prev = wo.route, prevUrg = wo.urgency;
  const missing = (d.missing_info || []).filter(Boolean);
  const fields = { route: d.route, route_reason: `${d.handler ? d.handler + ': ' : ''}${d.reason}${d.needs_inspection && missing.length ? ` Before the fix, find out: ${missing.join('; ')}.` : ''}`,
    route_confidence: d.confidence, route_source: r.source, required_items: JSON.stringify(d.required_items || []), needs_inspection: d.needs_inspection ? 1 : 0 };
  const keepAdminUrgency = wo.urgency_source === 'admin';
  if (!keepAdminUrgency) Object.assign(fields, { urgency: d.urgency, urgency_reason: d.urgency_reason || null, urgency_source: r.source, urgency_evidence: JSON.stringify(d.urgency_evidence || []) });
  touch(id, fields);
  const who = r.source === 'grok' ? 'Grok' : 'Fallback';
  event(id, 'routed', `${who}: ${ROUTE_LABEL[d.route]}${prev && prev !== d.route ? ` (was ${ROUTE_LABEL[prev] || prev})` : ''} · ${keepAdminUrgency ? wo.urgency : d.urgency} urgency${!keepAdminUrgency && prevUrg && prevUrg !== d.urgency ? ` (was ${prevUrg})` : ''}${d.needs_inspection ? ' · inspect first' : ''}`,
    { ...d, from: prev, trigger: why, source: r.source, error: r.error }, r.source === 'grok' ? 'Grok' : 'system');
  return r;
}
// Every open outsourced job gets a live Grok estimated quote: runs at startup and after a reset, one job at a time.
// A reset bumps the generation, so a pass still running against the old data stops and a fresh pass runs.
let pricing = null, pricingGen = 0, pricingAgain = false;
function priceOutsourced(newData = false) {
  if (newData) pricingGen++;
  if (!grok.available()) return null;
  if (pricing) { pricingAgain = true; return pricing; }
  const gen = pricingGen;
  // Sample jobs are re-triaged by Grok (urgency from the dataset evidence, team), then outsourced jobs get a Grok quote.
  const triage = db().prepare("SELECT id FROM work_orders WHERE status!='Closed' AND urgency_source='sample'").all().map(w => w.id);
  pricing = (async () => {
    for (const id of triage) {
      if (gen !== pricingGen) break;
      try { if (getWO(id)) await doRoute(id, 'dataset_triage'); } catch (e) { console.error('triage', id, e.message); }
    }
    const ids = db().prepare("SELECT id, estimate FROM work_orders WHERE route='outsourced' AND status!='Closed'").all()
      .filter(w => { const e = J(w.estimate, null); return !e || e.source !== 'grok' || e.status !== 'estimated'; }).map(w => w.id);
    for (const id of ids) {
      if (gen !== pricingGen) break;
      try { if (getWO(id)) await doEstimate(id); } catch (e) { console.error('estimate', id, e.message); }
    }
  })().finally(() => { pricing = null; if (pricingAgain) { pricingAgain = false; priceOutsourced(); } });
  return pricing;
}
async function doEstimate(id) {
  const wo = getWO(id);
  const r = await ai.estimate(wo);
  const e = { ...r.data, source: r.source, at: now() };
  touch(id, { estimate: JSON.stringify(e), original_estimate: wo.original_estimate || JSON.stringify(e) });
  event(id, 'estimated', e.status === 'estimated' ? `Grok ${e.kind === 'diagnostic' ? 'diagnostic-visit estimate' : wo.route === 'outsourced' ? 'quote estimate' : 'cost estimate'} $${e.low.toLocaleString()}–$${e.high.toLocaleString()}` : `Insufficient data: ${e.rationale}`,
    { status: e.status, kind: e.kind, low: e.low, high: e.high, source: r.source, error: r.error }, r.source === 'grok' ? 'Grok' : 'system');
  return e;
}

// ---------- work orders ----------
// Role-played / "my test number" quotes are labeled and are not treated as real comparables.
// Demo persona quotes (simulated_call_persona, +1-555-0101 / +1-555-0102) stay in the comparison.
function isTestCallQuote(q) {
  const src = q.source || '';
  const num = tel.normalize(q.number);
  return src === 'simulated_call_grok_roleplay' || num === '+15550100' || q.kind === 'my_test' || q.test_call === true;
}
function listify(v) { return Array.isArray(v) ? v : J(v, []); }

function quoteComparison(wo, quotes) {
  const required = listify(wo.required_items);
  const groups = [/access|lift|scaffold|crane|boom/i, /permit/i, /disposal|debris|dumpster/i, /warrant/i, /ceiling tile/i];
  const keyOf = item => groups.find(g => g.test(item)) || new RegExp(item.split(/\W+/).filter(w => w.length > 4).slice(0, 2).join('|') || item, 'i');
  const rows = quotes.map(q => {
    const test_call = isTestCallQuote(q);
    const inc = listify(q.inclusions), exc = listify(q.exclusions);
    const items = required.map(item => {
      const k = keyOf(item);
      const excluded = exc.some(x => k.test(x)), included = inc.some(x => k.test(x));
      return { item, status: excluded ? 'excluded' : included ? 'included' : 'not_mentioned' };
    });
    const complete = !test_call && items.every(i => i.status === 'included');
    const flags = test_call
      ? ['Simulated test call — not a comparable quote']
      : items.filter(i => i.status !== 'included').map(i => `${i.status === 'excluded' ? 'EXCLUDES' : 'Does not mention'} required item: ${i.item}`);
    return { quote_id: q.id, vendor_name: q.vendor_name, price: q.price, items, complete, test_call, in_comparison: !test_call, flags };
  });
  const comparable = rows.filter(r => r.in_comparison);
  const differ = comparable.length > 1 && required.some((_, idx) => new Set(comparable.map(r => r.items[idx].status)).size > 1);
  let summary = null;
  if (differ) {
    const cheapest = [...comparable].sort((a, b) => a.price - b.price)[0];
    const completeRows = comparable.filter(r => r.complete);
    summary = `Quotes do not cover the same required items. ${cheapest.complete ? '' : `The lowest price ($${cheapest.price.toLocaleString()}, ${cheapest.vendor_name}) ${cheapest.flags.join('; ')} — it is not an apples-to-apples price.`}${completeRows.length ? ` Complete quote(s): ${completeRows.map(r => `$${r.price.toLocaleString()} ${r.vendor_name}`).join(', ')}.` : ''}`;
  }
  const nTest = rows.filter(r => r.test_call).length;
  const method = 'Rule-based keyword check of each quote\'s inclusions/exclusions against the required items Grok identified for this job. Simulated test-call and Grok role-play quotes are tagged and excluded from the comparison (demo persona quotes at +1-555-0101 / +1-555-0102 remain in it).';
  return { required_items: required, rows, scope_difference: differ, summary, method, test_call_count: nTest };
}

function detail(id) {
  const wo = getWO(id); if (!wo) return null;
  const rk = ranking.compute(db());
  const quotes = db().prepare('SELECT * FROM quotes WHERE wo_id=? ORDER BY id').all(id);
  return {
    ...wo, hazards: J(wo.hazards, {}), urgency_evidence: J(wo.urgency_evidence, []), dataset_evidence: ds.urgencyEvidence({ building_id: wo.building_id, room: wo.room, category: wo.category, dataset_patterns: J(wo.dataset_patterns, []) }), required_items: J(wo.required_items, []), dataset_patterns: J(wo.dataset_patterns, []),
    estimate: J(wo.estimate, null), original_estimate: J(wo.original_estimate, null), building: ds.buildingInfo(wo.building_id),
    reports: db().prepare('SELECT * FROM reports WHERE wo_id=? ORDER BY id').all(id),
    events: db().prepare('SELECT * FROM events WHERE wo_id=? ORDER BY id').all(id).map(e => ({ ...e, detail: J(e.detail, {}) })),
    phones: db().prepare('SELECT * FROM phones WHERE wo_id=? ORDER BY id').all(id),
    calls: db().prepare("SELECT * FROM calls WHERE wo_id=? AND status!='previewed' ORDER BY id").all(id).map(c => ({ ...c, script: J(c.script, null), transcript: J(c.transcript, null) })),
    quotes: quotes.map(q => ({ ...q, inclusions: listify(q.inclusions), exclusions: listify(q.exclusions), test_call: isTestCallQuote(q) })),
    comparison: quoteComparison(wo, quotes),
    rank: rk.ranked.find(r => r.id === id) || null, unranked: rk.unranked.find(r => r.id === id) || null,
    call_mode: ai.callMode(wo),
  };
}

app.get('/api/workorders', (req, res) => {
  const rk = ranking.compute(db());
  const byId = Object.fromEntries([...rk.ranked, ...rk.unranked].map(r => [r.id, r]));
  let rows = db().prepare('SELECT * FROM work_orders ORDER BY id').all();
  if (req.query.route) rows = rows.filter(r => r.route === req.query.route);
  const rc = Object.fromEntries(db().prepare('SELECT wo_id, COUNT(*) n FROM reports GROUP BY wo_id').all().map(r => [r.wo_id, r.n]));
  res.json(rows.map(w => ({ ...w, hazards: J(w.hazards, {}), estimate: J(w.estimate, null), original_estimate: J(w.original_estimate, null), required_items: J(w.required_items, []), report_count: rc[w.id] || 0, ranking: byId[w.id] })));
});
app.get('/api/workorders/:id', (req, res) => { const d = detail(req.params.id); d ? res.json(d) : res.status(404).json({ error: 'not found' }); });
app.get('/api/ranking', (req, res) => res.json(ranking.compute(db())));

app.post('/api/workorders/:id/move', ah(async (req, res) => {
  const wo = getWO(req.params.id); const { route, reason, actor = 'Admin' } = req.body;
  if (!wo) return res.status(404).json({ error: 'not found' });
  if (!['in_house', 'outsourced'].includes(route)) return res.status(400).json({ error: 'route must be in_house or outsourced' });
  if (route === wo.route) return res.status(400).json({ error: 'already there' });
  touch(wo.id, { route, route_source: 'admin', route_reason: `Moved by admin from ${ROUTE_LABEL[wo.route] || 'unsorted'}: ${reason || 'no reason given'}. (Grok's earlier suggestion is kept in history.)` });
  event(wo.id, 'moved', `Admin moved job from ${ROUTE_LABEL[wo.route] || 'unsorted'} to ${ROUTE_LABEL[route]}`, { from: wo.route, to: route, reason }, actor);
  await doEstimate(wo.id); // in-house cost vs outside quote differ, so re-price for the new team
  res.json(detail(wo.id));
}));
app.post('/api/workorders/:id/urgency', (req, res) => {
  const wo = getWO(req.params.id); if (!wo) return res.status(404).json({ error: 'not found' });
  const { urgency, reason } = req.body;
  if (!ai.URGENCIES.includes(urgency)) return res.status(400).json({ error: `urgency must be one of ${ai.URGENCIES.join(', ')}` });
  touch(wo.id, { urgency, urgency_source: 'admin', urgency_reason: `Set by admin${reason ? ': ' + reason : ''}.` });
  event(wo.id, 'urgency', `Admin set urgency to ${urgency} (was ${wo.urgency})`, { from: wo.urgency, to: urgency, reason }, 'Admin');
  res.json(detail(wo.id));
});
app.post('/api/workorders/:id/scope', ah(async (req, res) => {
  const wo = getWO(req.params.id); if (!wo) return res.status(404).json({ error: 'not found' });
  const { scope_notes, actor = 'Admin', category } = req.body;
  if (!scope_notes) return res.status(400).json({ error: 'scope_notes required' });
  touch(wo.id, { scope_status: 'confirmed', scope_notes, ...(category ? { category } : {}) });
  event(wo.id, 'scope_confirmed', 'Admin confirmed scope', { scope_notes, category }, actor);
  await doRoute(wo.id, 'scope_confirmed');
  await doEstimate(wo.id);
  res.json(detail(wo.id));
}));
app.post('/api/workorders/:id/required-items', (req, res) => {
  const wo = getWO(req.params.id); if (!wo) return res.status(404).json({ error: 'not found' });
  const items = (req.body.items || []).map(s => String(s).trim()).filter(Boolean);
  touch(wo.id, { required_items: JSON.stringify(items) });
  event(wo.id, 'required_items', 'Admin edited required scope items', { items }, 'Admin');
  res.json(detail(wo.id));
});
app.post('/api/workorders/:id/reroute', ah(async (req, res) => { if (!getWO(req.params.id)) return res.status(404).end(); await doRoute(req.params.id, 'manual'); res.json(detail(req.params.id)); }));
app.post('/api/workorders/:id/estimate', ah(async (req, res) => { if (!getWO(req.params.id)) return res.status(404).end(); await doEstimate(req.params.id); res.json(detail(req.params.id)); }));
app.post('/api/workorders/:id/cost-override', (req, res) => {
  const wo = getWO(req.params.id); if (!wo) return res.status(404).json({ error: 'not found' });
  const amount = req.body.amount === null || req.body.amount === '' ? null : Number(req.body.amount);
  if (amount !== null && !(amount > 0)) return res.status(400).json({ error: 'Enter a cost above $0, like 1800, or leave it blank to clear the override.' });
  const before = ranking.compute(db()).ranked.find(r => r.id === wo.id)?.rank ?? null;
  touch(wo.id, { cost_override: amount, cost_override_reason: amount ? (req.body.reason || '') : null });
  const after = ranking.compute(db()).ranked.find(r => r.id === wo.id)?.rank ?? null;
  event(wo.id, 'cost_override', amount ? `Admin set internal cost $${amount.toLocaleString()} (Grok's estimate kept; rank ${before ?? '—'} → ${after ?? '—'})` : `Admin cleared cost override (rank ${before ?? '—'} → ${after ?? '—'})`, { amount, reason: req.body.reason, before, after }, 'Admin');
  res.json(detail(wo.id));
});
app.post('/api/workorders/:id/priority', (req, res) => {
  const wo = getWO(req.params.id); if (!wo) return res.status(404).json({ error: 'not found' });
  const { override, reason } = req.body;
  if (override && !['critical', 'high', 'low'].includes(override)) return res.status(400).json({ error: 'override must be critical|high|low|null' });
  const before = ranking.compute(db()).ranked.find(r => r.id === wo.id)?.rank ?? null;
  touch(wo.id, { priority_override: override || null, override_reason: override ? (reason || '') : null });
  const after = ranking.compute(db()).ranked.find(r => r.id === wo.id)?.rank ?? null;
  event(wo.id, 'priority_override', override ? `Admin set priority override ${override.toUpperCase()} (rank ${before ?? '—'} → ${after ?? '—'})` : `Admin cleared priority override (rank ${before ?? '—'} → ${after ?? '—'})`, { override, reason, before, after }, 'Admin');
  res.json(detail(wo.id));
});

// ---------- phones, vendor search, calls ----------
app.post('/api/workorders/:id/phones', (req, res) => {
  const wo = getWO(req.params.id); if (!wo) return res.status(404).json({ error: 'not found' });
  const { number, label, vendor_name, kind = 'manual', source_url } = req.body;
  const n = tel.normalize(number);
  if (!/^\+\d{8,15}$/.test(n)) return res.status(400).json({ error: 'Enter a phone number with a country code, like +1 617 555 0100.' });
  if (db().prepare('SELECT 1 FROM phones WHERE wo_id=? AND number=?').get(wo.id, n)) return res.status(400).json({ error: 'Number already on this work order' });
  const id = db().prepare('INSERT INTO phones (wo_id,label,number,kind,vendor_name,source_url,approved,created_at) VALUES (?,?,?,?,?,?,0,?)')
    .run(wo.id, label || vendor_name || n, n, kind, vendor_name || null, source_url || null, now()).lastInsertRowid;
  event(wo.id, 'phone_added', `Added number ${n}${label ? ` (${label})` : ''} — not approved for calling yet`, { phone_id: id, number: n, kind }, 'Admin');
  res.json(detail(wo.id));
});
app.post('/api/workorders/:id/phones/:pid/approve', (req, res) => {
  const p = db().prepare('SELECT * FROM phones WHERE id=? AND wo_id=?').get(req.params.pid, req.params.id);
  if (!p) return res.status(404).json({ error: 'phone not on this work order' });
  const approved = req.body.approved ? 1 : 0;
  db().prepare('UPDATE phones SET approved=?, approved_at=? WHERE id=?').run(approved, approved ? now() : null, p.id);
  event(p.wo_id, approved ? 'phone_approved' : 'phone_unapproved', `${approved ? 'Approved' : 'Revoked approval for'} calling ${p.number} for ${p.wo_id} only`, { phone_id: p.id, number: p.number }, 'Admin');
  res.json(detail(p.wo_id));
});
app.post('/api/workorders/:id/vendor-search', ah(async (req, res) => {
  const wo = getWO(req.params.id); if (!wo) return res.status(404).json({ error: 'not found' });
  const r = await ai.vendorSearch(wo, ds.buildingInfo(wo.building_id));
  let added = 0;
  for (const v of r.data.vendors) {
    const n = tel.normalize(v.phone);
    if (!/^\+\d{8,15}$/.test(n) || db().prepare('SELECT 1 FROM phones WHERE wo_id=? AND number=?').get(wo.id, n)) continue;
    db().prepare('INSERT INTO phones (wo_id,label,number,kind,vendor_name,source_url,approved,created_at) VALUES (?,?,?,?,?,?,0,?)')
      .run(wo.id, `${v.name}${v.address ? ' — ' + v.address : ''}`, n, 'grok_vendor', v.name, v.source_url, now());
    added++;
  }
  event(wo.id, 'vendor_search', r.source === 'grok_live_search' ? `Grok live web search found ${r.data.vendors.length} vendors (${added} added, none approved)` : `Vendor search failed: ${r.error}`,
    { vendors: r.data.vendors, source: r.source, error: r.error }, 'Grok');
  res.json({ ...r, added, detail: detail(wo.id) });
}));

app.get('/api/seed-vendors', (req, res) => res.json(ds.SEED_VENDORS));
// Adds the checked-in, UNVERIFIED Boston vendor suggestions for this job's trade. Never approves or calls them.
app.post('/api/workorders/:id/seed-vendors', (req, res) => {
  const wo = getWO(req.params.id); if (!wo) return res.status(404).json({ error: 'not found' });
  const trade = { Roofing: 'Roofing', HVAC: 'HVAC', Electrical: 'Electrical', Plumbing: 'Plumbing' }[wo.category];
  const list = ds.SEED_VENDORS.vendors.filter(v => v.trade === trade);
  let added = 0;
  for (const v of list) {
    const n = tel.normalize(v.phone);
    if (db().prepare('SELECT 1 FROM phones WHERE wo_id=? AND number=?').get(wo.id, n)) continue;
    db().prepare('INSERT INTO phones (wo_id,label,number,kind,vendor_name,source_url,approved,created_at) VALUES (?,?,?,?,?,?,0,?)').run(wo.id, `${v.name} — ${v.note}`, n, 'seed_unverified', v.name, v.source_url, now());
    added++;
  }
  event(wo.id, 'seed_vendors', `Added ${added} suggested ${trade || 'n/a'} vendors (UNVERIFIED, NOT CALLED, none approved)`, { trade, added }, 'Admin');
  res.json({ added, trade, label: ds.SEED_VENDORS.label, detail: detail(wo.id) });
});

async function previewCall(wo, p) {
  const s = await ai.callScript(wo, ds.buildingInfo(wo.building_id), p);
  const token = crypto.randomUUID();
  const id = db().prepare('INSERT INTO calls (wo_id,phone_id,number,mode,script,status,provider,simulated,created_at,error) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .run(wo.id, p.id, p.number, s.data.mode, JSON.stringify({ ...s.data, source: s.source }), 'previewed', tel.providerName(), tel.providerName() === 'simulated' ? 1 : 0, now(), token).lastInsertRowid;
  return { preview_id: id, phone_id: p.id, token, number: p.number, label: p.label, approved: !!p.approved, mode: s.data.mode, script: s.data, script_source: s.source, telephony: tel.status() };
}
app.post('/api/workorders/:id/calls/preview', ah(async (req, res) => {
  const wo = getWO(req.params.id); if (!wo) return res.status(404).json({ error: 'not found' });
  const p = db().prepare('SELECT * FROM phones WHERE id=? AND wo_id=?').get(req.body.phone_id, wo.id);
  if (!p) return res.status(404).json({ error: 'phone not on this work order' });
  res.json(await previewCall(wo, p));
}));

// ---------- "Call for the actual quote" (demo number) ----------
// The number to call comes from the admin (saved in settings) or DEMO_CALL_NUMBER in .env. Pressing the button is the
// admin's approval for THIS job only; the dial itself still goes through the normal preview + approved-number guard.
function callNumber() { return db().prepare("SELECT v FROM meta WHERE k='demo_call_number'").get()?.v || process.env.DEMO_CALL_NUMBER || ''; }
app.post('/api/settings', (req, res) => {
  const raw = String(req.body.demo_call_number ?? '').trim();
  const n = raw ? tel.normalize(raw) : '';
  if (raw && !/^\+\d{8,15}$/.test(n)) return res.status(400).json({ error: 'Enter a phone number with a country code, like +1 617 555 0100.' });
  db().prepare("INSERT OR REPLACE INTO meta (k,v) VALUES ('demo_call_number', ?)").run(n);
  res.json({ demo_call_number: n });
});
app.post('/api/workorders/:id/call-for-quote', ah(async (req, res) => {
  const wo = getWO(req.params.id); if (!wo) return res.status(404).json({ error: 'not found' });
  const n = tel.normalize(req.body.number || callNumber());
  if (!/^\+\d{8,15}$/.test(n)) return res.status(400).json({ error: 'Set the phone number to call first, with a country code, like +1 617 555 0100.' });
  let p = db().prepare('SELECT * FROM phones WHERE wo_id=? AND number=?').get(wo.id, n);
  if (!p) {
    const pid = db().prepare('INSERT INTO phones (wo_id,label,number,kind,vendor_name,source_url,approved,created_at) VALUES (?,?,?,?,?,?,0,?)').run(wo.id, 'Quote line', n, 'demo_number', null, null, now()).lastInsertRowid;
    p = db().prepare('SELECT * FROM phones WHERE id=?').get(pid);
  }
  if (!p.approved) {
    db().prepare('UPDATE phones SET approved=1, approved_at=? WHERE id=?').run(now(), p.id); p.approved = 1;
    event(wo.id, 'phone_approved', `Admin approved calling ${n} for ${wo.id} (Call for actual quote)`, { phone_id: p.id, number: n }, 'Admin');
  }
  res.json(await previewCall(wo, p));
}));

// In-house: notify the district team that does this kind of work. Demo: the message is logged, not sent.
const TEAMS = { Electrical: 'District electricians', Plumbing: 'District plumbers', HVAC: 'District HVAC technicians', Carpentry: 'District carpenters',
  Roofing: 'District roofing crew', Grounds: 'Grounds crew', 'Life safety': 'District electricians (life safety)', Elevator: 'Elevator coordinator', Other: 'Facilities team' };
const URG_WHEN = { Emergency: 'today', High: 'within 1–2 school days', Normal: 'within 1–2 weeks', Low: 'when convenient' };
app.post('/api/workorders/:id/notify', (req, res) => {
  const wo = getWO(req.params.id); if (!wo) return res.status(404).json({ error: 'not found' });
  if (wo.route !== 'in_house') return res.status(400).json({ error: 'Only in-house jobs notify district employees. Outsourced jobs get quotes.' });
  if (wo.status === 'Closed') return res.status(400).json({ error: 'This job is already done.' });
  const team = TEAMS[wo.category] || TEAMS.Other;
  const message = `${wo.urgency} job ${wo.id}: ${wo.title} (${ds.buildingInfo(wo.building_id)?.name || wo.building_id}, Room ${wo.room}). Please handle ${URG_WHEN[wo.urgency] || 'soon'}.`;
  touch(wo.id, { notified_at: now(), notified_team: team });
  event(wo.id, 'notified', `Notified ${team}${demoOn() ? ' (demo: not actually sent)' : ''}`, { team, message }, 'Admin');
  res.json({ team, message, demo: demoOn(), detail: detail(wo.id) });
});

// Admin types in a quote heard on a real call (or by email).
app.post('/api/workorders/:id/quotes', (req, res) => {
  const wo = getWO(req.params.id); if (!wo) return res.status(404).json({ error: 'not found' });
  const price = Number(String(req.body.price ?? '').replace(/[$,\s]/g, ''));
  if (!(price > 0)) return res.status(400).json({ error: 'Enter the quoted price, like 4500.' });
  const lines = v => (Array.isArray(v) ? v : String(v || '').split('\n')).map(x => String(x).trim()).filter(Boolean);
  const vendor = String(req.body.vendor_name || '').trim() || 'Vendor';
  const id = db().prepare('INSERT INTO quotes (wo_id,call_id,vendor_name,number,quote_type,price,inclusions,exclusions,availability,source,simulated,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
    .run(wo.id, null, vendor, tel.normalize(req.body.number || '') || null, ai.callMode(wo), price, JSON.stringify(lines(req.body.inclusions)), JSON.stringify(lines(req.body.exclusions)), String(req.body.availability || ''), 'manual', 0, now()).lastInsertRowid;
  event(wo.id, 'quote_added', `Admin entered a quote: $${price.toLocaleString()} from ${vendor}`, { quote_id: id }, 'Admin');
  res.json(detail(wo.id));
});

app.post('/api/workorders/:id/calls', ah(async (req, res) => {
  const wo = getWO(req.params.id); if (!wo) return res.status(404).json({ error: 'not found' });
  const { phone_id, preview_id, token, number } = req.body;
  const p = phone_id ? db().prepare('SELECT * FROM phones WHERE id=? AND wo_id=?').get(phone_id, wo.id) : null;
  const target = p ? p.number : tel.normalize(number);
  // Server-side guard: only numbers explicitly approved for THIS work order may be dialed.
  if (!p || !p.approved) {
    const reason = !p ? `Number ${target || '(none)'} is not on ${wo.id}'s approved list` : `Number ${p.number} has not been approved for ${wo.id}`;
    db().prepare('INSERT INTO calls (wo_id,phone_id,number,mode,status,provider,simulated,error,created_at) VALUES (?,?,?,?,?,?,?,?,?)')
      .run(wo.id, p?.id ?? null, target, ai.callMode(wo), 'blocked', 'none', 0, reason, now());
    event(wo.id, 'call_blocked', `Call BLOCKED: ${reason}`, { number: target }, 'system');
    return res.status(403).json({ error: 'Call blocked: ' + reason, blocked: true });
  }
  const pv = db().prepare("SELECT * FROM calls WHERE id=? AND wo_id=? AND phone_id=? AND status='previewed' AND error=?").get(preview_id ?? null, wo.id, p.id, token ?? null);
  if (!pv) return res.status(400).json({ error: 'Preview the number and script before dialing (missing or used preview).' });
  const script = J(pv.script, {});
  let r;
  try { r = await tel.placeCall({ number: p.number, script, simulate: () => ai.simulateVendor(wo, script, p) }); }
  catch (e) {
    db().prepare("UPDATE calls SET status='failed', error=? WHERE id=?").run(String(e.message || e), pv.id);
    event(wo.id, 'call_failed', `Call to ${p.number} failed: ${e.message || e}`, { call_id: pv.id }, 'system');
    return res.status(502).json({ error: `The call could not be placed: ${e.message || e}` });
  }
  const result = r.result;
  const transcript = result?.transcript || (r.raw ? [{ speaker: 'Call result', text: String(r.raw).slice(0, 4000) }] : null);
  db().prepare('UPDATE calls SET status=?, provider=?, simulated=?, transcript=?, error=NULL WHERE id=?')
    .run(result ? 'completed' : 'placed', r.provider, r.simulated ? 1 : 0, JSON.stringify(transcript), pv.id);
  let quoteId = null;
  if (result) {
    const vendor = result.vendor_name || p.vendor_name || p.label;
    if (r.persona && p.kind !== 'grok_vendor') db().prepare('UPDATE phones SET vendor_name=?, label=? WHERE id=?').run(vendor, p.label === p.number ? vendor : p.label, p.id);
    quoteId = db().prepare('INSERT INTO quotes (wo_id,call_id,vendor_name,number,quote_type,price,inclusions,exclusions,availability,source,simulated,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(wo.id, pv.id, vendor, p.number, result.quote_type || script.mode, Number(result.price), JSON.stringify(result.inclusions || []), JSON.stringify(result.exclusions || []),
        result.availability || '', r.simulated ? (r.persona ? 'simulated_call_persona' : 'simulated_call_grok_roleplay') : 'call', r.simulated ? 1 : 0, now()).lastInsertRowid;
  }
  event(wo.id, 'call_completed', `${r.simulated ? 'SIMULATED call' : 'Call'} to ${p.number} (${script.mode === 'diagnostic' ? 'diagnostic pricing' : 'repair quote'})${result ? `: $${Number(result.price).toLocaleString()}` : ''}`,
    { call_id: pv.id, quote_id: quoteId, provider: r.provider }, 'system');
  res.json({ call_id: pv.id, quote_id: quoteId, simulated: r.simulated, provider: r.provider, result, detail: detail(wo.id) });
}));

app.post('/api/workorders/:id/quotes/:qid/select', (req, res) => {
  const wo = getWO(req.params.id); const q = db().prepare('SELECT * FROM quotes WHERE id=? AND wo_id=?').get(req.params.qid, req.params.id);
  if (!wo || !q) return res.status(404).json({ error: 'not found' });
  if (isTestCallQuote(q)) return res.status(400).json({ error: 'Simulated test-call quotes are not comparables and cannot be selected for ranking.' });
  const before = ranking.compute(db()).ranked.map(r => ({ id: r.id, rank: r.rank }));
  touch(wo.id, { selected_quote_id: q.id });
  const after = ranking.compute(db()).ranked.map(r => ({ id: r.id, rank: r.rank }));
  const b = before.find(r => r.id === wo.id)?.rank ?? null, a = after.find(r => r.id === wo.id)?.rank ?? null;
  event(wo.id, 'quote_selected', `Selected quote $${q.price.toLocaleString()} from ${q.vendor_name} — overall rank ${b ?? 'unranked'} → ${a ?? 'unranked'} (Grok's original estimate kept)`, { quote_id: q.id, before, after }, 'Admin');
  res.json(detail(wo.id));
});

app.post('/api/workorders/:id/close', (req, res) => {
  const wo = getWO(req.params.id); if (!wo) return res.status(404).json({ error: 'not found' });
  if (wo.status === 'Closed') return res.status(400).json({ error: 'already closed' });
  touch(wo.id, { status: 'Closed' });
  event(wo.id, 'closed', 'Work order closed', {}, req.body.actor || 'Admin');
  res.json(detail(wo.id));
});

const resetAllowed = () => !(process.env.NODE_ENV === 'production' || process.env.ALLOW_RESET === '0');
app.post('/api/admin/reset', (req, res) => {
  // Reset is a developer tool (npm run reset). It is not available in production. In demo mode it reloads the sample jobs.
  if (!resetAllowed()) return res.status(403).json({ error: 'Reset is disabled on this server. Stop the server and run `npm run reset` to start fresh.' });
  dbm.reset(); if (demoOn()) sample.seed(); priceOutsourced(true); res.json({ ok: true, sample: demoOn() });
});

app.get(/^(?!\/api).*/, (req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'index.html')));

if (require.main === module) {
  dbm.get();
  if (demoOn() && sample.seed()) console.log('Demo mode: loaded sample jobs');
  priceOutsourced();
  const port = Number(process.env.PORT || 3000);
  const infoPath = path.join(dbm.VAR_DIR, 'server.json');
  const server = app.listen(port, '0.0.0.0', () => {
    fs.writeFileSync(infoPath, JSON.stringify({ pid: process.pid, port, db: dbm.DB_PATH }));
    console.log(`Workorder AI on http://localhost:${port} (grok ${grok.available() ? 'configured' : 'NOT configured'}, telephony ${tel.providerName()})`);
  });
  const shutdown = () => {
    try { if (fs.existsSync(infoPath)) fs.rmSync(infoPath); } catch {}
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}
module.exports = app;
module.exports.isTestCallQuote = isTestCallQuote;
module.exports.quoteComparison = quoteComparison;
