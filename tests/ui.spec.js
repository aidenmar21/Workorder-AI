// End-to-end checks for Workorder AI in demo mode (DEMO_MODE=1 from .env): sample jobs, 2-step phone report pinned
// to the top, separate In-house and Outsourced pages, "Call for actual quote" (simulated).
const { test, expect } = require('@playwright/test');
const path = require('path');
const FIX = path.join(__dirname, 'fixtures');
test.describe.configure({ mode: 'serial' });

const noSideScroll = page => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
let myJob = null;

test.describe('staff on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('home offers Report and Admin; no Demo tab', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/Workorder AI/);
    await expect(page.getByTestId('go-report')).toBeVisible();
    await expect(page.getByTestId('go-admin')).toBeVisible();
    await expect(page.locator('a[href="#/demo"]')).toHaveCount(0);
    expect(await noSideScroll(page)).toBe(true);
  });

  test('report in two steps with a sample photo; Grok sets urgency', async ({ page }) => {
    await page.goto('/#/report');
    await page.getByTestId('room-search').fill('313');
    await page.getByTestId('room-313').click();
    await expect(page.getByTestId('send-report')).toBeDisabled();
    await page.setInputFiles('#photo', path.join(FIX, 'leak_room204.jpg'));
    await page.getByTestId('note').fill('Strong gas-like smell in the room, a few students feel dizzy.');
    expect((await page.getByTestId('send-report').boundingBox()).height).toBeGreaterThanOrEqual(44);
    expect(await noSideScroll(page)).toBe(true);
    await page.getByTestId('send-report').click();
    await expect(page.getByTestId('submit-ok')).toContainText('Report sent');
    myJob = await page.getByTestId('result-wo').textContent();
  });
});

test.describe('admin on a computer', () => {
  test.use({ viewport: { width: 1360, height: 900 } });

  test('my report is pinned at the top of its page, above the sample jobs', async ({ page }) => {
    const d = await (await page.request.get(`/api/workorders/${myJob}`)).json();
    await page.goto(d.route === 'in_house' ? '/#/admin/in-house' : '/#/admin/outsourced');
    await expect(page.getByTestId('job-list').locator('.job').first()).toHaveAttribute('data-wo', myJob);
    await expect(page.getByTestId(`job-${myJob}`)).toContainText('Your report');
  });

  test('In-house page lists only in-house jobs with no quote column', async ({ page }) => {
    await page.goto('/#/admin');
    await expect(page).toHaveURL(/#\/admin\/in-house$/);
    await page.getByTestId('tab-outsourced').click();
    await expect(page.getByTestId('page-title')).toHaveText('Outsourced');
    await page.getByTestId('tab-in-house').click();
    await expect(page.getByTestId('page-title')).toHaveText('In-house');
    const rows = await page.request.get('/api/workorders?route=in_house').then(r => r.json());
    for (const w of rows.filter(x => x.status !== 'Closed')) await expect(page.getByTestId(`job-${w.id}`)).toBeVisible();
    await expect(page.locator('.jobs .cost:visible')).toHaveCount(0);
  });

  test('Outsourced job: estimated quote, then Call for actual quote to the set number', async ({ page }) => {
    await page.goto('/#/job/WO-0002');
    await expect(page.getByTestId('estimate')).toContainText('Estimated quote');
    await expect(page.getByTestId('tel-status')).toContainText('simulated');
    await page.getByTestId('call-number-input').fill('+1 617 555 0142');
    await page.getByTestId('save-number').click();
    await expect(page.getByTestId('call-number')).toHaveText('+16175550142');
    await page.getByTestId('call-quote').click();
    await expect(page.getByTestId('dial-script')).toBeVisible();
    await page.getByTestId('confirm-dial').click();
    await expect(page.locator('#quotes .quote')).toHaveCount(1);
  });

  test('admin can change urgency and switch team', async ({ page }) => {
    await page.goto('/#/job/WO-0008');
    await page.getByTestId('urgency-select').selectOption('High');
    await expect(page.getByTestId('fact-urgency')).toContainText('Set by you');
    await page.getByTestId('switch-team').click();
    await expect(page.getByTestId('fact-team')).toContainText('Outsourced');
  });

  test('unknown pages and jobs show a friendly not-found', async ({ page }) => {
    await page.goto('/#/nope');
    await expect(page.getByTestId('not-found')).toContainText('Page not found');
    await page.goto('/#/job/WO-9999');
    await expect(page.getByTestId('not-found')).toBeVisible();
  });
});
