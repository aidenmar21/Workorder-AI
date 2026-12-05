// Phase 1 UX fixes in a real browser (runs after e2e.spec.js on the same fresh server; creates its own jobs).
const { test, expect } = require('@playwright/test');
const path = require('path');
const fs = require('fs');
const FIX = path.join(__dirname, 'fixtures');
const VAR = process.env.E2E_VAR_DIR || '/tmp/school-facilities-e2e';
const SHOTS = process.env.SHOTS_DIR || '/workspace/school-facilities-shots';
fs.mkdirSync(SHOTS, { recursive: true });

test.describe.configure({ mode: 'serial' });
const S = {};

// Create a work order straight through the API (photo copied into the server's upload dir).
async function createWO(request, room, title, category = 'Carpentry') {
  const photo = `phase1_${room}_${Date.now()}.jpg`;
  fs.copyFileSync(path.join(FIX, 'light_out_room204.jpg'), path.join(VAR, 'uploads', photo));
  const description = `Observed: ${title}.`;
  const r = await request.post('/api/reports', { data: { building_id: 'BPS-049', room, note: title, photo,
    analysis: { title, description, category, urgency: 'Normal', scope_clarity: 'unclear' }, analysis_source: 'fallback',
    final: { title, description, category, urgency: 'Normal' }, link_to: null } });
  expect(r.ok()).toBeTruthy();
  return (await r.json()).work_order.id;
}
const woCount = async request => (await (await request.get('/api/workorders')).json()).length;
async function openReview(page, room, note) {
  await page.goto('/#/report');
  await page.getByTestId('floor-2').click();
  await page.getByTestId(`room-${room}`).click();
  await expect(page.getByTestId('room-panel')).toContainText(`Room ${room}`);
  await page.getByTestId('photo').setInputFiles(path.join(FIX, 'light_out_room204.jpg'));
  await page.getByTestId('note').fill(note);
  await page.getByTestId('analyze').click();
  await expect(page.getByTestId('f-desc')).toBeVisible();
}

test('1. No reset control anywhere in the UI (header, staff, admin, 404), and the server API still answers in dev', async ({ page, request }) => {
  S.wo = await createWO(request, '229', 'Window latch broken');
  for (const hash of ['#/report', '#/in-house', '#/outsourced', '#/needs-review', `#/wo/${S.wo}`, '#/nope', '#/wo/WO-9999']) {
    await page.goto('/' + hash);
    await expect(page.locator('#app')).not.toBeEmpty();
    await expect(page.locator('#reset-btn')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /reset/i })).toHaveCount(0);
    await expect(page.getByText(/reset demo|fresh state/i)).toHaveCount(0);
    await expect(page.locator('footer')).toHaveCount(0);
  }
});

test('2. 404 page: "Page not found" heading and a primary "Back to reports" button; same for a missing work order', async ({ page }) => {
  await page.goto('/#/definitely-not-a-page');
  await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
  await expect(page).toHaveTitle(/Page not found/);
  const back = page.getByRole('link', { name: 'Back to reports' });
  await expect(back).toBeVisible();
  await expect(back).toHaveClass(/btn/);
  await expect(page.getByRole('button')).toHaveCount(0);
  await back.click();
  await expect(page).toHaveURL(/#\/report$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Report a facilities issue' })).toBeVisible();
  await page.goto('/#/wo/WO-9999');
  await expect(page.getByRole('heading', { level: 1, name: 'Work order not found' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to reports' })).toBeVisible();
});

test('3. Inline field errors sit next to the field and keep what was typed (no toast)', async ({ page, request }) => {
  await page.goto(`/#/wo/${S.wo}`);
  // empty scope
  await page.getByTestId('confirm-scope').click();
  const ta = page.getByTestId('scope-notes');
  await expect(ta).toHaveAttribute('aria-invalid', 'true');
  const err = page.getByTestId('error-scope-notes');
  await expect(err).toHaveText(/Describe the confirmed scope/);
  await expect(err).toHaveAttribute('role', 'alert');
  expect(await ta.evaluate(el => el.nextElementSibling.getAttribute('data-testid'))).toBe('error-scope-notes'); // directly under the field
  await expect(page.getByTestId('toast')).toHaveCount(0);
  await page.screenshot({ path: path.join(SHOTS, 'inline-error-scope.png') });
  await ta.fill('typing clears the error');
  await expect(ta).not.toHaveAttribute('aria-invalid', 'true');
  await expect(err).toHaveCount(0);
  // bad phone on an outsourced job: server message shown under the field, typed value kept
  await request.post(`/api/workorders/${S.wo}/move`, { data: { route: 'outsourced', reason: 'phase1 test' } }); // 400 "already there" is fine
  await page.reload();
  await page.getByTestId('phone-number').fill('abc');
  await page.getByTestId('phone-label').fill('Typed label stays');
  await page.getByTestId('add-phone').click();
  await expect(page.getByTestId('error-phone-number')).toContainText('country code');
  await expect(page.getByTestId('phone-number')).toHaveValue('abc');
  await expect(page.getByTestId('phone-label')).toHaveValue('Typed label stays');
  await expect(page.getByTestId('phone-number')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByTestId('toast')).toHaveCount(0);
  // bad cost
  await page.getByTestId('cost-ov').fill('1,8oo');
  await page.getByTestId('set-cost').click();
  await expect(page.getByTestId('error-cost-ov')).toContainText('above $0');
  await expect(page.getByTestId('cost-ov')).toHaveValue('1,8oo');
});

test('4. Review form: an empty description is an inline error, typed values stay, and a failed request keeps the form and retries safely', async ({ page, request }) => {
  const before = await woCount(request);
  await openReview(page, '231', 'Cabinet door hanging off its hinge in the back of the room.');
  await page.getByTestId('f-cat').selectOption('Carpentry');
  const desc = await page.getByTestId('f-desc').inputValue();
  await page.getByTestId('f-desc').fill('   ');
  await page.getByTestId('submit-report').click();
  await expect(page.getByTestId('error-f-desc')).toContainText('Add a short description');
  await expect(page.getByTestId('f-cat')).toHaveValue('Carpentry');
  await page.getByTestId('f-desc').fill(desc + ' Edited by staff.');
  // First attempt: the network drops. Error is inline, nothing typed is lost, button is usable again.
  const keys = [];
  let failNext = true;
  await page.route('**/api/reports', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    keys.push(route.request().headers()['idempotency-key']);
    if (failNext) { failNext = false; return route.abort('connectionfailed'); }
    return route.continue();
  });
  await page.getByTestId('submit-report').click();
  await expect(page.getByTestId('error-submit-report')).toContainText("Couldn't reach the server");
  await expect(page.getByTestId('f-desc')).toHaveValue(desc + ' Edited by staff.');
  await expect(page.getByTestId('submit-report')).toBeEnabled();
  // Retry: same Idempotency-Key as the failed attempt, and exactly one work order results.
  await page.getByTestId('submit-report').click();
  await expect(page.getByTestId('submit-ok')).toBeVisible();
  expect(keys.length).toBe(2);
  expect(keys[0]).toBeTruthy();
  expect(keys[1]).toBe(keys[0]);
  expect(await woCount(request)).toBe(before + 1);
  await page.unroute('**/api/reports');
});

test('5. Double tap on Submit sends one request and creates one work order; UI disables while in flight; persists after reload', async ({ page, request }) => {
  const before = await woCount(request);
  await openReview(page, '234', 'Whiteboard fell off the wall and the mounting bracket is bent.');
  await page.getByTestId('f-cat').selectOption('Carpentry');
  let posts = 0;
  await page.route('**/api/reports', async route => {
    if (route.request().method() === 'POST') { posts++; await new Promise(r => setTimeout(r, 1200)); }
    return route.continue();
  });
  const btn = page.getByTestId('submit-report');
  await btn.dblclick();
  await expect(btn).toBeDisabled();
  await expect(btn).toHaveAttribute('aria-busy', 'true');
  await expect(page.getByTestId('submit-ok')).toBeVisible();
  expect(posts).toBe(1);
  expect(await woCount(request)).toBe(before + 1);
  await page.unroute('**/api/reports');
  await page.reload();
  await page.getByTestId('floor-2').click();
  await page.getByTestId('room-234').click();
  await expect(page.getByTestId('room-234').getByTestId('room-badge')).toHaveText('Open');
  await expect(page.getByTestId('room-open-wos')).toContainText('WO-');
  expect(await woCount(request)).toBe(before + 1);
});

test('6. Client keys: two identical overlapping POSTs from the page share an Idempotency-Key, so the server creates one work order', async ({ page, request }) => {
  await page.goto('/#/report');
  const photo = `phase1_dup_${Date.now()}.jpg`;
  fs.copyFileSync(path.join(FIX, 'light_out_room204.jpg'), path.join(VAR, 'uploads', photo));
  const before = await woCount(request);
  const ids = await page.evaluate(async photo => {
    const body = { building_id: 'BPS-049', room: '236', note: 'dup', photo, analysis: { title: 'Dup', description: 'Observed: dup.', category: 'Carpentry', scope_clarity: 'unclear' }, analysis_source: 'fallback',
      final: { title: 'Dup', description: 'Observed: dup.', category: 'Carpentry', urgency: 'Normal' }, link_to: null };
    const rs = await Promise.all([api('POST', '/api/reports', body), api('POST', '/api/reports', body)]);
    return rs.map(r => r.work_order.id);
  }, photo);
  expect(ids[0]).toBe(ids[1]);
  expect(await woCount(request)).toBe(before + 1);
});

test('7. Vendor/approval buttons disable while in flight: double click on "Add" number sends one request', async ({ page, request }) => {
  await page.goto(`/#/wo/${S.wo}`);
  await page.reload();
  let posts = 0;
  await page.route('**/phones', async route => {
    if (route.request().method() === 'POST') { posts++; await new Promise(r => setTimeout(r, 1000)); }
    return route.continue();
  });
  await page.getByTestId('phone-number').fill('+1 617 555 0177');
  await page.getByTestId('add-phone').dblclick();
  await expect(page.getByTestId('approve-+16175550177')).toBeVisible();
  expect(posts).toBe(1);
  await expect(page.getByTestId('error-phone-number')).toHaveCount(0);
  await expect(page.locator('tr', { hasText: '+16175550177' })).toHaveCount(1);
  await page.unroute('**/phones');
  // approving: the checkbox is disabled while the request is in flight
  await page.getByTestId('approve-+16175550177').check();
  await expect(page.locator('tr', { hasText: '+16175550177' }).getByText('Approved')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('approve-+16175550177')).toBeChecked();
});

test('8. Toasts: one aria-live region, cleared when the route changes', async ({ page }) => {
  await page.goto('/#/outsourced');
  const region = page.locator('#toasts');
  await expect(region).toHaveAttribute('role', 'status');
  await expect(region).toHaveAttribute('aria-live', 'polite');
  await page.locator('[data-prio-btn]').first().click();
  await expect(region.getByTestId('toast')).toContainText('Priority updated');
  await page.getByRole('link', { name: 'Admin · In-House' }).click();
  await expect(page.getByTestId('toast')).toHaveCount(0);
  await expect(page.getByTestId('page-title')).toHaveText('In-House');
});

test.describe('mobile staff (390px, touch)', () => {
  test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });

  test('9. Report screen: 16px controls, no sideways scroll, nav links not split mid-word, 44px touch targets, photo reads as required', async ({ page }) => {
    await page.goto('/#/report');
    await page.getByTestId('floor-2').tap();
    await page.getByTestId('room-204').tap();
    const m = await page.evaluate(() => {
      const fs = [...document.querySelectorAll('input[type=text],input[type=tel],textarea,select')].map(e => parseFloat(getComputedStyle(e).fontSize));
      const nav = [...document.querySelectorAll('.topbar nav a')].map(a => { const r = a.getBoundingClientRect(); return { ws: getComputedStyle(a).whiteSpace, h: r.height, lines: a.getClientRects().length, right: r.right }; });
      const h = sel => { const e = document.querySelector(sel); return e ? e.getBoundingClientRect().height : null; };
      return { fs, nav, scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth, analyze: h('#analyze'), floorTab: h('[data-floor]'), room: h('.room'), req: !!document.querySelector('label[for=photo] .req-tag') };
    });
    expect(m.fs.length).toBeGreaterThan(1);
    for (const f of m.fs) expect(f).toBeGreaterThanOrEqual(16);
    expect(m.scrollW).toBeLessThanOrEqual(390); expect(m.innerW).toBe(390); // the page itself never scrolls sideways (innerWidth would grow if it did)
    for (const n of m.nav) { expect(n.ws).toBe('nowrap'); expect(n.lines).toBe(1); expect(n.right).toBeLessThanOrEqual(m.innerW); }
    expect(m.analyze).toBeGreaterThanOrEqual(44); expect(m.floorTab).toBeGreaterThanOrEqual(44); expect(m.room).toBeGreaterThanOrEqual(44);
    expect(m.req).toBe(true);
    await expect(page.getByTestId('photo-needed')).toHaveText('Add a photo to continue');
    await expect(page.getByTestId('analyze')).toBeDisabled();
  });

  test('10. Admin page on a phone: small buttons are 44px tall; toast stays inside the viewport', async ({ page }) => {
    await page.goto('/#/outsourced');
    const first = page.locator('[data-prio-btn]').first();
    await expect(first).toBeVisible();
    expect(await page.evaluate(() => [window.innerWidth, document.documentElement.scrollWidth])).toEqual([390, 390]);
    const h = await first.evaluate(e => e.getBoundingClientRect().height);
    expect(h).toBeGreaterThanOrEqual(44);
    await first.tap();
    const toast = page.getByTestId('toast').first();
    await expect(toast).toContainText('Priority updated');
    const b = await toast.boundingBox();
    expect(b.x).toBeGreaterThanOrEqual(0); expect(b.x + b.width).toBeLessThanOrEqual(390); expect(b.y + b.height).toBeLessThanOrEqual(844);
    await page.screenshot({ path: path.join(SHOTS, 'mobile-toast.png') });
  });

  test('11. Contrast in the live page: muted text >= 4.5:1 and input borders >= 3:1 (computed styles)', async ({ page }) => {
    await page.goto('/#/report');
    await page.getByTestId('room-204').tap().catch(() => {});
    const r = await page.evaluate(() => {
      const parse = c => c.match(/[\d.]+/g).slice(0, 3).map(Number);
      const lum = ([r, g, b]) => { const f = x => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
      const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
      const bgOf = el => { for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (!/rgba\(0, 0, 0, 0\)|transparent/.test(c)) return parse(c); } return [255, 255, 255]; };
      const out = { muted: [], border: [] };
      for (const el of document.querySelectorAll('#app .muted')) out.muted.push(ratio(parse(getComputedStyle(el).color), bgOf(el)));
      for (const el of document.querySelectorAll('#app input[type=text],#app textarea,#app select,#app .room')) {
        const cs = getComputedStyle(el); out.border.push(ratio(parse(cs.borderTopColor), bgOf(el.parentElement)));
      }
      return out;
    });
    expect(r.muted.length).toBeGreaterThan(0);
    expect(Math.min(...r.muted)).toBeGreaterThanOrEqual(4.5);
    expect(r.border.length).toBeGreaterThan(0);
    expect(Math.min(...r.border)).toBeGreaterThanOrEqual(3);
  });
});
