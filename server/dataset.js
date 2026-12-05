// Loads the Grokathon schools dataset (data/schools) and exposes rooms, building info
// and comparable cost records. All derived rooms/floor maps are labeled as such.
const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data', 'schools');

function parseCSV(text) {
  const rows = []; let row = []; let field = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (c !== '\r') field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const header = rows.shift();
  return rows.filter(r => r.length === header.length).map(r => Object.fromEntries(header.map((h, i) => [h, r[i]])));
}
const load = f => parseCSV(fs.readFileSync(path.join(DATA_DIR, f), 'utf8'));

const buildings = load('DERIVED_school_buildings.csv');
const workOrders = load('SIMULATED_work_orders.csv');
const systems = load('SIMULATED_building_systems.csv');
const context = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'SIMULATED_district_context.json'), 'utf8'));

const BENCH = JSON.parse(fs.readFileSync(path.join(DATA_DIR, '..', 'public_benchmarks.json'), 'utf8'));
const SEED_VENDORS = JSON.parse(fs.readFileSync(path.join(DATA_DIR, '..', 'seed_vendors.json'), 'utf8'));
const LABOR_RATE = Number(process.env.LABOR_RATE_USD || 95);

// Normalized issue patterns ("Lights out in room N") used to ground comparables.
const norm = d => d.replace(/\d+/g, 'N');
const patternCounts = {};
for (const w of workOrders) { const p = norm(w.DESCRIPTION); patternCounts[p] = (patternCounts[p] || 0) + 1; }
const PATTERNS = Object.entries(patternCounts).filter(([, n]) => n >= 20).sort((a, b) => b[1] - a[1]).map(([p]) => p);

function buildingInfo(id) {
  const b = buildings.find(x => x.BUILDING_ID === id);
  if (!b) return null;
  return {
    id: b.BUILDING_ID, name: b.SCHOOL_NAME_BUILDBPS, address: b.ADDRESS, neighborhood: b.NEIGHBORHOOD,
    year_built: b.YEAR_BUILT, gsf: Number(b.TOTAL_GSF), enrollment: Number(b.ENROLLMENT_SY2026 || 0),
    low_income_pct: Number(b.LOW_INCOME_PCT_SY2026 || 0), typology: b.TYPOLOGY,
  };
}

// Rooms per building come from room numbers in SIMULATED_work_orders.csv; floor = first digit.
const roomsByBuilding = {};
for (const w of workOrders) {
  const m = w.DESCRIPTION.match(/room (\d{3})\b/i);
  if (!m) continue;
  (roomsByBuilding[w.BUILDING_ID] ||= new Set()).add(m[1]);
}
function floorMap(buildingId) {
  const rooms = [...(roomsByBuilding[buildingId] || [])].sort();
  const floors = {};
  for (const r of rooms) (floors[r[0]] ||= []).push(r);
  const recent = {};
  for (const w of workOrders) {
    if (w.BUILDING_ID !== buildingId) continue;
    const m = w.DESCRIPTION.match(/room (\d{3})\b/i); if (!m) continue;
    (recent[m[1]] ||= []).push({ id: w.WORK_ORDER_ID, date: w.DATE_OPENED, trade: w.TRADE, description: w.DESCRIPTION, status: w.STATUS });
  }
  for (const k in recent) recent[k] = recent[k].slice(-3).reverse();
  return {
    building: buildingInfo(buildingId), floors, history: recent,
    note: 'Schematic floor map generated from room numbers found in SIMULATED_work_orders.csv (floor = first digit). Not an architectural plan.',
  };
}
function mapBuildings() {
  return Object.entries(roomsByBuilding).filter(([, s]) => s.size >= 60)
    .map(([id, s]) => ({ ...buildingInfo(id), room_count: s.size })).filter(b => b.name)
    .sort((a, b) => b.room_count - a.room_count);
}

function quantile(arr, q) {
  const a = [...arr].sort((x, y) => x - y); if (!a.length) return null;
  const pos = (a.length - 1) * q; const lo = Math.floor(pos), hi = Math.ceil(pos);
  return a[lo] + (a[hi] - a[lo]) * (pos - lo);
}

const ALL_MEDIAN = (() => { const t = workOrders.filter(w => w.MATERIAL_COST_USD !== '' && w.LABOR_HOURS !== '').map(w => Number(w.MATERIAL_COST_USD) + Number(w.LABOR_HOURS) * LABOR_RATE); return Math.round(quantile(t, 0.5)); })();

// Comparable records: dataset work orders matching the chosen patterns with cost data.
function comparables(patterns, buildingId) {
  // Expand each chosen pattern to its issue family ("Water coming through ceiling in X" -> all locations).
  const fam = p => p.split(/ (?:in|over|at|near|on) /)[0];
  const fams = new Set((patterns || []).filter(p => PATTERNS.includes(p)).map(fam));
  const set = new Set(PATTERNS.filter(p => fams.has(fam(p))));
  if (!set.size) return { records: [], stats: null, patterns: [] };
  const all = workOrders.filter(w => set.has(norm(w.DESCRIPTION)) && w.MATERIAL_COST_USD !== '' && w.LABOR_HOURS !== '')
    .map(w => ({
      id: w.WORK_ORDER_ID, building_id: w.BUILDING_ID, date: w.DATE_OPENED, trade: w.TRADE, priority: w.PRIORITY,
      description: w.DESCRIPTION, labor_hours: Number(w.LABOR_HOURS), material_usd: Number(w.MATERIAL_COST_USD),
      total_usd: Math.round(Number(w.MATERIAL_COST_USD) + Number(w.LABOR_HOURS) * LABOR_RATE),
      file: 'SIMULATED_work_orders.csv',
    }));
  const totals = all.map(r => r.total_usd);
  const stats = all.length ? {
    n: all.length, p10: Math.round(quantile(totals, 0.1)), p25: Math.round(quantile(totals, 0.25)), median: Math.round(quantile(totals, 0.5)),
    p75: Math.round(quantile(totals, 0.75)), p90: Math.round(quantile(totals, 0.9)),
    median_labor_hours: quantile(all.map(r => r.labor_hours), 0.5), median_material_usd: quantile(all.map(r => r.material_usd), 0.5),
    labor_rate_usd: LABOR_RATE,
  } : null;
  // The dataset is nearly flat across trades: flag when this family is indistinguishable from all tickets.
  if (stats) { stats.overall_median = ALL_MEDIAN; stats.discriminative = Math.abs(stats.median - ALL_MEDIAN) / ALL_MEDIAN > 0.15; }
  // sample: same building first, then most recent district-wide
  const same = all.filter(r => r.building_id === buildingId).slice(-8);
  const others = all.filter(r => r.building_id !== buildingId).slice(-(20 - same.length));
  return { records: [...same, ...others], stats, patterns: [...set] };
}

function buildingSystems(buildingId) { return systems.filter(s => s.BUILDING_ID === buildingId); }

module.exports = { BENCH, SEED_VENDORS, buildings, workOrders, PATTERNS, buildingInfo, floorMap, mapBuildings, comparables, buildingSystems, context, LABOR_RATE, DATA_DIR };
