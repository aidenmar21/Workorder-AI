// Headless browser walkthrough of the full demo from a fresh state, with LIVE Grok calls.
const { test, expect } = require('@playwright/test');
const path = require('path');
const fs = require('fs');
const SHOTS = process.env.SHOTS_DIR || '/workspace/school-facilities-shots';
fs.mkdirSync(SHOTS, { recursive: true });
const FIX = path.join(__dirname, 'fixtures');
const shot = (page, name, loc) => loc ? loc.screenshot({ path: path.join(SHOTS, name + '.png') }) : page.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: true });

test.describe.configure({ mode: 'serial' });
const S = {};

async function report(page, floor, room, note, photo) {
  if (!photo) throw new Error('a photo is required');
  await page.goto('/#/report');
  await page.getByTestId(`floor-${floor}`).click();
  await page.getByTestId(`room-${room}`).click();
  await expect(page.getByTestId('room-panel')).toContainText(`Room ${room}`);
  await page.getByTestId('note').fill(note);
  await page.getByTestId('photo').setInputFiles(path.join(FIX, photo));
  await expect(page.getByTestId('analyze')).toBeEnabled();
  await page.getByTestId('analyze').click();
  await expect(page.getByTestId('f-desc')).toBeVisible();
}
async function submitAndGetWO(page) {
  await page.getByTestId('submit-report').click();
  await expect(page.getByTestId('submit-ok')).toBeVisible();
  return (await page.getByTestId('result-wo').textContent()).trim();
}
// Scope is no longer auto-flipped when Grok routes in-house: it comes from Grok's triage or an admin confirmation.
async function ensureScoped(page, id, notes) {
  const d = await (await page.request.get(`/api/workorders/${id}`)).json();
  if (['clear', 'confirmed'].includes(d.scope_status)) return;
  await page.goto(`/#/wo/${id}`);
  await page.getByTestId('scope-notes').fill(notes);
  await page.getByTestId('confirm-scope').click();
  await expect(page.getByText('Scope: confirmed').first()).toBeVisible({ timeout: 120000 });
}
async function overallRanks(page) {
  await expect(page.getByTestId('page-title')).toBeVisible();
  await expect(page.locator('[data-testid=overall-ranking] tr[data-rank-id]').first()).toBeVisible();
  const rows = await page.locator('[data-testid=overall-ranking] tr[data-rank-id]').evaluateAll(trs => trs.map(t => t.dataset.rankId));
  return Object.fromEntries(rows.map((id, i) => [id, i + 1]));
}

test('1. Staff report on clickable floor map with photo; Grok description is editable', async ({ page }) => {
  await page.goto('/#/report');
  await page.getByTestId('floor-2').click();
  await page.getByTestId('room-204').click();
  await expect(page.getByTestId('analyze')).toBeDisabled();
  await expect(page.getByTestId('photo-needed')).toBeVisible();
  await expect(page.getByTestId('photo-needed')).toHaveText('Add a photo to continue');
  await expect(page.locator('label[for=photo] .req-tag')).toHaveText('Required'); // the photo step reads as required
  await expect(page.getByTestId('photo')).toHaveAttribute('aria-required', 'true');
  await expect(page.getByTestId('room-badge')).toHaveCount(0);                  // fresh state: no open jobs on the map
  await page.getByTestId('note').fill('A note alone is not enough.');
  await expect(page.getByTestId('analyze')).toBeDisabled();
  await page.getByTestId('photo').setInputFiles(path.join(FIX, 'leak_room204.jpg'));
  await expect(page.getByTestId('analyze')).toBeEnabled();
  await expect(page.getByTestId('photo-needed')).toBeHidden();

  await report(page, 2, 204, 'Water is dripping from the ceiling near the windows, tiles are stained and there is a bucket on the floor.', 'leak_room204.jpg');
  // Staff confirm the trade: water through a classroom ceiling is Roofing (Grok may draft Plumbing).
  await page.getByTestId('f-cat').selectOption('Roofing');
  const desc = await page.getByTestId('f-desc').inputValue();
  expect(desc).toMatch(/Observed:/); expect(desc).toMatch(/Suspected cause \(UNVERIFIED\):/);
  await page.getByTestId('f-desc').fill(desc + ' Reported by Ms. Rivera (edited by staff).');
  await shot(page, '01-report-grok-review');
  S.leak = await submitAndGetWO(page);
  await expect(page.getByTestId('room-open-wos')).toContainText(S.leak);
  await expect(page.getByTestId('room-open-wos')).not.toContainText('No open work orders');
  // Status is a word + icon, not a dot: one open job reads "Open".
  await expect(page.getByTestId('room-204').getByTestId('room-badge')).toHaveText('Open');
  await expect(page.getByTestId('room-204')).toHaveAttribute('aria-label', 'Room 204, 1 open work order');
  await page.reload();
  await page.getByTestId('room-204').click();
  await expect(page.getByTestId('room-panel')).toContainText(S.leak);
  await expect(page.getByTestId('room-204').getByTestId('room-badge')).toHaveText('Open'); // persists after reload
  await page.goto(`/#/wo/${S.leak}`);
  await expect(page.getByTestId('wo-desc')).toContainText('edited by staff');
  await expect(page.locator('[data-testid^=report-]').first()).toContainText("Grok's draft");
});

test('2. Second report of the same leak links to the same work order', async ({ page }) => {
  await report(page, 2, 204, "Ceiling in 204 is leaking again after last night's rain, the brown stain over the windows is bigger.", 'leak_room204.jpg');
  await expect(page.getByTestId('dup-box')).toContainText(`same issue as ${S.leak}`);
  await expect(page.getByTestId(`link-${S.leak}`)).toBeChecked();
  await shot(page, '02-duplicate-detected');
  expect(await submitAndGetWO(page)).toBe(S.leak);
  await expect(page.getByTestId('submit-ok')).toContainText('linked');
  await expect(page.getByTestId('room-open-wos')).toContainText(S.leak);
  await page.goto(`/#/wo/${S.leak}`); await page.reload();
  await expect(page.locator('[data-testid^=report-]')).toHaveCount(2);
});

test('3. Broken light in Room 204 creates a separate work order routed In-House', async ({ page }) => {
  await report(page, 2, 204, 'The light fixture over the back row of desks is out; that part of the room is dark.', 'light_out_room204.jpg');
  await expect(page.getByTestId('dup-box')).toContainText('No matching open work order');
  await expect(page.getByTestId('link-new')).toBeChecked();
  S.light = await submitAndGetWO(page);
  expect(S.light).not.toBe(S.leak);
  await expect(page.getByTestId('room-open-wos')).toContainText(S.leak);
  await expect(page.getByTestId('room-open-wos')).toContainText(S.light);
  // Room 204 now has two open jobs: a count badge ("2 open"), announced as such, and it persists after a reload.
  await expect(page.getByTestId('room-204').getByTestId('room-badge')).toHaveText('2 open');
  await expect(page.getByTestId('room-204')).toHaveAttribute('aria-label', 'Room 204, 2 open work orders');
  await shot(page, '03b-room-204-count-badge', page.getByTestId('floor-map'));
  await page.reload();
  await page.getByTestId('room-204').click();
  await expect(page.getByTestId('room-204').getByTestId('room-badge')).toHaveText('2 open');
  await expect(page.getByTestId('room-204').getByTestId('room-badge')).toHaveAttribute('data-count', '2');
  await ensureScoped(page, S.light, 'Single lamp/ballast out in the fixture over the back row; replace lamp and ballast.');
  await page.goto('/#/in-house'); await page.reload();
  await expect(page.getByTestId(`job-${S.light}`)).toBeVisible();
  await expect(page.getByTestId(`job-${S.light}`).getByTestId('route-reason')).not.toBeEmpty();
});

test('4. Unclear job goes to Needs Review with Insufficient data; urgent leak stays visible unpriced', async ({ page }) => {
  await report(page, 3, 313, 'Strange sweet chemical smell in the room since this morning, no idea where it is coming from.', 'leak_room204.jpg');
  S.odor = await submitAndGetWO(page);
  await page.goto('/#/needs-review'); await page.reload();
  const card = page.getByTestId(`job-${S.odor}`);
  await expect(card).toBeVisible();
  await expect(card.getByTestId('insufficient')).toBeVisible();
  await expect(page.locator(`[data-urgent-id="${S.leak}"]`)).toBeVisible();
  await shot(page, '04-needs-review');
});

test('5. Confirmed roof repair goes Outsourced with estimate sources and assumptions', async ({ page }) => {
  await page.goto(`/#/wo/${S.leak}`);
  await page.getByTestId('scope-notes').fill('Roofer inspection confirmed a failed membrane seam and flashing on the flat roof section directly above Room 204 (about 200 sq ft). Section repair needed. Roof access requires a boom lift or scaffold.');
  await page.getByTestId('confirm-scope').click();
  await expect(page.getByTestId('call-mode')).toContainText('Repair quote', { timeout: 120000 });
  await page.reload();
  await expect(page.getByTestId('wo-title')).toBeVisible();
  await expect(page.locator('.tag.os').first()).toBeVisible();
  await expect(page.getByTestId('estimate')).toContainText("Grok's estimate");
  await expect(page.getByTestId('sources').locator('tr')).not.toHaveCount(1);
  await expect(page.getByTestId('assumptions')).toBeVisible();
  await expect(page.getByTestId('estimate-basis')).toContainText(/public benchmark/i);
  await expect(page.getByTestId('benchmarks').locator('a').first()).toHaveAttribute('href', /^https?:\/\//);
  await expect(page.getByTestId('benchmarks')).toContainText('Excludes');
  await expect(page.getByText('ESTIMATES, not quotes')).toBeVisible();
  await expect(page.getByTestId('req-items')).toHaveValue(/access|lift|scaffold/i);
  await shot(page, '05-outsourced-estimate-sources');
  await shot(page, '05b-estimate-card', page.getByTestId('estimate').locator('xpath=..'));
});

test('6. Admin moves a job without losing history', async ({ page }) => {
  await page.goto('/#/needs-review');
  await page.getByTestId(`move-${S.odor}`).selectOption('outsourced');
  await page.locator(`[data-move-reason="${S.odor}"]`).fill('Needs an industrial hygienist / HVAC contractor to diagnose');
  await page.getByTestId(`move-btn-${S.odor}`).click();
  await expect(page.getByTestId(`job-${S.odor}`)).toHaveCount(0);
  await page.goto(`/#/wo/${S.odor}`); await page.reload();
  const hist = page.getByTestId('history');
  await expect(hist.locator('[data-event=created]')).toHaveCount(1);
  await expect(hist.locator('[data-event=routed]')).toHaveCount(1);
  await expect(hist.locator('[data-event=moved]')).toContainText('Needs Review to Outsourced');
  await expect(page.getByTestId('call-mode')).toContainText('Diagnostic');
});

test('7. Approved test number can be called (simulated); unapproved real vendor is blocked', async ({ page }) => {
  // My test number on the unclear (diagnostic) job
  await page.goto(`/#/wo/${S.odor}`);
  await page.getByTestId('phone-number').fill('+1-555-0100');
  await page.getByTestId('phone-mine').check();
  await page.getByTestId('add-phone').click();
  await expect(page.getByTestId('approve-+15550100')).toBeVisible();
  await page.getByTestId('approve-+15550100').check();
  await expect(page.locator('[data-phone="+15550100"] .tag.ok')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('approve-+15550100')).toBeChecked();
  await page.getByTestId('call-+15550100').click();
  await expect(page.getByTestId('dial-number')).toHaveText('+15550100');
  await expect(page.getByTestId('dial-mode')).toContainText('Diagnostic');
  await expect(page.getByTestId('dial-script').locator('li')).not.toHaveCount(0);
  await shot(page, '07a-before-dialing', page.locator('#modal-box'));
  await page.getByTestId('confirm-dial').click();
  await expect(page.getByTestId('quotes')).toBeVisible({ timeout: 120000 });
  await expect(page.getByTestId('call-completed')).toContainText('SIMULATED');

  // Real vendors via live search on the roof job; calling one without approval is blocked
  await page.goto(`/#/wo/${S.leak}`);
  await page.getByTestId('vendor-search').click();
  await expect(page.getByTestId('source-link').first()).toBeVisible({ timeout: 200000 });
  const realRow = page.locator('tr[data-phone]').filter({ has: page.getByTestId('source-link') }).first();
  await realRow.locator('button[data-call]').click();
  await expect(page.locator('#modal-box')).toContainText('NOT approved');
  await page.getByTestId('confirm-dial').click();
  await expect(page.getByTestId('dial-blocked')).toContainText('blocked');
  await shot(page, '07b-unapproved-blocked', page.locator('#modal-box'));
  await page.locator('#close-blocked').click();
  await expect(page.getByTestId('call-blocked')).toBeVisible();
});

async function addApproveCall(page, number, label) {
  const norm = '+' + number.replace(/\D/g, '');
  await page.getByTestId('phone-number').fill(number);
  await page.getByTestId('phone-label').fill(label);
  await page.getByTestId('add-phone').click();
  await expect(page.getByTestId(`approve-${norm}`)).toBeVisible();
  await page.getByTestId(`approve-${norm}`).check();
  await expect(page.locator(`[data-phone="${norm}"] .tag.ok`)).toBeVisible();
  await page.getByTestId(`call-${norm}`).click();
  await expect(page.getByTestId('dial-mode')).toContainText('Repair quote');
  await page.getByTestId('confirm-dial').click();
  await expect(page.locator('#modal')).toBeHidden({ timeout: 120000 });
}

test('7c. Suggested Boston vendors are labeled unverified/not called; in-house comparison job is reported', async ({ page }) => {
  await page.goto(`/#/wo/${S.leak}`);
  await page.getByTestId('seed-vendors').click();
  await expect(page.getByTestId('unverified-tag').first()).toBeVisible();
  await expect(page.getByTestId('unverified-tag').first()).toContainText('Unverified, not called');
  const seedRow = page.locator('tr[data-phone]').filter({ has: page.getByTestId('unverified-tag') }).first();
  await expect(seedRow.locator('input[type=checkbox]')).not.toBeChecked();
  await shot(page, '07c-seed-vendors-unverified', page.getByTestId('phones'));
  await report(page, 2, 208, 'Six fluorescent fixtures in the corridor outside room 208 are out; the whole corridor is dark.', 'light_out_room204.jpg');
  S.cmp = await submitAndGetWO(page);
  await ensureScoped(page, S.cmp, 'Replace lamps and failed ballasts on six corridor fixtures.');
  await page.goto('/#/in-house'); await page.reload();
  await expect(page.getByTestId(`job-${S.cmp}`)).toBeVisible();
});

test('8. $3,000 vs $4,500 quotes: scope difference flagged; selecting $4,500 updates shared ranking on both pages', async ({ page }) => {
  // Pin the in-house comparison job's cost (admin-entered, labeled) between the roof job's two cost bases so the swap is deterministic.
  const rk0 = await (await page.request.get('/api/ranking')).json();
  const roof0 = rk0.ranked.find(r => r.id === S.leak), cmp0 = [...rk0.ranked, ...rk0.unranked].find(r => r.id === S.cmp);
  const P = roof0.per_1k, Q = roof0.impact.score / 4.5;
  expect(Math.abs(P - Q) / Q, `roof midpoint $${roof0.cost.cost} too close to $4,500`).toBeGreaterThan(0.05);
  const amount = Math.round(cmp0.impact.score / ((P + Q) / 2) * 1000);
  await page.goto(`/#/wo/${S.cmp}`);
  await page.getByTestId('cost-ov').fill(String(amount));
  await page.getByTestId('cost-ov-reason').fill("DEMO: admin-entered internal cost for 6 fixtures (chosen to sit between the roof job's two cost bases)");
  await page.getByTestId('set-cost').click();
  await expect(page.getByTestId('cost-override-note')).toContainText('Grok\'s estimate above is kept');
  S.roofFirst = P > Q ? 'above' : 'below';
  await page.goto('/#/outsourced'); await page.reload();
  S.before = await overallRanks(page);
  expect(S.before[S.leak]).toBeTruthy(); expect(S.before[S.light]).toBeTruthy(); expect(S.before[S.cmp]).toBeTruthy();
  await shot(page, '08a-outsourced-ranking-before');
  await page.goto(`/#/wo/${S.leak}`);
  await addApproveCall(page, '+1-555-0101', 'Vendor A');
  await addApproveCall(page, '+1-555-0102', 'Vendor B');
  await page.reload();
  await expect(page.getByTestId('scope-flag')).toContainText('EXCLUDES required item');
  await expect(page.locator('tr[data-quote="3000"]')).toContainText('excludes');
  await shot(page, '08b-quote-scope-difference', page.getByTestId('quotes-card'));
  await page.getByTestId('select-quote-4500').click();
  await expect(page.getByTestId('selected-quote')).toContainText('$4,500');
  await page.reload();
  await expect(page.getByTestId('selected-quote')).toContainText("Grok's original estimate");
  await expect(page.getByTestId('estimate')).toContainText("Grok's estimate");
  await shot(page, '08c-selected-quote-estimate-kept', page.getByTestId('estimate').locator('xpath=..'));
  await page.goto('/#/in-house'); await page.reload();
  const ih = await overallRanks(page);
  await page.goto('/#/outsourced'); await page.reload();
  const os = await overallRanks(page);
  expect(ih).toEqual(os);
  console.log('ranks before', S.before, 'after', os);
  expect(Math.sign(S.before[S.leak] - S.before[S.cmp])).not.toBe(Math.sign(os[S.leak] - os[S.cmp])); // roof job and in-house comparison swap order
  expect(os[S.leak]).not.toBe(S.before[S.leak]);
  await expect(page.getByTestId(`job-${S.leak}`).getByTestId('rank-why')).toContainText('Selected quote');
  await shot(page, '08d-outsourced-ranking-after');
  await page.goto('/#/in-house');
  await expect(page.getByTestId(`job-${S.cmp}`).getByTestId('overall-rank')).toHaveText(`#${os[S.cmp]}`);
  await expect(page.getByTestId(`job-${S.cmp}`).getByTestId('rank-why')).toContainText('cost override');
  await shot(page, '08e-inhouse-ranking-after');
});

test('9. Admin priority override changes the shared ranking and persists', async ({ page }) => {
  await page.goto('/#/outsourced');
  await page.getByTestId(`prio-${S.leak}`).selectOption('critical');
  await page.locator(`[data-prio-reason="${S.leak}"]`).fill('Heavy rain forecast; classroom closed');
  await page.getByTestId(`prio-btn-${S.leak}`).click();
  await expect(page.getByTestId(`job-${S.leak}`).getByTestId('overall-rank')).toHaveText('#1');
  await page.goto('/#/in-house'); await page.reload();
  expect((await overallRanks(page))[S.leak]).toBe(1);
  await expect(page.getByTestId(`job-${S.light}`).getByTestId('rank-why')).toContainText(`Below #1 ${S.leak}`);
  await shot(page, '09-priority-override');
});
