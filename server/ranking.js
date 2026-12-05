// One shared, overall ranking across In-House and Outsourced jobs: impact points per $1,000.
// Impact weights reflect SIMULATED_district_context.json School Committee priorities (health & safety first, equity).
const ds = require('./dataset');

const URGENCY_POINTS = { Emergency: 40, High: 30, Normal: 15, Low: 5 };
const OVERRIDE_GROUP = { critical: 0, high: 1, low: 3 };
const SCOPED = ['clear', 'confirmed'];

function impact(wo, reportCount) {
  const h = JSON.parse(wo.hazards || '{}');
  const b = ds.buildingInfo(wo.building_id) || { low_income_pct: 0 };
  const parts = [[`${wo.urgency} urgency`, URGENCY_POINTS[wo.urgency] ?? 15]];
  if (h.health_safety) parts.push(['Health & safety risk (School Committee priority #1)', 25]);
  if (h.asset_protection) parts.push(['Asset protection: damage spreads if left', 15]);
  parts.push(wo.affected_area === 'building' ? ['Building-wide impact', 20] : wo.affected_area === 'floor' ? ['Floor-wide impact', 12] : ['Single room / classroom', 8]);
  const eq = Math.round((b.low_income_pct || 0) * 10);
  if (eq) parts.push([`Equity: ${Math.round(b.low_income_pct * 100)}% low-income students (DERIVED_school_buildings.csv)`, eq]);
  const extra = Math.min(Math.max(reportCount - 1, 0), 3) * 3;
  if (extra) parts.push([`${reportCount} linked staff reports`, extra]);
  return { score: parts.reduce((s, p) => s + p[1], 0), parts: parts.map(([label, points]) => ({ label, points })) };
}

function costBasis(wo, quote) {
  if (quote) return { cost: quote.price, basis: `Selected quote: ${quote.vendor_name} $${quote.price.toLocaleString()}${quote.simulated && !/SIMULATED/.test(quote.vendor_name) ? ' (SIMULATED)' : ''}` };
  if (wo.cost_override > 0) return { cost: wo.cost_override, basis: `Admin-entered cost override $${wo.cost_override.toLocaleString()}${wo.cost_override_reason ? ' — ' + wo.cost_override_reason : ''} (Grok's estimate kept for comparison)` };
  const e = wo.estimate ? JSON.parse(wo.estimate) : null;
  if (e && e.status === 'estimated') return { cost: (e.low + e.high) / 2, basis: `Grok estimate midpoint of $${e.low.toLocaleString()}–$${e.high.toLocaleString()} (${({ in_house_comparables: 'simulated dataset comparables', public_benchmark: 'public benchmark estimate', mixed: 'benchmark + comparables' })[e.basis] || 'estimate'}, ${e.confidence || 'unknown'} confidence)` };
  return null;
}

const fmt = n => n.toFixed(1);

function compute(db) {
  const wos = db.prepare("SELECT * FROM work_orders WHERE status != 'Closed'").all();
  const rc = Object.fromEntries(db.prepare('SELECT wo_id, COUNT(*) n FROM reports GROUP BY wo_id').all().map(r => [r.wo_id, r.n]));
  const quotes = Object.fromEntries(db.prepare('SELECT * FROM quotes').all().map(q => [q.id, q]));
  const ranked = [], unranked = [];
  for (const wo of wos) {
    const imp = impact(wo, rc[wo.id] || 1);
    const cb = costBasis(wo, wo.selected_quote_id ? quotes[wo.selected_quote_id] : null);
    const entry = { id: wo.id, title: wo.title, route: wo.route, room: wo.room, urgency: wo.urgency, impact: imp, cost: cb,
      override: wo.priority_override, override_reason: wo.override_reason };
    const reasons = [];
    if (!['in_house', 'outsourced'].includes(wo.route)) reasons.push('in Needs Review');
    if (!SCOPED.includes(wo.scope_status)) reasons.push('scope not confirmed');
    if (!cb) reasons.push('no supported price');
    if (reasons.length) { entry.unranked_reason = reasons.join('; '); unranked.push(entry); continue; }
    entry.per_1k = imp.score / (cb.cost / 1000);
    entry.group = OVERRIDE_GROUP[wo.priority_override] ?? 2;
    ranked.push(entry);
  }
  ranked.sort((a, b) => a.group - b.group || b.per_1k - a.per_1k || a.id.localeCompare(b.id));
  ranked.forEach((e, i) => { e.rank = i + 1; });
  ranked.forEach((e, i) => {
    const above = ranked[i - 1], below = ranked[i + 1];
    let why = `#${e.rank} of ${ranked.length} overall. Impact ${e.impact.score} (${e.impact.parts.map(p => `${p.label} +${p.points}`).join(', ')}) ÷ $${(e.cost.cost / 1000).toFixed(2)}k (${e.cost.basis}) = ${fmt(e.per_1k)} impact per $1k.`;
    if (e.override) why += ` Admin priority override: ${e.override.toUpperCase()}${e.override_reason ? ` ("${e.override_reason}")` : ''} — ${e.override === 'low' ? 'placed below non-overridden jobs' : 'placed above non-overridden jobs'}.`;
    if (above) why += ` Below #${above.rank} ${above.id} (${above.override && above.group < e.group ? 'override ' + above.override.toUpperCase() : fmt(above.per_1k) + '/1k'}).`;
    if (below) why += ` Above #${below.rank} ${below.id} (${below.override && below.group > e.group ? 'override ' + below.override.toUpperCase() : fmt(below.per_1k) + '/1k'}).`;
    e.explanation = why;
  });
  const urgent = unranked.filter(e => ['Emergency', 'High'].includes(e.urgency) || ['critical', 'high'].includes(e.override));
  return { ranked, unranked, urgent, method: 'Impact points per $1,000 of cost. Cost = selected quote price if one is selected, otherwise the midpoint of Grok\'s estimate. Admin overrides (CRITICAL > HIGH > none > LOW) sort first; impact/$ orders within each group.' };
}

module.exports = { compute, impact, SCOPED };
