#!/usr/bin/env node
// Screenshots for the Phase 1 UX review. Starts its own server on a temp DB, loads the demo scenario (live Grok),
// then captures the screens into $OUT (default /workspace/ux-review/phase1-shots). Does not touch :3000.
const path = require('path');
const fs = require('fs');
const { spawnSync } = require('child_process');
const { chromium } = require('@playwright/test');
const { startServer, stop } = require('../tests/helpers');

const OUT = process.env.OUT || '/workspace/ux-review/phase1-shots';
const FIX = path.join(__dirname, '..', 'tests', 'fixtures');
fs.mkdirSync(OUT, { recursive: true });
const PORT = 3920;

(async () => {
  const srv = await startServer(PORT);
  try {
    const demo = spawnSync(process.execPath, [path.join(__dirname, 'demo.js')], { env: { ...process.env, BASE_URL: srv.base }, encoding: 'utf8' });
    if (demo.status !== 0) throw new Error('demo failed: ' + demo.stdout + demo.stderr);
    const b = await chromium.launch();
    const desk = await (await b.newContext({ viewport: { width: 1360, height: 900 } })).newPage();
    const mob = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
    const shot = (p, name, opt = {}) => p.screenshot({ path: path.join(OUT, name + '.png'), ...opt });
    const open = async (p, hash) => { await p.goto(srv.base + '/' + hash); await p.waitForTimeout(900); };

    // Staff report screen, Room 204 selected (two open jobs, photo step marked required)
    for (const [p, tag] of [[mob, 'mobile-390'], [desk, 'desktop']]) {
      await open(p, '#/report');
      await p.getByTestId('floor-2').click(); await p.getByTestId('room-204').click();
      await p.getByTestId('room-panel').waitFor();
      await p.waitForTimeout(400);
      await shot(p, `staff-report-${tag}`, { fullPage: true });
      await shot(p, `map-room-204-count-badge-${tag}`, { clip: await p.getByTestId('floor-map').boundingBox().then(bb => ({ x: Math.max(0, bb.x - 8), y: bb.y - 8, width: Math.min(bb.width + 16, p === mob ? 390 : 1360), height: bb.height + 16 })) });
    }
    // Inline field errors: admin scope (desktop) and report description (mobile)
    await open(desk, '#/wo/WO-0003');
    await desk.getByTestId('confirm-scope').click();
    await desk.getByTestId('error-scope-notes').waitFor();
    await shot(desk, 'inline-error-scope-desktop', { clip: await desk.getByTestId('scope-notes').boundingBox().then(bb => ({ x: Math.max(0, bb.x - 24), y: bb.y - 90, width: Math.min(bb.width + 48, 900), height: bb.height + 170 })) });
    await open(mob, '#/report');
    await mob.getByTestId('floor-2').click(); await mob.getByTestId('room-225').click();
    await mob.getByTestId('room-panel').waitFor();
    await mob.getByTestId('photo').setInputFiles(path.join(FIX, 'light_out_room204.jpg'));
    await mob.getByTestId('note').fill('Door to the supply closet does not latch.');
    await mob.getByTestId('analyze').click();
    await mob.getByTestId('f-desc').waitFor({ timeout: 120000 });
    await mob.getByTestId('f-desc').fill('');
    await mob.getByTestId('submit-report').click();
    await mob.getByTestId('error-f-desc').waitFor();
    await mob.getByTestId('f-desc').scrollIntoViewIfNeeded();
    await shot(mob, 'inline-error-report-mobile-390');
    // 404
    await open(desk, '#/not-a-page'); await shot(desk, '404-desktop');
    await open(mob, '#/not-a-page'); await shot(mob, '404-mobile-390');
    // Admin pages
    await open(desk, '#/in-house'); await shot(desk, 'in-house-desktop', { fullPage: true });
    await open(desk, '#/outsourced'); await shot(desk, 'outsourced-desktop', { fullPage: true });
    await open(mob, '#/in-house'); await shot(mob, 'in-house-mobile-390');
    await open(mob, '#/outsourced');
    // Toast on mobile (priority update confirmation), inside the viewport
    await mob.locator('[data-prio-btn]').first().tap();
    await mob.getByTestId('toast').waitFor();
    await shot(mob, 'toast-mobile-390');
    await b.close();
    console.log('screenshots in', OUT, fs.readdirSync(OUT).join(', '));
  } finally { await stop(srv); }
})().catch(e => { console.error(e); process.exit(1); });
