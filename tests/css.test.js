// Static checks on public/styles.css: contrast of the design tokens (computed, not eyeballed) and mobile rules.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const css = fs.readFileSync(path.join(__dirname, '..', 'public', 'styles.css'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8');
const token = n => { const m = css.match(new RegExp(`--${n}:\\s*(#[0-9a-fA-F]{6})`)); assert.ok(m, `token --${n} missing`); return m[1]; };
const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(x => x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

test('muted text is >= 4.5:1 on every surface it sits on', () => {
  assert.match(css, /\.muted\{color:var\(--text-muted\)/);
  const surfaces = [token('bg'), token('raised'), token('sunken'), token('primary-soft'), token('emergency-bg'), token('high-bg'), token('normal-bg'), token('low-bg'), token('ok-bg'), token('outsourced-bg')];
  const worst = Math.min(...surfaces.map(s => ratio(token('text-muted'), s)));
  assert.ok(worst >= 4.5, `worst muted ratio ${worst.toFixed(2)}`);
});

test('urgency, team and status colors are >= 4.5:1 on their own backgrounds', () => {
  for (const c of ['emergency', 'high', 'normal', 'low', 'ok', 'outsourced']) assert.ok(ratio(token(c), token(c + '-bg')) >= 4.5, c);
  assert.ok(ratio(token('inhouse'), token('inhouse-bg')) >= 4.5, 'inhouse');
  assert.ok(ratio(token('primary'), token('primary-soft')) >= 4.5, 'primary on soft');
});

test('urgency uses warm hues and teams use cool hues (color roles stay distinct)', () => {
  const hue = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255); const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (!d) return 0; const x = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return (x * 60 + 360) % 360; };
  for (const c of ['emergency', 'high']) { const h = hue(token(c)); assert.ok(h < 45 || h > 340, `${c} hue ${h}`); }
  for (const c of ['inhouse', 'outsourced', 'primary']) { const h = hue(token(c)); assert.ok(h > 150 && h < 260, `${c} hue ${h}`); }
});

test('control borders are >= 3:1 against page and card backgrounds', () => {
  assert.ok(ratio(token('border-control'), token('bg')) >= 3, 'on page bg');
  assert.ok(ratio(token('border-control'), token('raised')) >= 3, 'on white');
  assert.match(css, /input\[type=text\][^{]*\{[^}]*border:1px solid var\(--border-control\)/);
  assert.match(css, /\.room\{[^}]*border:1px solid var\(--border-control\)/);
});

test('primary button text and focus ring meet contrast', () => {
  assert.ok(ratio(token('on-primary'), token('primary')) >= 4.5);
  assert.ok(ratio(token('focus'), token('bg')) >= 3);
});

test('mobile rules: 16px form controls, dvh modal, hover only on hover devices, 44px touch targets', () => {
  assert.match(css, /input\[type=text\][^{]*\{[^}]*font-size:16px/);
  assert.match(css, /\.modal-box\{[^}]*max-height:88dvh/);
  assert.doesNotMatch(css, /[^d]vh\b/);
  const outside = css.replace(/@media \(hover:hover\)\{[^@]*?\}\}/g, '');
  assert.doesNotMatch(outside, /:hover/, 'every :hover rule is inside @media (hover:hover)');
  assert.match(css, /@media \(pointer:coarse\),\(max-width:600px\)\{button,\.btn\{min-height:44px\}/);
  assert.match(css, /\.topbar nav a\{[^}]*white-space:nowrap/);
  assert.match(css, /env\(safe-area-inset-bottom\)/);
});

test('no reset control in the UI; no Demo tab; toasts use an aria-live region', () => {
  assert.doesNotMatch(html, /reset/i);
  assert.doesNotMatch(app, /admin\/reset|api\/demo/);
  assert.doesNotMatch(html, /href="#\/demo"/);
  assert.match(html, /href="#\/admin"/); assert.doesNotMatch(html, /href="#\/(in-house|outsourced)"/);
  assert.match(app, /#\/admin\/in-house/); assert.match(app, /#\/admin\/outsourced/);
  assert.match(html, /id="toasts"[^>]*aria-live="polite"/);
});

test('call button text is >= 4.5:1 on the Outsourced color', () => {
  assert.ok(ratio('#ffffff', token('outsourced')) >= 4.5);
});

test('photo input opens the camera on phones', () => {
  assert.match(app, /type="file" id="photo" accept="image\/\*" capture="environment"/);
});
