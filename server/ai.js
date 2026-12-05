// Grok-powered steps. Each returns {data, source:'grok'|'fallback', error?}. Fallbacks are labeled in the UI.
const grok = require('./grok');
const ds = require('./dataset');

const CATEGORIES = ['HVAC', 'Plumbing', 'Electrical', 'Carpentry', 'Roofing', 'Grounds', 'Life safety', 'Elevator', 'Other'];
const URGENCIES = ['Emergency', 'High', 'Normal', 'Low'];
const MIN_COMPARABLES = Number(process.env.MIN_COMPARABLES || 5);

async function wrap(fn, fallback) {
  try { return { data: await fn(), source: 'grok' }; }
  catch (e) { return { data: fallback(e), source: 'fallback', error: String(e.message || e) }; }
}

function heuristicCategory(text) {
  const t = text.toLowerCase();
  if (/light|outlet|breaker|bulb|ballast|fixture/.test(t)) return 'Electrical';
  if (/roof|ceiling|leak|drip|skylight/.test(t)) return 'Roofing';
  if (/heat|radiator|thermostat|boiler|vent/.test(t)) return 'HVAC';
  if (/sink|toilet|pipe|water pressure/.test(t)) return 'Plumbing';
  if (/door|window|tile/.test(t)) return 'Carpentry';
  return 'Other';
}

async function analyzeReport({ building, room, note, photo }) {
  const system = `You are a school facilities triage assistant for ${building.name} (${building.id}, ${building.address}), Boston Public Schools.
Staff report a problem in a room with a note and optionally a photo. Write a clear, factual work-order description (what, where, observed symptoms; do not invent facts not in the note/photo).
Fields:
- title: short (max 8 words), include the room, e.g. "Ceiling leak in Room 204".
- description: 1-3 sentences.
- category: one of ${JSON.stringify(CATEGORIES)} (use the trade that would most likely fix it; water through a ceiling below a roof is Roofing unless a pipe is clearly the source).
- urgency: one of ${JSON.stringify(URGENCIES)}. Active water intrusion = High; immediate life-safety = Emergency; a single fixture out = Normal.
- hazards: {"health_safety": bool, "asset_protection": bool} (health_safety: water/mold, heat, air quality, fire, trip, electrical shock; asset_protection: damage will spread if not fixed, e.g. water intrusion).
- affected_area: "room" | "floor" | "building".
- scope_clarity: "clear" if the cause and fix are evident (e.g. lamp out), else "unclear".
- likely_cause: short text, or "unknown".
- dataset_patterns: up to 3 strings copied EXACTLY from this list of historical ticket patterns that are genuinely comparable work (same kind of fix). Use [] if none are truly comparable. List: ${JSON.stringify(ds.PATTERNS)}
- photo_observations: what the photo shows, or "" if no photo.`;
  const user = `Room: ${room}\nStaff note: ${note || '(none)'}\nPhoto attached: ${photo ? 'yes' : 'no'}`;
  return wrap(async () => {
    const d = await grok.json('analyze_report', system, user, photo || undefined);
    if (!CATEGORIES.includes(d.category)) d.category = heuristicCategory(d.category + ' ' + note);
    if (!URGENCIES.includes(d.urgency)) d.urgency = 'Normal';
    d.dataset_patterns = (d.dataset_patterns || []).filter(p => ds.PATTERNS.includes(p)).slice(0, 3);
    d.hazards = d.hazards || {};
    return d;
  }, () => ({ title: `Issue in Room ${room}`, description: note, category: heuristicCategory(note || ''), urgency: 'Normal', hazards: {},
    affected_area: 'room', scope_clarity: 'unclear', likely_cause: 'unknown', dataset_patterns: [], photo_observations: '' }));
}

async function findDuplicate({ report, candidates }) {
  if (!candidates.length) return { data: { match_id: null, confidence: 1, reason: 'No open work orders in this room.' }, source: 'rule' };
  const system = `You de-duplicate school maintenance reports. Decide whether a NEW report describes the SAME underlying problem as one of the OPEN work orders in the same room (same physical issue, e.g. the same leak reported again). A different problem in the same room (e.g. a broken light vs a leak) is NOT a duplicate.
Return {"match_id": "<work order id or null>", "confidence": 0-1, "reason": "one sentence"}.`;
  const user = `NEW report (Room ${report.room}): category=${report.category}; ${report.description}\nOPEN work orders:\n${candidates.map(c => `- ${c.id}: [${c.category}] ${c.title} — ${c.description}`).join('\n')}`;
  return wrap(async () => {
    const d = await grok.json('dedupe', system, user);
    if (!candidates.some(c => c.id === d.match_id)) d.match_id = null;
    return d;
  }, () => {
    const c = candidates.find(c => c.category === report.category);
    return { match_id: c ? c.id : null, confidence: 0.5, reason: c ? 'Fallback rule: same room and same category.' : 'Fallback rule: no open order with the same category.' };
  });
}

async function route(wo, reports) {
  const system = `You are the dispatcher for Boston Public Schools facilities. Suggest who should handle a work order:
- "in_house": routine work the district's own trades (electricians, plumbers, HVAC techs, carpenters, grounds, roofers for minor patching/drain clearing) can do with standard tools when the cause and fix are clear, e.g. relamping or replacing a ballast/fixture, outlet, valve, door hardware. The dataset shows ~19,000 such tickets closed by in-house staff.
- "outsourced": the scope is CONFIRMED and the work needs a specialty contractor, licensed specialty, warranty work, or heavy/access equipment (boom lift, scaffold, crane), e.g. roof membrane/flashing section repair, elevator repair, or work beyond in-house capacity.
- "needs_review": the cause or scope is unclear, information conflicts, or an inspection is needed before anyone can decide.
Scope status from the admin is authoritative: if scope_status is "unclear", prefer needs_review unless the routine in-house fix is obvious.
Return {"route": "...", "confidence": 0-1, "handler": "e.g. In-house electrician / Commercial roofing contractor / Facilities inspector", "reason": "2-3 sentences explaining why, citing facts from the work order", "required_items": ["items any team or vendor MUST include to complete this job, e.g. 'Access equipment (boom lift or scaffold)'; [] if none"]}.`;
  const user = `Work order ${wo.id} at ${wo.building_id}, Room ${wo.room}
Title: ${wo.title}
Category: ${wo.category}; urgency: ${wo.urgency}; affected area: ${wo.affected_area}
Description: ${wo.description}
Scope status: ${wo.scope_status}${wo.scope_notes ? `\nAdmin scope notes: ${wo.scope_notes}` : ''}
Reports (${reports.length}): ${reports.map(r => r.final_description).join(' | ')}`;
  return wrap(async () => {
    const d = await grok.json('route', system, user);
    if (!['in_house', 'outsourced', 'needs_review'].includes(d.route)) d.route = 'needs_review';
    if ((d.confidence ?? 0) < 0.55 && d.route !== 'needs_review') {
      d.reason = `Low confidence (${d.confidence}) for ${d.route}: ${d.reason}`; d.route = 'needs_review';
    }
    d.required_items = Array.isArray(d.required_items) ? d.required_items : [];
    return d;
  }, () => ({ route: 'needs_review', confidence: 0, handler: 'Facilities admin', reason: 'Grok was unavailable, so this job needs a human decision.', required_items: [] }));
}

async function estimate(wo) {
  const patterns = JSON.parse(wo.dataset_patterns || '[]');
  const comp = ds.comparables(patterns, wo.building_id);
  const base = { comparable_patterns: comp.patterns, comparable_stats: comp.stats, sources: comp.records, labor_rate_usd: ds.LABOR_RATE,
    dataset_file: 'data/schools/SIMULATED_work_orders.csv (SIMULATED dataset)' };
  if (!comp.stats || comp.stats.n < MIN_COMPARABLES) {
    return { data: { ...base, status: 'insufficient_data', low: null, high: null,
      rationale: comp.stats ? `Only ${comp.stats.n} comparable records with cost data (need ${MIN_COMPARABLES}).` : 'No comparable records in the dataset match this job, so no cost range can be supported.',
      assumptions: [] }, source: 'rule' };
  }
  const system = `You estimate repair cost ranges for school work orders strictly from comparable historical records (a SIMULATED dataset of in-house tickets). Each record's total = material cost + labor hours x $${ds.LABOR_RATE}/h (assumed loaded labor rate; the dataset has hours, not rates).
Rules: anchor the range on the comparables' distribution (roughly P25-P90). You may widen or shift it by at most 50% and ONLY with an explicit stated assumption. If the comparables do not actually support this job, return status "insufficient_data" with null low/high.
Return {"status": "estimated"|"insufficient_data", "low": number|null, "high": number|null, "rationale": "1-2 sentences", "assumptions": ["..."], "cited_ids": ["WO-S-..." ids of the most relevant comparable records, 3-8]}.`;
  const user = `Job: ${wo.title} — ${wo.description}\nCategory: ${wo.category}; scope: ${wo.scope_status}${wo.scope_notes ? ` (${wo.scope_notes})` : ''}
Comparable patterns: ${JSON.stringify(comp.patterns)}
Distribution of ${comp.stats.n} comparable totals (USD): ${JSON.stringify(comp.stats)}
Sample records: ${JSON.stringify(comp.records.map(r => ({ id: r.id, b: r.building_id, d: r.description, h: r.labor_hours, m: r.material_usd, total: r.total_usd })))}`;
  return wrap(async () => {
    const d = await grok.json('estimate', system, user);
    const ids = new Set(comp.records.map(r => r.id));
    d.cited_ids = (d.cited_ids || []).filter(i => ids.has(i));
    if (d.status !== 'insufficient_data') {
      d.low = Math.round(Number(d.low)); d.high = Math.round(Number(d.high));
      if (!(d.low > 0 && d.high >= d.low)) { d.status = 'insufficient_data'; d.rationale = 'Grok returned an invalid range; treated as insufficient data.'; d.low = d.high = null; }
      else d.status = 'estimated';
    }
    return { ...base, ...d, assumptions: d.assumptions || [] };
  }, (e) => ({ ...base, status: 'insufficient_data', low: null, high: null, rationale: 'Grok unavailable: ' + e.message, assumptions: [] }));
}

function callMode(wo) { return wo.scope_status === 'confirmed' ? 'repair_quote' : 'diagnostic'; }

async function callScript(wo, building, phone) {
  const mode = callMode(wo);
  const system = `Write the script an AI assistant will follow when phoning a contractor for ${building.name} facilities (Boston Public Schools).
Mode "${mode}": ${mode === 'diagnostic' ? 'the cause is NOT yet known, so ask for DIAGNOSTIC / inspection pricing (trip charge, hourly diagnostic rate), not a repair price.' : 'the scope is CONFIRMED, so ask for a REPAIR QUOTE for the described scope.'}
Always ask for: price, what is included, what is excluded, and earliest availability. The assistant must disclose it is an automated assistant calling on behalf of the school facilities team, and must not commit to any work.
Return {"opening": "...", "questions": ["..."], "closing": "..."}.`;
  const user = `Vendor: ${phone.vendor_name || phone.label || 'unknown'}\nJob: ${wo.title} — ${wo.description}\nScope notes: ${wo.scope_notes || 'none'}\nRequired items: ${wo.required_items}`;
  const r = await wrap(() => grok.json('call_script', system, user), () => ({
    opening: `Hello, this is an automated assistant calling for the ${building.name} facilities team.`,
    questions: mode === 'diagnostic' ? ['What do you charge to inspect and diagnose this problem?', 'What does that include and exclude?', 'When could you come out?']
      : ['What would you charge to complete this repair?', 'What is included?', 'What is excluded?', 'When are you available?'],
    closing: 'Thank you, we will follow up. We are not committing to any work today.' }));
  r.data.mode = mode;
  return r;
}

async function simulateVendor(wo, script, phone) {
  const system = `SIMULATION for a demo: role-play a plausible Boston-area contractor answering an automated quote call, then extract the quote. Keep prices realistic for the job.
Return {"transcript": [{"speaker":"Assistant"|"Vendor","text":"..."}], "price": number, "quote_type": "${script.mode}", "inclusions": ["..."], "exclusions": ["..."], "availability": "..."}.`;
  const user = `Vendor name: ${phone.vendor_name || phone.label}\nScript: ${JSON.stringify(script)}\nJob: ${wo.title} — ${wo.description}`;
  return wrap(() => grok.json('simulate_vendor', system, user), () => ({
    transcript: [{ speaker: 'Assistant', text: script.opening }, { speaker: 'Vendor', text: 'We can come by for $250 to take a look, Tuesday or Wednesday.' }],
    price: 250, quote_type: script.mode, inclusions: ['Site visit and assessment'], exclusions: ['Repairs'], availability: 'Next Tuesday or Wednesday' }));
}

async function vendorSearch(wo, building) {
  const prompt = `Find 3-5 real, currently operating local contractors near ${building.address} (Boston, MA) who could do this job for a public school: "${wo.title}: ${wo.description}" (trade: ${wo.category}).
For each, give the business phone number exactly as published and the URL of the page where you found it.
Return ONLY a JSON array: [{"name": "...", "phone": "...", "address": "...", "service": "...", "source_url": "https://..."}]`;
  try {
    const { text, sources } = await grok.webSearch('vendor_search', prompt);
    let list = grok.extractJSON(text); if (!Array.isArray(list)) list = list.vendors || [];
    list = list.filter(v => v && v.name && v.phone && /^https?:\/\//.test(v.source_url || ''))
      .map(v => ({ ...v, source_seen_in_search: sources.includes(v.source_url) }));
    return { data: { vendors: list, search_sources: sources.slice(0, 20) }, source: 'grok_live_search' };
  } catch (e) {
    return { data: { vendors: [], search_sources: [] }, source: 'fallback', error: String(e.message || e) };
  }
}

module.exports = { analyzeReport, findDuplicate, route, estimate, callScript, simulateVendor, vendorSearch, callMode, CATEGORIES, URGENCIES };
