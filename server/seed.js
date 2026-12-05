// Demo sample data (DEMO_MODE=1): pre-written jobs so Workorder AI opens filled in, with no Grok calls and no waiting.
// Everything here is labeled "Sample data" in the UI. Reports staff file through the app are live Grok and are
// pinned above these (see /api/reports/quick).
const fs = require('fs');
const path = require('path');
const dbm = require('./db');
const ds = require('./dataset');

const B = 'BPS-049';
const H = 3600 * 1000;
const bench = id => { const b = [...ds.BENCH.benchmarks, ...ds.BENCH.hourly_rates_usd].find(x => x.id === id);
  return { id: b.id, trade: b.trade, job: b.job || `${b.trade} hourly rate`, low: b.low, high: b.high, unit: b.unit || null, excludes: b.excludes || null, source_url: b.source_url, label: 'PUBLIC BENCHMARK ESTIMATE (not a quote)' }; };
const est = (kind, low, high, confidence, ids, rationale, assumptions = []) => ({ status: 'estimated', kind, low, high, basis: 'public_benchmark', confidence, rationale, assumptions,
  benchmarks_used: ids.map(bench), benchmark_label: ds.BENCH.label, comparable_stats: null, comparable_patterns: [], sources: [], cited_ids: [], labor_rate_usd: ds.LABOR_RATE, source: 'sample' });

const JOBS = [
  { room: '204', title: 'Ceiling leak in Room 204', category: 'Roofing', urgency: 'High', route: 'outsourced', area: 'room', hazards: { health_safety: true, asset_protection: true },
    urgency_reason: 'Active leak over a classroom: water damage is spreading and the wet floor is a slip risk.',
    route_reason: 'Commercial roofing contractor: failed roof membrane above the room needs a licensed roofer and a lift.',
    description: 'Observed: water dripping from the ceiling near the windows, stained tiles, bucket on the floor\nLocation: Room 204, ceiling by the windows\nHazard: slip risk, water damage, possible mold\nSuspected cause (UNVERIFIED): roof membrane failure above the room',
    scope: 'confirmed', scope_notes: 'Roofer confirmed a failed membrane seam and flashing on the flat roof above Room 204 (about 200 sq ft). Needs a boom lift or scaffold.',
    required: ['Access equipment (boom lift or scaffold)', 'Debris removal'], hoursAgo: 30,
    estimate: est('repair', 2500, 8500, 'medium', ['roof_seam_reseal', 'roof_flashing_fix'], 'Seam reseal and flashing repair on about 200 sq ft of flat roof, plus lift rental.', ['Boom lift or scaffold rental (+$600)']),
    reports: [['Water is dripping from the ceiling near the windows, tiles are stained and there is a bucket on the floor.', 'leak', 30], ["It's leaking again after last night's rain, the stain over the windows is bigger.", 'leak', 6]],
    quotes: [['+15550101', 3000], ['+15550102', 4500]] },
  { room: '101', title: 'Elevator out of service by Room 101', category: 'Elevator', urgency: 'High', route: 'outsourced', area: 'building', hazards: { health_safety: true }, inspect: true,
    urgency_reason: 'The only elevator is down, so students and staff who use wheelchairs cannot reach upper floors.',
    route_reason: 'Licensed elevator contractor: elevator work is regulated and cannot be done in-house.',
    description: 'Observed: elevator doors will not open, car stopped on floor 1\nLocation: elevator next to Room 101\nHazard: no accessible route to upper floors\nSuspected cause (UNVERIFIED): unknown, door operator or controller',
    required: ['Licensed elevator mechanic', 'State inspection sign-off if required'], hoursAgo: 20,
    estimate: est('diagnostic', 350, 1200, 'medium', ['rate_elevator_tech', 'elevator_callback'], 'Diagnostic callback by a licensed elevator technician (2–4 hour minimum).'),
    reports: [['Elevator is stuck on the first floor and the doors will not open.', null, 20]] },
  { room: '305', title: 'Cold classrooms on floor 3 (boiler)', category: 'HVAC', urgency: 'High', route: 'outsourced', area: 'floor', hazards: { health_safety: true }, inspect: true,
    urgency_reason: 'A whole floor of classrooms is cold in winter, which affects every class on floor 3.',
    route_reason: 'Commercial boiler contractor: the boiler is short-cycling, which needs a licensed boiler technician.',
    description: 'Observed: radiators cold on floor 3, boiler cycling on and off\nLocation: Room 305 and neighbouring classrooms\nHazard: rooms too cold for class\nSuspected cause (UNVERIFIED): boiler ignition or circulator fault',
    required: ['Licensed boiler technician'], hoursAgo: 12,
    estimate: est('diagnostic', 200, 400, 'medium', ['boiler_diagnostic'], 'Commercial boiler service call to find the fault before any repair is priced.'),
    reports: [['Room 305 and the rooms next to it are freezing, radiators are cold since this morning.', null, 12]] },
  { room: '215', title: 'Sparking outlet in Room 215', category: 'Electrical', urgency: 'High', route: 'in_house', area: 'room', hazards: { health_safety: true },
    urgency_reason: 'A sparking outlet in a classroom is a shock and fire risk.',
    route_reason: 'District electrician: replacing one outlet is routine work from the floor.',
    description: 'Observed: outlet by the teacher desk sparks when a plug is inserted\nLocation: Room 215, front wall\nHazard: shock and fire risk\nSuspected cause (UNVERIFIED): worn receptacle',
    hoursAgo: 8, estimate: est('repair', 230, 345, 'high', ['outlet_repair'], 'Replace one receptacle and check the circuit.'),
    reports: [['The outlet by my desk sparked when I plugged in the projector.', null, 8]] },
  { room: '107', title: 'Exit sign dark in corridor by Room 107', category: 'Life safety', urgency: 'Normal', route: 'in_house', area: 'floor', hazards: { health_safety: true },
    urgency_reason: 'One exit sign is out; other signs still mark the way, but it should be fixed soon.',
    route_reason: 'District electrician: exit sign lamp or battery swap.',
    description: 'Observed: exit sign not lit\nLocation: corridor outside Room 107\nHazard: reduced exit marking\nSuspected cause (UNVERIFIED): failed lamp or battery',
    hoursAgo: 26, estimate: est('repair', 150, 600, 'medium', ['exit_sign'], 'Replace lamp/battery or the sign unit.'),
    reports: [['The exit sign in the hallway by 107 is not lit.', null, 26]] },
  { room: '205', title: 'Lights out in Room 205', category: 'Electrical', urgency: 'Normal', route: 'in_house', area: 'room', hazards: {},
    urgency_reason: 'Part of one classroom is dark, but teaching can continue.',
    route_reason: 'District electrician: lamp and ballast swap.',
    description: 'Observed: light over the back row is out\nLocation: Room 205, back of the room\nHazard: none\nSuspected cause (UNVERIFIED): failed lamp or ballast',
    hoursAgo: 40, estimate: est('repair', 90, 200, 'high', ['light_ballast'], 'Lamp and ballast swap on one fixture.'),
    reports: [['The light over the back row of desks is out, that part of the room is dark.', 'light', 40]] },
  { room: '402', title: 'Clogged toilet by Room 402', category: 'Plumbing', urgency: 'Normal', route: 'in_house', area: 'floor', hazards: {},
    urgency_reason: 'One restroom stall is out of use; others on the floor still work.',
    route_reason: 'District plumber: clearing a clog is routine.',
    description: 'Observed: toilet clogged, stall closed\nLocation: restroom by Room 402\nHazard: none\nSuspected cause (UNVERIFIED): blockage',
    hoursAgo: 5, estimate: est('repair', 95, 300, 'high', ['toilet_clog'], 'Snake the line; replace the flapper if needed.'),
    reports: [['The second stall in the restroom by 402 is clogged.', null, 5]] },
  { room: '320', title: 'Dripping sink in Room 320', category: 'Plumbing', urgency: 'Low', route: 'in_house', area: 'room', hazards: {},
    urgency_reason: 'A slow drip under one sink; nobody is affected yet.',
    route_reason: 'District plumber: tighten or replace the trap or supply line.',
    description: 'Observed: slow drip under the classroom sink\nLocation: Room 320\nHazard: none\nSuspected cause (UNVERIFIED): loose trap or supply line',
    hoursAgo: 50, estimate: est('repair', 271, 921, 'medium', ['pipe_leak'], 'Sink trap or supply line repair.'),
    reports: [['Small drip under the sink, I put a cup under it.', null, 50]] },
];

const PERSONA = {
  '+15550101': { name: 'Harbor Roofing Co. (Vendor A)', inc: ['Remove and replace ~200 sq ft of failed membrane and flashing', 'Labor and materials', 'Debris removal'], exc: ['Access equipment (boom lift / scaffold) — to be provided by the school', 'Interior ceiling tile replacement'], when: 'Can start next Monday; 1 day on site' },
  '+15550102': { name: 'Back Bay Commercial Roofing (Vendor B)', inc: ['Remove and replace ~200 sq ft of failed membrane and flashing', 'Labor and materials', 'Access equipment (boom lift rental and operator) included', 'Debris removal', '2-year workmanship warranty'], exc: ['Interior ceiling tile replacement'], when: 'Can start in 8 business days; 1–2 days on site' },
};

function seed() {
  const db = dbm.get();
  if (db.prepare('SELECT COUNT(*) n FROM work_orders').get().n) return false;
  const photo = k => { if (!k) return null; const name = `sample-${k}.jpg`; const dst = path.join(dbm.UPLOAD_DIR, name);
    if (!fs.existsSync(dst)) fs.copyFileSync(path.join(__dirname, '..', 'public', 'demo', `${k}.jpg`), dst); return name; };
  const at = h => new Date(Date.now() - h * H).toISOString();
  JOBS.forEach((j, i) => {
    const id = `WO-${String(i + 1).padStart(4, '0')}`, created = at(j.hoursAgo);
    db.prepare(`INSERT INTO work_orders (id,building_id,room,title,description,category,urgency,urgency_reason,urgency_source,hazards,affected_area,dataset_patterns,scope_status,scope_notes,required_items,
      route,route_reason,route_confidence,route_source,needs_inspection,estimate,original_estimate,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(id, B, j.room, j.title, j.description, j.category, j.urgency, j.urgency_reason, 'sample', JSON.stringify(j.hazards), j.area, '[]', j.scope || (j.inspect ? 'unclear' : 'clear'), j.scope_notes || null,
        JSON.stringify(j.required || []), j.route, j.route_reason, 0.9, 'sample', j.inspect ? 1 : 0, JSON.stringify(j.estimate), JSON.stringify(j.estimate), 'Open', created, created);
    for (const [note, ph, h] of j.reports) {
      const rid = db.prepare(`INSERT INTO reports (wo_id,building_id,room,reporter,note,photo,grok_description,grok_category,final_description,final_category,edited,grok_source,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`)
        .run(id, B, j.room, 'Staff (sample)', note, photo(ph), j.description, j.category, j.description, j.category, 0, 'sample', at(h)).lastInsertRowid;
      db.prepare('INSERT INTO events (wo_id,ts,type,actor,summary,detail) VALUES (?,?,?,?,?,?)').run(id, at(h), h === j.hoursAgo ? 'created' : 'report_linked', 'Sample data', h === j.hoursAgo ? `Work order created from staff report #${rid}` : `Staff report #${rid} linked as the same issue`, '{}');
    }
    db.prepare('INSERT INTO events (wo_id,ts,type,actor,summary,detail) VALUES (?,?,?,?,?,?)').run(id, created, 'routed', 'Sample data', `${j.route === 'outsourced' ? 'Outsourced' : 'In-house'} · ${j.urgency} urgency${j.inspect ? ' · inspect first' : ''}`, '{}');
    for (const [num, price] of j.quotes || []) {
      const p = PERSONA[num];
      db.prepare('INSERT INTO phones (wo_id,label,number,kind,vendor_name,source_url,approved,approved_at,created_at) VALUES (?,?,?,?,?,?,1,?,?)').run(id, p.name, num, 'manual', p.name, null, at(3), at(3));
      db.prepare('INSERT INTO quotes (wo_id,call_id,vendor_name,number,quote_type,price,inclusions,exclusions,availability,source,simulated,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
        .run(id, null, p.name, num, 'repair_quote', price, JSON.stringify(p.inc), JSON.stringify(p.exc), p.when, 'simulated_call_persona', 1, at(2));
      db.prepare('INSERT INTO events (wo_id,ts,type,actor,summary,detail) VALUES (?,?,?,?,?,?)').run(id, at(2), 'call_completed', 'Sample data', `SIMULATED call to ${num}: $${price.toLocaleString()}`, '{}');
    }
  });
  db.prepare("INSERT OR REPLACE INTO meta (k,v) VALUES ('sample_seeded_at', ?)").run(new Date().toISOString());
  return true;
}

module.exports = { seed, JOBS };
