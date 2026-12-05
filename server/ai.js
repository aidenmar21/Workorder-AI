// Grok-powered steps. Each returns {data, source:'grok'|'fallback', error?}. Fallbacks are labeled in the UI.
const grok = require('./grok');
const ds = require('./dataset');

const CATEGORIES = ['HVAC', 'Plumbing', 'Electrical', 'Carpentry', 'Roofing', 'Grounds', 'Life safety', 'Elevator', 'Other'];
const URGENCIES = ['Emergency', 'High', 'Normal', 'Low'];
const MIN_COMPARABLES = Number(process.env.MIN_COMPARABLES || 5);
// Server-side sanity bounds for Grok ranges. These are hard limits, not a ±50% cap.
// Outsourced / public-benchmark estimates are NOT capped to the dataset band.
const MAX_ESTIMATE_USD = Number(process.env.MAX_ESTIMATE_USD || 1_000_000);
const MAX_RANGE_RATIO = Number(process.env.MAX_RANGE_RATIO || 20);

function sanityCheckRange(low, high) {
  if (!(Number.isFinite(low) && Number.isFinite(high) && low > 0 && high >= low))
    return 'Grok returned an invalid range; treated as insufficient data.';
  if (high > MAX_ESTIMATE_USD)
    return `Grok returned an absurd high of $${Math.round(high).toLocaleString()} (over $${MAX_ESTIMATE_USD.toLocaleString()}); treated as insufficient data.`;
  if (high / low > MAX_RANGE_RATIO)
    return `Grok returned a range wider than ${MAX_RANGE_RATIO}× ($${Math.round(low).toLocaleString()}–$${Math.round(high).toLocaleString()}); treated as insufficient data.`;
  return null;
}


async function wrap(fn, fallback) {
  try { return { data: await fn(), source: 'grok' }; }
  catch (e) { return { data: fallback(e), source: 'fallback', error: String(e.message || e) }; }
}

// Fallback classifier (used only when Grok is unavailable). Specific terms first; a generic
// "leak"/"drip" is NOT assumed to be roofing (only roof/skylight/ceiling-water terms are).
const CLASS_RULES = [
  ['Elevator', /elevator|wheelchair lift|\blift\b/],
  ['Life safety', /fire alarm|sprinkler|exit sign|fire door|smoke|extinguisher/],
  ['Roofing', /roof|skylight|(?:water|drip|leak|stain).*ceiling|ceiling.*(?:leak|drip|water)/],
  ['Grounds', /fence|play yard|trip hazard|snow|ice\b|parking|sidewalk|pavement|grass|tree/],
  ['Electrical', /light|outlet|breaker|bulb|ballast|fixture|power|electric|wiring/],
  ['HVAC', /heat|radiator|thermostat|boiler|ventilat|unit vent|too hot|too cold|\bcold\b|\bac\b|air condition/],
  ['Plumbing', /sink|toilet|pipe|water pressure|bottle filler|drain|faucet|plumb|leak|drip/],
  ['Carpentry', /door|window|tile|cabinet|desk|lock|hardware/],
];
function heuristicCategory(text) {
  // Drop trailing location phrases so "toilet clogged in the boiler room" is not read as HVAC.
  const t = String(text || '').toLowerCase().replace(/\b(?:in|near) (?:the )?(?:boiler room|north wing|auditorium|cafeteria|gym|library|main corridor|third-floor classrooms)\b/g, ' ');
  for (const [cat, re] of CLASS_RULES) if (re.test(t)) return cat;
  return 'Other';
}

async function analyzeReport({ building, room, note, photo }) {
  const system = `You are a school facilities triage assistant for ${building.name} (${building.id}, ${building.address}), Boston Public Schools.
Staff report a problem in a room with a note and optionally a photo. Write a clear, factual work-order description (what, where, observed symptoms; do not invent facts not in the note/photo).
Fields:
- title: short (max 8 words), include the room, e.g. "Ceiling leak in Room 204".
- description: max 4 short lines, each on its own line with these exact prefixes (omit a line only if truly nothing is known; write "not stated" otherwise):
  "Observed: ..." what the reporter/photo literally state
  "Location: ..." room / floor / fixture
  "Onset/frequency: ..." when it started, recurring or first time
  "Hazard: ..." people/property risk
  "Suspected cause (UNVERIFIED): ..." or "unknown" (never state a cause as fact unless the note says so)
  "Access: ..." ladder / lift / ceiling / occupied-room needs
  (Use at most 4 lines: merge Onset/frequency and Access into the others if needed, but keep Observed, Location, Hazard and Suspected cause.)
- category: one of ${JSON.stringify(CATEGORIES)} (use the trade that would most likely fix it; water through a ceiling below a roof is Roofing unless a pipe is clearly the source).
- urgency: one of ${JSON.stringify(URGENCIES)}. Active water intrusion = High; immediate life-safety = Emergency; a single fixture out = Normal.
- hazards: {"health_safety": bool, "asset_protection": bool} (health_safety: water/mold, heat, air quality, fire, trip, electrical shock; asset_protection: damage will spread if not fixed, e.g. water intrusion).
- affected_area: "room" | "floor" | "building".
- scope_clarity: "clear" only if the cause and fix are evident from the note (e.g. one lamp/fixture out); "unclear" when a cause must still be found (leaks, odors, noises, intermittent faults).
- questions_for_reporter: up to 2 short questions, only when scope_clarity is "unclear" (else []).
- likely_cause: short text, or "unknown".
- dataset_patterns: up to 3 strings copied EXACTLY from this list of historical ticket patterns that are genuinely comparable work (same kind of fix). Use [] if none are truly comparable. List: ${JSON.stringify(ds.PATTERNS)}
- photo_observations: what the photo shows, or "" if no photo.`;
  const user = `Room: ${room}\nStaff note: ${note || '(none)'}\nPhoto attached: ${photo ? 'yes' : 'no'}`;
  return wrap(async () => {
    const d = await grok.json('analyze_report', system, user, photo || undefined);
    if (!CATEGORIES.includes(d.category)) d.category = heuristicCategory(d.category + ' ' + note);
    if (typeof d.description !== 'string') d.description = Array.isArray(d.description) ? d.description.join('\n') : String(d.description ?? '');
    d.questions_for_reporter = Array.isArray(d.questions_for_reporter) ? d.questions_for_reporter.slice(0, 2) : [];
    if (!URGENCIES.includes(d.urgency)) d.urgency = 'Normal';
    d.dataset_patterns = (d.dataset_patterns || []).filter(p => ds.PATTERNS.includes(p)).slice(0, 3);
    d.hazards = d.hazards || {};
    return d;
  }, () => ({ title: `Issue in Room ${room}`, description: `Observed: ${note || '(photo only)'}\nLocation: Room ${room}\nHazard: not stated\nSuspected cause (UNVERIFIED): unknown`, questions_for_reporter: [], category: heuristicCategory(note || ''), urgency: 'Normal', hazards: {},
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

// Trades that almost always need an outside contractor; used only when Grok is unavailable.
const LICENSED = ['Roofing', 'Elevator', 'Life safety'];
function fallbackRoute(wo) {
  const out = LICENSED.includes(wo.category);
  return { route: out ? 'outsourced' : 'in_house', confidence: 0, handler: out ? 'Outside contractor' : 'District trades',
    reason: 'Grok was unavailable, so this is a rule-of-thumb guess from the job type. Please check it.', needs_inspection: true,
    urgency: URGENCIES.includes(wo.urgency) ? wo.urgency : 'Normal', urgency_reason: 'Kept the urgency from the staff report because Grok was unavailable.', required_items: [] };
}

// Grok's triage: urgency judged by IMPACT, who handles it (always in-house or outsourced), and whether to inspect first.
async function route(wo, reports, building) {
  const students = building && building.enrollment ? `${building.enrollment.toLocaleString()} students` : 'several hundred students';
  const system = `You triage maintenance work orders for Boston Public Schools facilities. Decide three things.

1) URGENCY, judged by IMPACT (not by how alarming the wording sounds). Weigh: safety risk to students and staff; how many people are affected (one room < a floor < the whole building; this school has ${students}); whether damage spreads or gets more expensive if left; whether teaching in the space is blocked; repeat reports of the same problem.
- "Emergency": danger to people right now or severe damage happening now (fire/life-safety system down, gas or chemical odor, sewage, flooding, live electrical hazard, no heat building-wide in cold weather). Act today.
- "High": a health/safety risk or damage that is spreading (active leak, mold risk), a whole floor or building affected, or a classroom that can't be used. Within 1-2 school days.
- "Normal": one room affected, no hazard, people can work around it. Within 1-2 weeks.
- "Low": cosmetic or minor, nobody really affected. When convenient.

2) WHO HANDLES IT. Always pick exactly one: "in_house" or "outsourced".
- "in_house": routine work district trades can do with standard tools from the floor or a stepladder: lamps, ballasts, fixtures, outlets, valves, door hardware, clearing drains, minor carpentry, and first-look diagnosis of an unclear but non-hazardous problem.
- "outsourced": a licensed/regulated trade (elevator or lift, fire alarm or sprinkler, boiler/gas/pressure vessel, high voltage), roof membrane or flashing, work above ~12 ft or needing a lift/scaffold/crane, hazardous conditions needing a specialist (asbestos, mold remediation, chemical odor investigation by an industrial hygienist), warranty equipment, likely more than ~8 labor hours or ~$1,500, or a repeat failure.

3) needs_inspection: true ONLY when the cause is genuinely unknown and the fix can't be planned without someone looking first: leaks, water stains, odors, noises, intermittent faults, no heat/cooling, anything structural. FALSE for visible routine failures where the fix is obvious even if the exact part isn't known yet: a light, lamp or fixture out, a broken lock, handle or door closer, a clogged sink or toilet, a broken window pane or ceiling tile. If the admin confirmed the scope, it is false.

4) USE THE DATASET EVIDENCE provided (the district's building-condition data and ticket history) to set urgency:
- Raise urgency when the related building system is rated 4 Poor or 5 Critical, or its assessor urgency is "Immediate" or "Within 2 years" (the system is already failing, so a new symptom is more likely serious), when it is past its expected life, or when it is a repeat failure (several recent tickets in the same room or trade).
- Follow the School Committee priorities: health and safety first (heat, air quality, water, fire safety), then equity (older buildings, more low-income students), larger enrollment means more people affected.
- Use how similar tickets were historically prioritized as a sanity check, not a rule.
- The report itself still matters most: data can raise or lower urgency by about one level, never turn a cosmetic issue into an emergency.

Scope notes from the admin are authoritative.
Return {"urgency": "Emergency"|"High"|"Normal"|"Low", "urgency_reason": "one short plain sentence a non-expert understands, naming the impact (and the key data point if it changed the level)", "urgency_evidence": ["2-4 short bullets citing the specific dataset facts you used, e.g. 'Fire sprinklers rated 5/5 Critical, assessor: Immediate'"], "route": "in_house"|"outsourced", "confidence": 0-1, "handler": "e.g. District electrician / Commercial roofing contractor", "reason": "one or two short plain sentences", "needs_inspection": true|false, "missing_info": ["..."], "required_items": ["items any team or vendor MUST include to complete this job, e.g. 'Access equipment (boom lift or scaffold)'; [] if none"]}.`;
  const user = `Work order ${wo.id} at ${building ? building.name : wo.building_id}, Room ${wo.room}
Title: ${wo.title}
Category: ${wo.category}; staff-reported urgency: ${wo.urgency}; affected area: ${wo.affected_area}; hazards flagged at triage: ${wo.hazards}
Description: ${wo.description}
Scope status: ${wo.scope_status}${wo.scope_notes ? `\nAdmin scope notes: ${wo.scope_notes}` : ''}
Staff reports (${reports.length}): ${reports.map(r => r.final_description).join(' | ')}
DATASET EVIDENCE: ${JSON.stringify(ds.urgencyEvidence({ building_id: wo.building_id, room: wo.room, category: wo.category, dataset_patterns: JSON.parse(wo.dataset_patterns || '[]') }))}`;
  return wrap(async () => {
    const d = await grok.json('route', system, user);
    const fb = fallbackRoute(wo);
    if (!['in_house', 'outsourced'].includes(d.route)) { d.route = fb.route; d.needs_inspection = true; }
    if (!URGENCIES.includes(d.urgency)) { d.urgency = fb.urgency; d.urgency_reason = d.urgency_reason || fb.urgency_reason; }
    d.confidence = Number.isFinite(Number(d.confidence)) ? Number(d.confidence) : 0.5;
    d.needs_inspection = wo.scope_status === 'confirmed' ? false : (!!d.needs_inspection || d.confidence < 0.55);
    d.required_items = Array.isArray(d.required_items) ? d.required_items : [];
    d.urgency_evidence = Array.isArray(d.urgency_evidence) ? d.urgency_evidence.map(String).slice(0, 4) : [];
    return d;
  }, () => fallbackRoute(wo));
}

async function estimate(wo) {
  const patterns = JSON.parse(wo.dataset_patterns || '[]');
  const comp = ds.comparables(patterns, wo.building_id);
  const hasComp = !!(comp.stats && comp.stats.n >= MIN_COMPARABLES);
  const bench = ds.BENCH.benchmarks;
  const rates = ds.BENCH.hourly_rates_usd.map(r => ({ ...r, job: `${r.trade} hourly rate` }));
  const base = { comparable_patterns: comp.patterns, comparable_stats: comp.stats, sources: comp.records, labor_rate_usd: ds.LABOR_RATE, route: wo.route,
    dataset_file: 'data/schools/SIMULATED_work_orders.csv (SIMULATED dataset)', benchmarks_used: [], benchmark_label: ds.BENCH.label };
  const outsourced = wo.route === 'outsourced';
  const system = `You estimate repair cost ranges (USD) for school work orders. Two evidence sources:
(1) COMPARABLES: SIMULATED in-house tickets from a synthetic dataset (labor hours x $${ds.LABOR_RATE}/h + materials only). They are nearly identical across all trades (overall median ~$${comp.stats?.overall_median ?? 520}, P90 ~$980) so they carry little information about scope or complexity. Treat them as a rough floor for routine in-house work, NOT as a price list. They contain no mobilization, access equipment, markup, prevailing wage, permits or warranty.
(2) PUBLIC_BENCHMARKS: a checked-in list of public benchmark ranges (marketing/aggregator pages; national or Boston homeowner/small-commercial; not school contract rates). They are ESTIMATES, not quotes.
Rules:
- Choose benchmark ids (benchmark_ids) ONLY from the provided list and ONLY if the job type genuinely matches. Never invent a benchmark or a source.
- Route is "${wo.route}". ${outsourced ? 'For outsourced jobs there is NO cap on how far the range may move from the comparables: price from the matching public benchmark, and add mobilization/access equipment/permit/warranty separately as explicit assumptions with a dollar effect.' : 'For in-house jobs: when a benchmark clearly matches (e.g. a ballast/lamp/fixture swap), the BENCHMARK is the primary anchor (basis "public_benchmark" or "mixed"): your low/high must sit within roughly 0.7x the benchmark low to 1.5x the benchmark high (plus explicit assumption add-ons), NOT in the comparables range, because the flat comparables overprice small fixes. Only when no benchmark matches, anchor on comparables P25-P90 and widen/shift by at most 50% with an explicit assumption.'}
- If a licensed trade, lift/scaffold, warranty or permit is involved and no benchmark matches, say so, lower confidence, and (if you cannot support any range) return insufficient_data.
- If the benchmark and the comparables disagree by more than 2x, say so in the rationale and set confidence "low" or "medium".
- ${outsourced ? 'This job is OUTSOURCED: the range is the expected contractor QUOTE (what a vendor will likely charge).' : 'This job is IN-HOUSE: the range is the expected district cost (labor + materials).'}
- ${wo.needs_inspection && wo.scope_status !== 'confirmed' ? 'The cause is UNKNOWN (inspect first), so estimate a DIAGNOSTIC visit (kind "diagnostic"): trip charge plus 1-3 hours at the PUBLIC HOURLY RATE of the trade most likely to take the first look (HVAC for odors, air quality, heating or cooling; Electrical for electrical faults; Elevator for lifts). Put that rate id in benchmark_ids and name the trade in an assumption. Only return insufficient_data if no listed trade could reasonably do the first look.' : 'The fix is known well enough, so estimate the full REPAIR (kind "repair").'}
- If nothing in the evidence supports a range for THIS job, return status "insufficient_data" with null low/high. Do not guess.
Return JSON: {"status": "estimated"|"insufficient_data", "kind": "repair"|"diagnostic", "low": number|null, "high": number|null, "basis": "in_house_comparables"|"public_benchmark"|"mixed", "confidence": "low"|"medium"|"high", "rationale": "1-3 sentences", "assumptions": [{"text": "...", "effect_usd": number|null}], "benchmark_ids": ["..."], "cited_ids": ["WO-S-... ids of the most relevant comparable records, 0-8"]}.`;
  const user = `Job: ${wo.title}\n${wo.description}\nCategory: ${wo.category}; route: ${wo.route}; scope: ${wo.scope_status}${wo.scope_notes ? ` (${wo.scope_notes})` : ''}; required items: ${wo.required_items}
COMPARABLES: ${hasComp ? `patterns ${JSON.stringify(comp.patterns)}; distribution ${JSON.stringify(comp.stats)}; sample ${JSON.stringify(comp.records.map(r => ({ id: r.id, b: r.building_id, d: r.description, h: r.labor_hours, m: r.material_usd, total: r.total_usd })))}` : 'none matching'}
PUBLIC_BENCHMARKS: ${JSON.stringify(bench.map(({ id, trade, job, low, high, unit, excludes }) => ({ id, trade, job, low, high, unit, excludes })))}
PUBLIC HOURLY RATES: ${JSON.stringify(ds.BENCH.hourly_rates_usd.map(({ id, trade, low, high, unit }) => ({ id, trade, low, high, unit })))}`;
  return wrap(async () => {
    let d = await grok.json('estimate', system, user);
    if (outsourced && d.status === 'insufficient_data') // a contractor job always needs an expected quote
      d = await grok.json('estimate', system + `
- THIS JOB IS OUTSOURCED AND MUST GET A RANGE. If no benchmark matches the repair, price a DIAGNOSTIC visit (kind "diagnostic") at the PUBLIC HOURLY RATE of the closest trade (trip charge + 1-3 hours), cite that rate id, and say so in an assumption.`, user);
    const ids = new Set(comp.records.map(r => r.id));
    d.cited_ids = hasComp ? (d.cited_ids || []).filter(i => ids.has(i)) : [];
    const used = [...bench, ...rates].filter(b => (d.benchmark_ids || []).includes(b.id));
    d.kind = d.kind === 'diagnostic' ? 'diagnostic' : 'repair';
    d.benchmarks_used = used.map(b => ({ id: b.id, trade: b.trade, job: b.job, low: b.low, high: b.high, unit: b.unit || null, excludes: b.excludes || null, source_url: b.source_url,
      label: 'PUBLIC BENCHMARK ESTIMATE (not a quote)' }));
    delete d.benchmark_ids;
    if (d.status !== 'insufficient_data') {
      d.low = Math.round(Number(d.low)); d.high = Math.round(Number(d.high));
      if (!['in_house_comparables', 'public_benchmark', 'mixed'].includes(d.basis)) d.basis = used.length ? (hasComp ? 'mixed' : 'public_benchmark') : 'in_house_comparables';
      // The claimed basis must be backed by real evidence.
      if (d.basis !== 'in_house_comparables' && !used.length) d.basis = hasComp ? 'in_house_comparables' : null;
      if (d.basis === 'public_benchmark' && !used.length) d.basis = null;
      if (d.basis === 'in_house_comparables' && !hasComp) d.basis = null;
      const bad = sanityCheckRange(d.low, d.high);
      if (bad) { d.status = 'insufficient_data'; d.rationale = bad; d.low = d.high = null; }
      else if (!d.basis) { d.status = 'insufficient_data'; d.rationale = 'Grok returned a range with no supporting comparables or benchmark; treated as insufficient data. ' + (d.rationale || ''); d.low = d.high = null; }
      else d.status = 'estimated';
      if (!['low', 'medium', 'high'].includes(d.confidence)) d.confidence = 'low';
    }
    if (d.status === 'insufficient_data') { d.low = d.high = null; d.basis = null; d.confidence = null; }
    d.assumptions = (d.assumptions || []).map(a => typeof a === 'string' ? a : `${a.text}${a.effect_usd != null && a.effect_usd !== '' ? ` (${Number(a.effect_usd) >= 0 ? '+' : '-'}$${Math.abs(Math.round(Number(a.effect_usd))).toLocaleString()})` : ''}`);
    return { ...base, ...d };
  }, (e) => ({ ...base, status: 'insufficient_data', low: null, high: null, basis: null, confidence: null, rationale: 'Grok unavailable: ' + e.message, assumptions: [] }));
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

// Turn whatever a real call returned (transcript, summary, JSON) into a quote, or null if no price was given.
async function extractQuote(wo, text) {
  const system = `You read the result of a phone call to a contractor about a school repair and pull out the quote, if one was given.
Return {"found": true|false, "vendor_name": "...or null", "price": number|null, "quote_type": "diagnostic"|"repair_quote", "inclusions": ["..."], "exclusions": ["..."], "availability": "...", "transcript": [{"speaker": "Assistant"|"Vendor", "text": "..."}]}.
"found" is true only if the vendor stated a price. Never invent a price. transcript: the conversation if present, else [].`;
  const r = await wrap(() => grok.json('extract_quote', system, `Job: ${wo.title}\nCall result:\n${String(text).slice(0, 12000)}`), () => ({ found: false }));
  const d = r.data;
  if (!d.found || !(Number(d.price) > 0)) return null;
  return { ...d, price: Number(d.price), transcript: Array.isArray(d.transcript) && d.transcript.length ? d.transcript : [{ speaker: 'Call result', text: String(text).slice(0, 4000) }] };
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

module.exports = { extractQuote, fallbackRoute, heuristicCategory, sanityCheckRange, MAX_ESTIMATE_USD, MAX_RANGE_RATIO, analyzeReport, findDuplicate, route, estimate, callScript, simulateVendor, vendorSearch, callMode, CATEGORIES, URGENCIES };
