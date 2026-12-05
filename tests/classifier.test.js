// Fallback classifier regression over the dataset's own ticket descriptions (no Grok needed).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const ds = require('../server/dataset');
const { heuristicCategory } = require('../server/ai');

// Deliberate difference: the dataset files "Exit sign out" under Electrical; the app treats it as a code/life-safety item.
const expected = f => /^exit sign/i.test(f.desc) ? 'Life safety' : f.trade;

test('generic leaks are not tagged Roofing by default', () => {
  assert.equal(heuristicCategory('Sink leaking in room 204'), 'Plumbing');
  assert.equal(heuristicCategory('Radiator leaking in room 204'), 'HVAC');
  assert.equal(heuristicCategory('There is a leak somewhere'), 'Plumbing');
  assert.equal(heuristicCategory('Water dripping from the ceiling near the windows'), 'Roofing');
  assert.equal(heuristicCategory('Leak at skylight over the library'), 'Roofing');
  assert.equal(heuristicCategory('Elevator out of service'), 'Elevator');
  assert.equal(heuristicCategory('Exit sign out at stair 2'), 'Life safety');
  assert.equal(heuristicCategory('Lights out in room 204'), 'Electrical');
});

test('classifier agrees with the dataset TRADE for every issue family (>= 95% of tickets)', () => {
  const fam = new Map();
  for (const w of ds.workOrders) {
    const key = w.DESCRIPTION.replace(/\d+/g, 'N');
    const f = fam.get(key) || { n: 0, trade: w.TRADE, desc: w.DESCRIPTION }; f.n++; fam.set(key, f);
  }
  let ok = 0, total = 0; const bad = [];
  for (const [, f] of fam) {
    total += f.n;
    const got = heuristicCategory(f.desc);
    if (got === expected(f)) ok += f.n; else bad.push(`${f.desc} -> ${got} (dataset: ${f.trade}) x${f.n}`);
  }
  console.log('classifier mismatches:', bad.slice(0, 12));
  assert.ok(ok / total >= 0.95, `accuracy ${(ok / total * 100).toFixed(1)}%`);
  // every family with >= 100 tickets must be right
  for (const [, f] of fam) if (f.n >= 100) assert.equal(heuristicCategory(f.desc), expected(f), f.desc);
});
