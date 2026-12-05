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
// Every background that muted text sits on in this app.
const SURFACES = ['#f4f6fa', '#ffffff', '#fafbfd', '#f5f7fb', '#f7f8fb', '#eef1f7', '#f2f4f9', '#fff9e8', '#f2efff', '#fff0f0', '#effaf3', '#e6eaf2'];

test('muted text token is >= 4.5:1 on every surface (was 4.40:1)', () => {
  assert.match(css, /\.muted\{color:var\(--text-muted\)/);
  const worst = Math.min(...SURFACES.map(s => ratio(token('text-muted'), s)));
  assert.ok(worst >= 4.5, `worst muted ratio ${worst.toFixed(2)}`);
  assert.ok(ratio(token('text-muted'), token('bg')) >= 5.3);
});

test('control borders are >= 3:1 against the page and card backgrounds (was 1.63:1)', () => {
  assert.ok(ratio(token('border-control'), token('bg')) >= 3, 'on page bg');
  assert.ok(ratio(token('border-control'), '#ffffff') >= 3, 'on white');
  assert.match(css, /input\[type=text\][^{]*\{[^}]*border:1px solid var\(--border-control\)/);
  assert.match(css, /\.room\{[^}]*border:1px solid var\(--border-control\)/);
  assert.doesNotMatch(css, /#c5cbd8;border-radius/); // old input border
});

test('primary button text and focus ring tokens meet contrast', () => {
  assert.ok(ratio(token('on-primary'), token('primary')) >= 4.5);
  assert.ok(ratio(token('focus'), token('bg')) >= 3);
});

test('mobile rules: 16px form controls, dvh modal, hover only on hover devices, 44px touch targets', () => {
  assert.match(css, /input\[type=text\][^{]*\{[^}]*font-size:16px/);
  assert.match(css, /\.modal-box\{[^}]*max-height:88dvh/);
  assert.doesNotMatch(css, /[^d]vh\b/);
  const outside = css.replace(/@media \(hover:hover\)\{[^}]*\{[^}]*\}\}/g, '');
  assert.doesNotMatch(outside, /:hover/, 'every :hover rule is inside @media (hover:hover)');
  assert.match(css, /@media \(hover:hover\)\{\.room:hover/);
  assert.match(css, /@media \(pointer:coarse\),\(max-width:600px\)\{[^@]*button,\.btn\{min-height:44px\}/);
  assert.match(css, /\.topbar nav a\{[^}]*white-space:nowrap/);
});

test('no reset control exists anywhere in the shipped UI source; toasts use an aria-live region', () => {
  assert.doesNotMatch(html, /reset/i);
  assert.doesNotMatch(app, /reset-btn|Reset demo|admin\/reset/);
  assert.match(html, /id="toasts"[^>]*aria-live="polite"/);
});
