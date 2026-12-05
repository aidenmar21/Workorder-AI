const { test } = require('node:test');
const assert = require('node:assert/strict');
const { sanityCheckRange, MAX_ESTIMATE_USD, MAX_RANGE_RATIO } = require('../server/ai');

test('sanityCheckRange accepts a normal estimate', () => {
  assert.equal(sanityCheckRange(90, 300), null);
  assert.equal(sanityCheckRange(2500, 8500), null);
});

test('sanityCheckRange rejects invalid or absurd ranges', () => {
  assert.match(sanityCheckRange(0, 100), /invalid/);
  assert.match(sanityCheckRange(-10, 100), /invalid/);
  assert.match(sanityCheckRange(500, 100), /invalid/);
  assert.match(sanityCheckRange(NaN, 100), /invalid/);
  assert.match(sanityCheckRange(1, MAX_ESTIMATE_USD + 1), /absurd high/);
  assert.match(sanityCheckRange(10, 10 * MAX_RANGE_RATIO + 1), /wider than/);
});
