/* Workorder AI (vanilla JS, hash routes).
   #/                 home: pick a role
   #/report           staff, phone-first: 1 room → 2 photo + note → sent (Grok does the rest)
   #/admin/in-house   admin tab: jobs the district's own team fixes (no quotes), most urgent first
   #/admin/outsourced admin tab: contractor jobs with estimated quotes and "Call for actual quote"
   #/job/<id>         one job: Urgency · Who fixes it · Cost, then quotes (outsourced), reports, more options
   Demo mode is a server setting (DEMO_MODE in .env): sample jobs, sample photos, your reports pinned on top. */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => n == null ? '—' : '$' + Math.round(n).toLocaleString();
const kmoney = n => n == null ? '—' : n >= 1000 ? '$' + (n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, '') + 'k' : '$' + Math.round(n);
const TEAM = { in_house: 'In-house', outsourced: 'Outsourced', needs_review: 'Not sorted' };
const URGS = ['Emergency', 'High', 'Normal', 'Low'];
const URG_NEXT = { Emergency: 'Act today', High: 'Within 1–2 school days', Normal: 'Within 1–2 weeks', Low: 'When convenient' };
const CATS = ['HVAC', 'Plumbing', 'Electrical', 'Carpentry', 'Roofing', 'Grounds', 'Life safety', 'Elevator', 'Other'];
const SAMPLES = {
  leak: { label: 'Sample leak photo', note: 'Water is dripping from the ceiling near the windows. Tiles are stained and there is a bucket on the floor.' },
  light: { label: 'Sample light-out photo', note: 'The light over the back row of desks is out, that part of the room is dark.' },
};
const ICON = {
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>',
  camera: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8.5A1.5 1.5 0 0 1 4.5 7h2.3l1.4-2h7.6l1.4 2h2.3A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/></svg>',
  desk: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M10 8.5l5 3.5-5 3.5z"/></svg>',
};
let STATUS = null;
const EMBED = window.self !== window.top;
const demoOn = () => !!STATUS?.demo?.on;
const PAGE_OF = r => r === 'in_house' ? 'in-house' : 'outsourced';
const isPinned = w => w.priority_override === 'critical' && /^Your report/.test(w.override_reason || '');
const fromSample = src => src === 'sample';

// ---------------- API (with idempotency keys) ----------------
// Every POST carries an Idempotency-Key. Identical requests that overlap (a double tap) or that are retried after a
// network failure reuse the key, so the server runs the action once. The key is dropped once a response arrives.
const pendingKeys = new Map();
function newKey() {
  const b = crypto.getRandomValues(new Uint8Array(16)); // works on plain http (randomUUID needs a secure context)
  return 'ui-' + [...b].map(x => x.toString(16).padStart(2, '0')).join('');
}
async function api(method, path, body, isForm) {
  const opt = { method, headers: {} };
  if (body && !isForm) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
  if (isForm) opt.body = body;
  let fp = null;
  if (method === 'POST' && !isForm) {
    fp = path + ' ' + JSON.stringify(body || {});
    const k = pendingKeys.get(fp);
    if (!k || Date.now() - k.ts > 60000) pendingKeys.set(fp, { key: newKey(), ts: Date.now() });
    opt.headers['Idempotency-Key'] = pendingKeys.get(fp).key;
  }
  const r = await fetch(path, opt); // a network failure throws here and keeps the key, so a retry is safe
  if (fp) pendingKeys.delete(fp);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || r.statusText); e.status = r.status; e.body = j; throw e; }
  return j;
}

// ---------------- feedback: toasts, inline errors, busy buttons, modal ----------------
function toast(msg, err) {
  const t = document.createElement('div'); t.className = 'toast' + (err ? ' err' : ''); t.setAttribute('data-testid', 'toast');
  if (err) t.setAttribute('role', 'alert');
  t.textContent = msg; $('#toasts').appendChild(t); setTimeout(() => t.remove(), err ? 7000 : 3500);
}
const clearToasts = () => { $('#toasts').innerHTML = ''; };
const ERR_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5v.01"/></svg>';
const errFor = new WeakMap(); let errSeq = 0;
function clearError(owner) {
  const d = errFor.get(owner); if (d) { d.remove(); errFor.delete(owner); }
  if (owner.removeAttribute) { owner.removeAttribute('aria-invalid'); owner.removeAttribute('aria-describedby'); }
}
function showError(owner, msg, anchor) {
  clearError(owner);
  const d = document.createElement('div'); d.className = 'field-error'; d.setAttribute('role', 'alert');
  d.id = 'err-' + (owner.id || 'e' + (++errSeq)); d.setAttribute('data-testid', 'error-' + (owner.id || owner.getAttribute('data-testid') || 'form'));
  d.innerHTML = ERR_ICON + '<span></span>'; d.lastChild.textContent = msg;
  (anchor || owner).after(d);
  errFor.set(owner, d); return d;
}
function fieldError(el, msg) {
  const d = showError(el, msg); el.setAttribute('aria-invalid', 'true'); el.setAttribute('aria-describedby', d.id);
  el.addEventListener('input', () => clearError(el), { once: true }); if (el.focus) el.focus();
}
class FieldError extends Error { constructor(el, msg) { super(msg); this.fieldEl = el; } }
// One run at a time per button; errors show inline (at opts.field when given, else under the button).
async function busy(btn, fn, opts = {}) {
  if (btn.dataset.inflight) return;
  btn.dataset.inflight = '1';
  const field = typeof opts.field === 'string' ? $(opts.field) : opts.field;
  clearError(btn); if (field) clearError(field);
  const t = btn.innerHTML; btn.disabled = true; btn.setAttribute('aria-busy', 'true');
  btn.innerHTML = '<span class="spinner"></span> ' + (opts.label ? esc(opts.label) : t);
  try { return await fn(); } catch (e) {
    const msg = e.status || e.fieldEl || !(e instanceof TypeError) ? e.message : "Couldn't reach the server. Check your connection and try again. What you entered is still here.";
    const target = e.fieldEl || field;
    if (target) fieldError(target, msg); else showError(btn, msg);
  } finally { if (btn.isConnected) { delete btn.dataset.inflight; btn.removeAttribute('aria-busy'); btn.disabled = false; btn.innerHTML = t; } }
}
function modal(html) { $('#modal-box').innerHTML = html; $('#modal').classList.remove('hidden'); }
function closeModal() { $('#modal').classList.add('hidden'); $('#modal-box').innerHTML = ''; }
function confirmBox(title, text, okLabel) {
  return new Promise(resolve => {
    modal(`<h2>${esc(title)}</h2><p class="muted">${esc(text)}</p><div class="row" style="justify-content:flex-end;margin-top:16px"><button class="secondary" id="cb-no">Cancel</button><button id="cb-yes">${esc(okLabel)}</button></div>`);
    $('#cb-no').onclick = () => { closeModal(); resolve(false); };
    $('#cb-yes').onclick = () => { closeModal(); resolve(true); };
  });
}

// ---------------- small render helpers ----------------
const urgPill = u => `<span class="pill u-${esc(u)}" data-testid="urgency">${esc(u)}</span>`;
const teamPill = r => `<span class="pill team ${esc(r)}">${esc(TEAM[r] || 'Not sorted')}</span>`;
const pill = (text, cls = '') => `<span class="pill plain ${cls}">${esc(text)}</span>`;
const SIM = pill('Simulated', 'grok');
const when = ts => new Date(ts).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const BASIS = { in_house_comparables: 'past district tickets', public_benchmark: 'public price benchmarks', mixed: 'public benchmarks + past tickets' };
const costLabel = (w, e) => e && e.kind === 'diagnostic' ? 'to diagnose' : w.route === 'outsourced' ? 'est. quote' : 'est. cost';
function costCell(w) {
  const rk = w.ranking, e = w.estimate;
  if (w.selected_quote_id && rk?.cost) return `<b>${kmoney(rk.cost.cost)}</b><small>chosen quote</small>`;
  if (w.cost_override > 0) return `<b>${kmoney(w.cost_override)}</b><small>internal cost</small>`;
  if (e && e.status === 'estimated') return `<b>${kmoney(e.low)}–${kmoney(e.high)}</b><small>${costLabel(w, e)}</small>`;
  return '<span class="muted">—</span>';
}

async function loadStatus() {
  try {
    STATUS = await api('GET', '/api/status');
    const g = STATUS.grok;
    $('#status-chips').innerHTML = `<span class="status-dot ${g.configured ? '' : 'warn'}" data-testid="grok-chip" title="${esc(g.model)}">${g.configured ? 'Grok live' : 'Grok offline'}</span>`;
  } catch {}
}
// ---------------- router ----------------
let renderSeq = 0, demoTimer = null;
function notFound(app, title, msg) {
  app.innerHTML = `<div class="notfound" data-testid="not-found"><h1>${esc(title)}</h1><p class="muted">${esc(msg)}</p><a class="btn" href="#/">Go home</a></div>`;
}
async function render() {
  const seq = ++renderSeq;
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const [page = 'home', ...rest] = parts;
  // old links
  if ((page === 'wo' || (page === 'admin' && rest[0] === 'wo')) && (page === 'wo' ? rest[0] : rest[1])) return location.replace(`#/job/${page === 'wo' ? rest[0] : rest[1]}`);
  if (page === 'in-house' || page === 'outsourced') return location.replace(`#/admin/${page}${rest[0] ? '/' + rest[0] : ''}`);
  if (page === 'needs-review' || page === 'demo') return location.replace(page === 'demo' ? '#/' : '#/admin/outsourced');
  if (page === 'admin' && !['in-house', 'outsourced'].includes(rest[0])) return location.replace('#/admin/in-house');
  document.body.dataset.page = page;
  const app = $('#app');
  const titles = { home: 'Home', report: 'Report a problem', admin: rest[0] === 'outsourced' ? 'Admin · Outsourced' : 'Admin · In-house', job: rest[0] };
  document.title = `${titles[page] || 'Not found'} · Workorder AI`;
  $$('[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === (page === 'job' ? 'admin' : page)));
  try {
    if (page === 'home') renderHome(app);
    else if (page === 'report') await renderReport(app, seq);
    else if (page === 'admin') await renderList(app, rest[0], rest[1] === 'done', seq);
    else if (page === 'job' && rest[0]) await renderWO(app, rest[0], seq);
    else notFound(app, 'Page not found', "That page isn't part of Workorder AI.");
  } catch (e) {
    if (seq !== renderSeq) return;
    if (e.status === 404) notFound(app, 'Not found', `We couldn't find ${rest[0] || 'that'}. It may never have existed, or the data was reset.`);
    else app.innerHTML = `<div class="narrow"><div class="notice bad">Something went wrong: ${esc(e.message)}</div><button class="secondary" onclick="render()">Try again</button></div>`;
  }
}
window.addEventListener('hashchange', () => { clearToasts(); closeModal(); render(); });

// ---------------- home ----------------
function renderHome(app) {
  app.innerHTML = `<div class="home">
    <h1>Workorder AI</h1>
    <p class="muted">Snap a photo of a problem. Grok writes the work order, decides how urgent it is, who should fix it, and what it should cost.</p>
    <div class="choices">
      <a class="choice" href="#/report" data-testid="go-report"><span class="ico">${ICON.phone}</span><span><b>Report a problem</b><span class="muted">For school staff. Pick the room, take a photo, done.</span></span><span class="arrow">›</span></a>
      <a class="choice" href="#/admin" data-testid="go-admin"><span class="ico">${ICON.desk}</span><span><b>Admin</b><span class="muted">In-house jobs to fix, and outsourced jobs with quotes. Most urgent first.</span></span><span class="arrow">›</span></a>
    </div>
  </div>`;
}

// ---------------- staff: report a problem ----------------
const RS = { step: 'room', building: 'BPS-049', floor: null, room: null, q: '', photo: null, photoUrl: null, note: '', result: null, map: null, buildings: null };
function setPhoto(file) {
  if (RS.photoUrl) URL.revokeObjectURL(RS.photoUrl);
  RS.photo = file || null; RS.photoUrl = file ? URL.createObjectURL(file) : null;
}
function newReport(keepRoom) {
  setPhoto(null);
  Object.assign(RS, { step: keepRoom ? 'details' : 'room', room: keepRoom ? RS.room : null, q: '', note: '', result: null });
}
async function renderReport(app, seq) {
  const [buildings, map] = await Promise.all([RS.buildings || api('GET', '/api/buildings'), api('GET', `/api/buildings/${RS.building}/map`)]);
  if (seq !== renderSeq) return;
  RS.buildings = buildings; RS.map = map;
  paintReport();
}
function paintReport() {
  ({ room: stepRoom, details: stepDetails, done: stepDone })[RS.step]($('#app'));
  window.scrollTo(0, 0);
}
const progress = n => `<div class="progress" role="progressbar" aria-label="Step ${n} of 2" aria-valuemin="1" aria-valuemax="2" aria-valuenow="${n}">${[1, 2].map(i => `<span class="${i <= n ? 'on' : ''}"></span>`).join('')}</div>`;
function openByRoom() { const o = {}; for (const w of RS.map.open_work_orders) (o[w.room] ||= []).push(w); return o; }
const roomLabel = (r, n) => `Room ${r}${n ? `, ${n} open work order${n === 1 ? '' : 's'}` : ''}`;

function stepRoom(app) {
  const m = RS.map, floors = Object.keys(m.floors);
  if (!RS.floor || !m.floors[RS.floor]) RS.floor = floors.includes('2') ? '2' : floors[0];
  app.innerHTML = `<div class="narrow">
    ${progress(1)}
    <h1>Where's the problem?</h1>
    ${RS.buildings.length > 1 ? `<label for="building">School</label>
    <select id="building" data-testid="building-select">${RS.buildings.map(b => `<option value="${b.id}" ${b.id === RS.building ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select>` : ''}
    <label for="room-q">Room</label>
    <input id="room-q" type="search" inputmode="numeric" autocomplete="off" placeholder="Type a room number, e.g. 204" value="${esc(RS.q)}" data-testid="room-search">
    <div class="seg floors ${RS.q ? 'hidden' : ''}" role="tablist" aria-label="Floor">${floors.map(f => `<button role="tab" data-floor="${f}" aria-selected="${f === RS.floor}" data-testid="floor-${f}">Floor ${f}</button>`).join('')}</div>
    <div class="room-grid" data-testid="floor-map"></div>
  </div>`;
  const paintRooms = () => {
    const open = openByRoom(), q = RS.q.trim();
    const rooms = q ? Object.values(m.floors).flat().filter(r => r.startsWith(q)) : m.floors[RS.floor];
    $('.room-grid').innerHTML = rooms.map(r => {
      const n = (open[r] || []).length;
      return `<button class="room ${n ? 'has-open' : ''}" data-room="${r}" data-testid="room-${r}" aria-label="${roomLabel(r, n)}"><span>${r}</span>${n ? `<small class="room-badge" data-testid="room-badge" data-count="${n}">${n} open</small>` : ''}</button>`;
    }).join('') || `<p class="muted" style="grid-column:1/-1">No room ${esc(q)} on the map.</p>`;
    $('.floors').classList.toggle('hidden', !!q);
    $$('.room').forEach(b => b.onclick = () => { RS.room = b.dataset.room; RS.step = 'details'; paintReport(); });
  };
  paintRooms();
  if ($('#building')) $('#building').onchange = async e => { RS.building = e.target.value; RS.floor = null; RS.q = ''; RS.map = await api('GET', `/api/buildings/${RS.building}/map`); paintReport(); };
  $('#room-q').oninput = e => { RS.q = e.target.value.replace(/\D/g, ''); paintRooms(); };
  $('#room-q').onkeydown = e => { if (e.key === 'Enter') { const only = $$('.room'); if (only.length === 1) only[0].click(); } };
  $$('[data-floor]').forEach(b => b.onclick = () => { RS.floor = b.dataset.floor; $$('[data-floor]').forEach(x => x.setAttribute('aria-selected', x === b)); paintRooms(); });
}

function stepDetails(app) {
  app.innerHTML = `<div class="narrow">
    ${progress(2)}
    <button class="back" id="back">${ICON.back} Room ${esc(RS.room)}</button>
    <h1>What's wrong?</h1>
    <input type="file" id="photo" accept="image/*" capture="environment" class="visually-hidden" data-testid="photo" aria-required="true" aria-describedby="photo-needed">
    <label for="photo" class="photo-drop ${RS.photo ? 'has-photo' : ''}" data-testid="photo-drop">
      ${RS.photoUrl ? `<img src="${RS.photoUrl}" alt="Your photo"><span class="photo-change">Retake</span>`
        : `${ICON.camera}<b>Take a photo</b><span class="muted">of the problem</span>`}
    </label>
    ${demoOn() ? `<div class="sample-photos"><span class="muted">Demo:</span>${Object.entries(SAMPLES).map(([k, s]) => `<button class="chip-btn" data-sample="${k}" data-testid="sample-${k}">${s.label}</button>`).join('')}</div>` : ''}
    <label for="note">Add a note <span class="muted">(optional)</span></label>
    <textarea id="note" rows="3" data-testid="note" placeholder="e.g. Water dripping from the ceiling by the windows">${esc(RS.note)}</textarea>
    <div class="actionbar">
      <div><button class="block" id="send" data-testid="send-report" ${RS.photo ? '' : 'disabled'}>Send report</button>
      <p class="hint center ${RS.photo ? 'hidden' : ''}" id="photo-needed" data-testid="photo-needed">Add a photo to send</p></div>
    </div>
  </div>`;
  $('#back').onclick = () => { RS.step = 'room'; paintReport(); };
  $('#note').oninput = e => { RS.note = e.target.value; };
  $('#photo').onchange = e => { if (e.target.files[0]) { setPhoto(e.target.files[0]); stepDetails(app); } };
  $$('[data-sample]').forEach(b => b.onclick = () => busy(b, async () => {
    const blob = await (await fetch(`/demo/${b.dataset.sample}.jpg`)).blob();
    setPhoto(new File([blob], `${b.dataset.sample}.jpg`, { type: 'image/jpeg' }));
    if (!RS.note.trim()) RS.note = SAMPLES[b.dataset.sample].note;
    stepDetails(app);
  }));
  $('#send').onclick = e => busy(e.currentTarget, async () => {
    if (!RS.photo) throw new FieldError($('#photo'), 'Add a photo to send');
    const fd = new FormData();
    fd.append('building_id', RS.building); fd.append('room', RS.room); fd.append('note', RS.note); fd.append('photo', RS.photo);
    RS.result = await api('POST', '/api/reports/quick', fd, true);
    RS.step = 'done'; paintReport();
    api('GET', `/api/buildings/${RS.building}/map`).then(m => { RS.map = m; }).catch(() => {});
  }, { label: 'Grok is reading your photo…' });
}

function stepDone(app) {
  const res = RS.result, j = res.job;
  app.innerHTML = `<div class="narrow done" data-testid="submit-ok">
    <div class="done-icon">${ICON.check}</div>
    <h1>${res.linked ? 'Already reported, thanks!' : 'Report sent'}</h1>
    <p class="muted">${res.linked ? 'Someone reported this problem already, so your photo was added to it. More reports help the team see it is still happening.' : 'The facilities team has it now.'}</p>
    <div class="card u-${esc(j.urgency)}">
      <b>${esc(j.title)}</b><div class="muted" style="font-size:14px">Room ${esc(j.room)} · job <span data-testid="result-wo">${esc(j.id)}</span></div>
      <div class="next">${urgPill(j.urgency)} <span>${URG_NEXT[j.urgency] || ''}</span></div>
      ${j.urgency_reason ? `<p class="muted" style="margin:8px 0 0;font-size:14px">${esc(j.urgency_reason)}</p>` : ''}
    </div>
    <button class="block" id="again" data-testid="report-another">Report another problem</button>
    <button class="block secondary" id="same-room">Another problem in Room ${esc(j.room)}</button>
    ${demoOn() ? `<a class="btn ghost block" href="#/job/${esc(j.id)}" target="_top" data-testid="see-in-admin">See it in admin →</a>` : ''}
  </div>`;
  $('#again').onclick = () => { newReport(false); paintReport(); };
  $('#same-room').onclick = () => { newReport(true); paintReport(); };
}

// ---------------- admin: In-house / Outsourced pages ----------------
async function renderList(app, page, showDone, seq) {
  page = page === 'outsourced' ? 'outsourced' : 'in-house';
  const route = page === 'in-house' ? 'in_house' : 'outsourced', inHouse = route === 'in_house';
  const [list, rk] = await Promise.all([api('GET', '/api/workorders'), api('GET', '/api/ranking')]);
  if (seq !== renderSeq) return;
  const mine = list.filter(w => w.route === route || (!inHouse && w.route === 'needs_review'));
  const open = mine.filter(w => w.status !== 'Closed'), done = mine.filter(w => w.status === 'Closed');
  const order = id => { const r = rk.ranked.find(x => x.id === id); return r ? r.rank : 1000; };
  // Pinned demo reports first (newest on top), then Grok's order: urgency, then value.
  open.sort((x, y) => (isPinned(y) - isPinned(x)) || (isPinned(x) && isPinned(y) ? y.created_at.localeCompare(x.created_at) : 0)
    || order(x.id) - order(y.id) || URGS.indexOf(x.urgency) - URGS.indexOf(y.urgency) || x.id.localeCompare(y.id));
  const rows = showDone ? done : open;
  const urgent = open.filter(w => ['Emergency', 'High'].includes(w.urgency)).length;
  const quoteCell = w => {
    if (w.selected_quote_id && w.ranking?.cost) return `<b>${kmoney(w.ranking.cost.cost)}</b><small>chosen quote</small>`;
    const e = w.estimate;
    return e && e.status === 'estimated' ? `<b>${kmoney(e.low)}–${kmoney(e.high)}</b><small>${e.kind === 'diagnostic' ? 'est. to diagnose' : 'est. quote'}</small>` : '<span class="muted">—</span>';
  };
  app.innerHTML = `<div class="wide">
    <nav class="seg admin-tabs" aria-label="Admin pages"><a href="#/admin/in-house" class="${inHouse ? 'active' : ''}" data-testid="tab-in-house">In-house <span class="n">${list.filter(w => w.route === 'in_house' && w.status !== 'Closed').length}</span></a><a href="#/admin/outsourced" class="${inHouse ? '' : 'active'}" data-testid="tab-outsourced">Outsourced <span class="n">${list.filter(w => w.route !== 'in_house' && w.status !== 'Closed').length}</span></a></nav>
    <div class="page-head"><div><h1 data-testid="page-title">${inHouse ? 'In-house' : 'Outsourced'}</h1>
      <p class="muted" style="margin:0">${inHouse ? "Jobs the district's own team fixes. No quotes needed. Most urgent first." : 'Jobs for contractors. Grok estimates the quote; call to get the real one. Most urgent first.'}</p></div>
      <nav class="seg" aria-label="Show"><a href="#/admin/${page}" class="${showDone ? '' : 'active'}" data-testid="show-open">Open <span class="n">${open.length}</span></a><a href="#/admin/${page}/done" class="${showDone ? 'active' : ''}" data-testid="show-done">Done <span class="n">${done.length}</span></a></nav></div>
    ${!showDone && urgent ? `<div class="summary"><span class="pill u-High">${plural(urgent, 'urgent job')}</span>${demoOn() ? '<span class="pill plain">Demo: sample jobs are pre-filled</span>' : ''}</div>` : ''}
    <div class="jobs ${inHouse ? 'no-cost' : ''}" data-testid="job-list">
      ${rows.map(w => `<a class="job u-${esc(w.urgency)}" href="#/job/${w.id}" data-testid="job-${w.id}" data-wo="${w.id}">
        <span class="urg">${urgPill(w.urgency)}</span>
        <span class="t"><b>${isPinned(w) ? '<span class="pill grok" style="margin-right:6px">Your report</span>' : ''}${esc(w.title)}</b><small>Room ${esc(w.room)} · ${esc(w.category)} · ${plural(w.report_count, 'report')}${w.needs_inspection ? ' · inspect first' : ''}</small></span>
        <span class="c-team">${inHouse ? (w.notified_at ? '<span class="pill ok">🔔 Team notified</span>' : `<span class="muted" style="font-size:13px">${esc(URG_NEXT[w.urgency] || '')}</span>`) : teamPill(w.route)}</span>
        <span class="cost">${inHouse ? '' : quoteCell(w)}</span><span class="chev" aria-hidden="true">›</span></a>`).join('')
      || `<div class="card empty">${showDone ? 'No finished jobs yet.' : `No open ${inHouse ? 'in-house' : 'outsourced'} jobs.`}</div>`}
    </div>
  </div>`;
}

// ---------------- admin: one job ----------------
async function renderWO(app, id, seq) {
  const d = await api('GET', '/api/workorders/' + encodeURIComponent(id));
  if (seq !== renderSeq) return;
  document.title = `${d.id} · Workorder AI`;
  const back = PAGE_OF(d.route) + (d.status === 'Closed' ? '/done' : '');
  const e = d.estimate, sel = d.quotes.find(q => q.id === d.selected_quote_id);
  const other = d.route === 'outsourced' ? 'in_house' : 'outsourced';
  const rk = d.rank;
  app.innerHTML = `<div class="wide">
    <a class="back" href="#/admin/${back}">${ICON.back} ${d.route === 'in_house' ? 'In-house' : 'Outsourced'}</a>
    <div class="wo-head">
      <div><h1 data-testid="wo-title">${esc(d.title)}</h1>
        <div class="meta"><span>Room ${esc(d.room)}</span>·<span>${esc(d.building.name)}</span>·<span>${esc(d.category)}</span>·<span>${plural(d.reports.length, 'report')}</span>·<span>${d.id}</span>${isPinned(d) ? pill('Your report · pinned to the top', 'grok') : ''}${d.status === 'Closed' ? pill('Done', 'ok') : ''}</div></div>
      ${d.status !== 'Closed' ? '<button class="secondary sm" id="close-wo" data-testid="close-wo">Mark as done</button>' : ''}
    </div>

    <div class="facts">
      <div class="fact urgency u-${esc(d.urgency)}" data-testid="fact-urgency">
        <span class="label">Urgency</span><span class="big">${esc(d.urgency)}</span>
        <p><b>${URG_NEXT[d.urgency] || ''}.</b> ${esc(d.urgency_reason || '')}</p>
        ${d.urgency_evidence.length ? `<details data-testid="urgency-evidence"><summary>Based on school data</summary><ul style="margin:6px 0 0;padding-left:18px;font-size:13.5px">${d.urgency_evidence.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}
        <div class="foot"><span class="muted" style="font-size:13px">${d.urgency_source === 'admin' ? 'Set by you' : fromSample(d.urgency_source) ? 'Sample data (Grok re-checking…)' : '✦ Grok: impact + school data'}</span>
          <select id="urgency" aria-label="Change urgency" data-testid="urgency-select">${URGS.map(u => `<option ${u === d.urgency ? 'selected' : ''}>${u}</option>`).join('')}</select></div>
      </div>
      <div class="fact team ${esc(d.route)}" data-testid="fact-team">
        <span class="label">Who fixes it</span><span class="big">${esc(TEAM[d.route] || 'Not sorted')}</span>
        <p class="clamp" data-testid="wo-route-reason" title="Click to read all">${esc(d.route_reason || '')}</p>
        <div class="foot">${d.needs_inspection ? pill('Inspect first', 'warn') : ''}<button class="sm secondary" id="switch-team" data-testid="switch-team">Switch to ${TEAM[other]}</button></div>
      </div>
      <div class="fact" data-testid="estimate">
        <span class="label">${sel ? 'Chosen quote' : d.route === 'outsourced' ? 'Estimated quote' : 'Estimated cost (internal)'}</span>
        ${sel ? `<span class="big" data-testid="selected-quote">${money(sel.price)}</span><p>From ${esc(vname(sel.vendor_name))}.${e && e.status === 'estimated' ? ` Grok estimated ${money(e.low)}–${money(e.high)}.` : ''}</p>`
          : e && e.status === 'estimated' ? `<span class="big">${money(e.low)}–${money(e.high)}</span><p class="clamp" title="Click to read all">${e.kind === 'diagnostic' ? '<b>For a diagnostic visit.</b> Re-priced once the cause is confirmed. ' : ''}${esc(e.rationale || '')}</p>`
          : `<span class="big muted" data-testid="insufficient">No estimate</span><p>${esc(e?.rationale || 'Grok has not priced this yet.')}</p>`}
        <div class="foot"><span class="muted" style="font-size:13px">${e && e.status === 'estimated' ? `${fromSample(e.source) ? 'Sample data' : '✦ Grok'} · ${esc(e.confidence)} confidence · ${esc(BASIS[e.basis] || '')}` : ''}</span></div>
      </div>
    </div>

    ${d.route === 'outsourced' ? quotesSection(d) : d.status !== 'Closed' ? notifySection(d) : ''}

    <div class="grid-2" style="margin-top:16px">
      <div class="card"><h2>What staff reported</h2><div class="reports">
        ${d.reports.map(r => `<div class="report" data-testid="report-${r.id}">
          ${r.photo ? `<a href="/uploads/${esc(r.photo)}" target="_blank" rel="noopener"><img src="/uploads/${esc(r.photo)}" alt="Photo from report ${r.id}"></a>` : '<span></span>'}
          <div><div class="muted" style="font-size:13px">${when(r.created_at)}</div>${r.note ? `<p style="margin:2px 0 0">“${esc(r.note)}”</p>` : '<p class="muted" style="margin:2px 0 0">Photo only</p>'}</div>
        </div>`).join('')}</div></div>
      <div class="card"><h2>Grok's write-up</h2><p class="pre" data-testid="wo-desc" style="margin:0">${esc(d.description)}</p></div>
    </div>

    <details class="more"><summary>More options</summary><div class="more-body">${moreOptions(d)}</div></details>
  </div>`;
  bindWO(d);
}

const vname = n => String(n || '').replace(/\s*\(SIMULATED\)/g, '').replace(/^Simulated (Vendor [AB]) — "(.+)"$/, '$2 ($1)');
function scopeFlag(c) {
  const rows = c.rows.filter(r => r.in_comparison), cheapest = [...rows].sort((a, b) => a.price - b.price)[0];
  const missing = cheapest ? cheapest.items.filter(i => i.status !== 'included').map(i => i.item) : [];
  const complete = rows.filter(r => r.complete).sort((a, b) => a.price - b.price)[0];
  return `<div class="notice warn" data-testid="scope-flag"><b>Not apples to apples.</b> ${cheapest && !cheapest.complete ? `The cheapest quote (${money(cheapest.price)}) leaves out ${esc(missing.join(', ').toLowerCase())}.` : 'The quotes cover different work.'}${complete ? ` The cheapest complete quote is ${money(complete.price)}.` : ''}</div>`;
}
const TEAM_OF = { Electrical: 'District electricians', Plumbing: 'District plumbers', HVAC: 'District HVAC technicians', Carpentry: 'District carpenters',
  Roofing: 'District roofing crew', Grounds: 'Grounds crew', 'Life safety': 'District electricians (life safety)', Elevator: 'Elevator coordinator', Other: 'Facilities team' };
function notifySection(d) {
  const team = d.notified_team || TEAM_OF[d.category] || TEAM_OF.Other;
  return `<section class="card" data-testid="notify-card"><div class="call-box notify-box">
    <div><h2 style="margin:0 0 4px">Send it to the team</h2>
      <p class="muted" style="margin:0">${d.notified_at ? `<b data-testid="notified">Notified ${esc(team)}</b> on ${when(d.notified_at)}.` : `Tell <b>${esc(team)}</b> about this job. They'll be asked to handle it <b>${esc((URG_NEXT[d.urgency] || 'soon').toLowerCase())}</b>.`}</p></div>
    <div class="call-actions"><button class="big-call notify" id="notify" data-testid="notify">${d.notified_at ? '🔔 Notify again' : '🔔 Notify employees'}</button></div>
  </div>${demoOn() ? '<p class="hint">Demo: the notification is logged in the job history, not actually sent.</p>' : ''}</section>`;
}
function quotesSection(d) {
  const c = d.comparison, tel = STATUS?.telephony, num = STATUS?.demo?.call_number || '';
  const e = d.estimate;
  const others = d.phones.filter(p => p.kind !== 'demo_number');
  return `<section class="card" id="quotes" data-testid="quotes-card">
    <div class="call-box">
      <div><h2 style="margin:0 0 4px">Get the actual quote</h2>
        <p class="muted" style="margin:0">${e && e.status === 'estimated' ? `Grok expects about <b>${money(e.low)}–${money(e.high)}</b>${e.kind === 'diagnostic' ? ' for a diagnostic visit' : ''}. ` : ''}Press call and the assistant phones <b data-testid="call-number">${num ? esc(num) : 'your quote number'}</b> to ask for a real price.</p></div>
      <div class="call-actions"><button class="big-call" id="call-quote" data-testid="call-quote" ${num ? '' : 'disabled'}>📞 Call for actual quote</button>
        <button class="ghost sm" id="edit-number" data-testid="edit-number">${num ? 'Change number' : 'Set the number to call'}</button></div>
    </div>
    <div id="number-form" class="${num ? 'hidden' : ''}" style="margin-top:12px"><div class="row"><input type="tel" id="call-number-input" data-testid="call-number-input" placeholder="+1 617 555 0100" value="${esc(num)}" style="max-width:220px"><button class="sm" id="save-number" data-testid="save-number">Save number</button></div></div>
    <p class="hint" data-testid="tel-status">Demo: the call is simulated, with Grok playing the vendor.</p>

    ${d.quotes.length ? `<h3>Quotes received</h3>` : ''}
    ${c.scope_difference ? scopeFlag(c) : ''}
    ${d.quotes.map(q => { const row = c.rows.find(r => r.quote_id === q.id); const test = q.test_call || row?.test_call; const chosen = d.selected_quote_id === q.id; return `
      <div class="quote ${chosen ? 'chosen' : ''}" data-quote="${q.price}" data-test-call="${test ? '1' : '0'}">
        <div><b>${esc(vname(q.vendor_name))}</b> ${q.simulated ? SIM : ''}${q.source === 'manual' ? ' ' + pill('Entered by you') : ''}
          <div class="covers">${test ? '<span class="muted" style="font-size:13px">Simulated call: shows how a quote comes in, can\'t be chosen</span>' : row.items.map(i => `<span class="pill plain ${i.status === 'included' ? 'ok' : i.status === 'excluded' ? 'bad' : 'warn'}">${i.status === 'included' ? '✓' : i.status === 'excluded' ? '✗ no' : '?'} ${esc(i.item)}</span>`).join('')}</div>
          <details style="margin-top:6px"><summary>Details</summary><p style="font-size:13.5px;margin:6px 0 0"><b>Includes:</b> ${q.inclusions.map(esc).join('; ') || '—'}<br><b>Excludes:</b> ${q.exclusions.map(esc).join('; ') || '—'}<br><b>Available:</b> ${esc(q.availability || '—')}</p></details></div>
        <span class="price">${money(q.price)}</span>
        <span class="act">${chosen ? pill('Chosen', 'ok') : test ? '' : `<button class="sm" data-select="${q.id}" data-testid="select-quote-${q.price}">Choose</button>`}</span>
      </div>`; }).join('')}

    <details style="margin-top:14px" data-testid="more-vendors"><summary>Other vendors, or enter a quote yourself</summary>
      ${others.length ? others.map(p => `<div class="phone-row" data-phone="${esc(p.number)}">
        <div><b>${esc(vname(p.vendor_name || p.label))}</b><small>${esc(p.number)}${p.kind === 'seed_unverified' ? ' · unverified suggestion' : ''}${p.kind === 'grok_vendor' ? ' · found by Grok' : ''}${p.source_url ? ` · <a href="${esc(p.source_url)}" target="_blank" rel="noopener" data-testid="source-link">source</a>` : ''}</small></div>
        <label class="switch" title="Allow calling this number for ${d.id}"><input type="checkbox" data-approve="${p.id}" data-testid="approve-${esc(p.number)}" ${p.approved ? 'checked' : ''}><span style="font-size:13.5px">${p.approved ? 'Approved' : 'Approve'}</span></label>
        <button class="sm secondary" data-call="${p.id}" data-testid="call-${esc(p.number)}" ${p.approved ? '' : 'disabled title="Approve the number first"'}>Call</button></div>`).join('') : ''}
      <div class="row" style="margin-top:12px"><button class="sm secondary" id="vendor-search" data-testid="vendor-search">✦ Find vendors with Grok</button><button class="sm secondary" id="show-add" data-testid="show-add">Add a vendor number</button></div>
      <div id="add-form" class="hidden" style="margin-top:12px"><div class="row"><input type="tel" id="phone-number" data-testid="phone-number" placeholder="+1 617 555 0100" style="max-width:190px"><input type="text" id="phone-label" data-testid="phone-label" class="grow" placeholder="Vendor name"><button class="sm" id="add-phone" data-testid="add-phone">Add</button></div></div>
      <h3>Enter a quote yourself</h3>
      <div class="row"><input type="text" id="mq-vendor" data-testid="mq-vendor" class="grow" placeholder="Vendor"><input type="text" inputmode="decimal" id="mq-price" data-testid="mq-price" placeholder="$ price" style="max-width:130px"></div>
      <div class="row" style="margin-top:8px"><input type="text" id="mq-inc" class="grow" placeholder="Includes (optional)"><input type="text" id="mq-exc" class="grow" placeholder="Excludes (optional)"><button class="sm" id="mq-save" data-testid="mq-save">Add quote</button></div>
      <p class="hint">Only approved numbers can be called; the server checks every call.</p>
    </details>
    ${d.calls.length ? `<details style="margin-top:12px"><summary>Call log (${d.calls.length})</summary>${d.calls.map(c2 => `<div style="padding:10px 0;border-bottom:1px solid var(--border)" data-testid="call-${c2.status}">
      <div class="row"><b>${esc(c2.number)}</b>${c2.status === 'blocked' || c2.status === 'failed' ? pill(c2.status, 'bad') : pill(c2.status, 'ok')}${c2.simulated ? SIM : ''}<span class="muted" style="font-size:13px">${when(c2.created_at)}</span></div>
      ${c2.error ? `<p class="muted" style="margin:4px 0 0;font-size:13.5px">${esc(c2.error)}</p>` : ''}
      ${c2.transcript ? `<div class="transcript">${c2.transcript.map(t => `<div><b>${esc(t.speaker)}:</b> ${esc(t.text)}</div>`).join('')}</div>` : ''}</div>`).join('')}</details>` : ''}
  </section>`;
}

function moreOptions(d) {
  const e = d.estimate, cited = new Set(e?.cited_ids || []);
  return `<div class="grid-2">
    <div class="card"><h2>Confirm the scope</h2><p class="hint" style="margin-top:-4px">After an inspection, describe what was found. Grok then re-checks urgency, team and price.</p>
      ${d.scope_status === 'confirmed' ? `<div class="notice ok">Confirmed: ${esc(d.scope_notes)}</div>` : ''}
      <textarea id="scope-notes" rows="3" data-testid="scope-notes" placeholder="e.g. Roofer found a failed membrane seam above 204, about 200 sq ft. Needs a lift."></textarea>
      <div class="row" style="margin-top:10px"><select id="scope-cat" style="max-width:200px" aria-label="Job type"><option value="">Keep type: ${esc(d.category)}</option>${CATS.filter(c => c !== d.category).map(c => `<option>${c}</option>`).join('')}</select>
      <button class="sm" id="confirm-scope" data-testid="confirm-scope">Confirm scope</button></div></div>
    <div class="card"><h2>Must be included</h2><p class="hint" style="margin-top:-4px">Every quote has to cover these. One per line.</p>
      <textarea id="req-items" rows="3" data-testid="req-items">${esc(d.required_items.join('\n'))}</textarea>
      <div class="row" style="margin-top:10px"><button class="sm secondary" id="save-req">Save</button><button class="sm ghost" id="reroute" data-testid="reroute">✦ Ask Grok again</button></div></div>
    <div class="card"><h2>Internal cost</h2><p class="hint" style="margin-top:-4px">If you already know the cost, enter it. It's used for sorting instead of Grok's estimate (a chosen quote still wins).</p>
      <div class="row"><input type="text" inputmode="decimal" id="cost-ov" data-testid="cost-ov" placeholder="$" value="${d.cost_override || ''}" style="max-width:130px"><input type="text" id="cost-ov-reason" data-testid="cost-ov-reason" class="grow" placeholder="Where it comes from" value="${esc(d.cost_override_reason || '')}"><button class="sm secondary" id="set-cost" data-testid="set-cost">Save</button></div></div>
    <div class="card" data-testid="school-data"><h2>School data Grok used</h2><p class="hint" style="margin-top:-4px">${esc(d.dataset_evidence.label)}</p>
      ${d.dataset_evidence.related_systems.map(s => `<div style="padding:6px 0;border-bottom:1px solid var(--border);font-size:14px"><b>${esc(s.system)}</b>: ${esc(s.condition)}${s.assessor_urgency !== 'none' ? ` · assessor: ${esc(s.assessor_urgency)}` : ''}${s.deficiency !== 'none' ? `<div class="muted">${esc(s.deficiency)}</div>` : ''}</div>`).join('') || '<p class="muted">No matching building system.</p>'}
      <p style="font-size:14px;margin:10px 0 0">${d.dataset_evidence.history.same_trade_in_building_last_12_months} ${esc(d.category)} tickets in this building in the last year (${d.dataset_evidence.history.of_which_high_or_emergency} High/Emergency) · ${d.dataset_evidence.history.same_room_last_24_months} in this room in 2 years · ${d.dataset_evidence.building.enrollment_sy2026?.toLocaleString?.() || '?'} students · ${Math.round((d.dataset_evidence.building.low_income_pct || 0) * 100)}% low-income</p></div>
    <div class="card"><h2>History</h2><ul class="timeline" data-testid="history" style="max-height:280px;overflow:auto">${d.events.slice().reverse().map(ev => `<li data-event="${ev.type}"><b style="font-size:14px">${esc(ev.summary)}</b><small>${when(ev.ts)} · ${esc(ev.actor)}</small></li>`).join('')}</ul></div>
  </div>
  ${e && (e.benchmarks_used?.length || e.comparable_stats) ? `<div class="card"><h2>How Grok priced it</h2>
    ${e.assumptions?.length ? `<ul data-testid="assumptions" style="margin:0 0 8px;padding-left:20px">${e.assumptions.map(a => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}
    ${e.benchmarks_used?.length ? `<h3>Public price benchmarks <span class="muted">(estimates, not quotes)</span></h3><div class="table-scroll"><table data-testid="benchmarks"><tr><th>Job</th><th>Range</th><th>Source</th></tr>${e.benchmarks_used.map(b => `<tr><td>${esc(b.job)}</td><td>${money(b.low)}–${money(b.high)}${b.unit ? ' ' + esc(b.unit) : ''}</td><td><a href="${esc(b.source_url)}" target="_blank" rel="noopener">${esc(b.source_url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 36))}</a></td></tr>`).join('')}</table></div>` : ''}
    ${e.comparable_stats ? `<h3>Similar past tickets ${SIM}</h3><p class="hint">${e.comparable_stats.n} records · median ${money(e.comparable_stats.median)}. Highlighted rows were cited by Grok.</p>
      <div class="table-scroll" style="max-height:240px"><table data-testid="sources"><tr><th>Record</th><th>Description</th><th>Total</th></tr>${e.sources.map(s => `<tr class="${cited.has(s.id) ? 'cited' : ''}"><td>${esc(s.id)}</td><td>${esc(s.description)}</td><td>${money(s.total_usd)}</td></tr>`).join('')}</table></div>` : ''}
    <div class="row" style="margin-top:12px"><button class="sm ghost" id="re-estimate">✦ Re-price with Grok</button></div></div>` : ''}
  ${d.rank ? `<p class="hint" data-testid="rank-why">${esc(d.rank.explanation)}</p>` : ''}`;
}

function bindWO(d) {
  const id = d.id, reload = () => render();
  const on = (sel, fn) => { const el = $(sel); if (el) el.onclick = fn; };
  const other = d.route === 'outsourced' ? 'in_house' : 'outsourced';
  $$('.fact p.clamp').forEach(p => p.onclick = () => p.classList.toggle('open'));
  $('#urgency').onchange = async e => { try { await api('POST', `/api/workorders/${id}/urgency`, { urgency: e.target.value }); toast(`Urgency set to ${e.target.value}`); reload(); } catch (err) { toast(err.message, true); } };
  on('#switch-team', ev => busy(ev.currentTarget, async () => { await api('POST', `/api/workorders/${id}/move`, { route: other, reason: 'Changed by admin' }); toast(`Moved to ${TEAM[other]}. Grok re-priced it.`); reload(); }, { label: 'Moving…' }));
  on('#close-wo', async ev => { const btn = ev.currentTarget; if (await confirmBox('Mark this job as done?', 'It moves to the Done list. Its history is kept.', 'Mark as done')) busy(btn, async () => { await api('POST', `/api/workorders/${id}/close`); toast(`${id} marked as done`); location.hash = '#/admin/' + PAGE_OF(d.route); }); });
  // more options
  on('#confirm-scope', ev => busy(ev.currentTarget, async () => {
    if (!$('#scope-notes').value.trim()) throw new FieldError($('#scope-notes'), 'Describe what was found first.');
    await api('POST', `/api/workorders/${id}/scope`, { scope_notes: $('#scope-notes').value, category: $('#scope-cat').value || undefined });
    toast('Scope confirmed. Grok re-checked urgency, team and price.'); reload();
  }, { field: '#scope-notes', label: 'Grok is re-checking…' }));
  on('#save-req', ev => busy(ev.currentTarget, async () => { await api('POST', `/api/workorders/${id}/required-items`, { items: $('#req-items').value.split('\n') }); toast('Saved'); reload(); }));
  on('#reroute', ev => busy(ev.currentTarget, async () => { await api('POST', `/api/workorders/${id}/reroute`); await api('POST', `/api/workorders/${id}/estimate`); toast('Grok re-checked the job'); reload(); }, { label: 'Asking Grok…' }));
  on('#re-estimate', ev => busy(ev.currentTarget, async () => { await api('POST', `/api/workorders/${id}/estimate`); toast('Price updated'); reload(); }, { label: 'Asking Grok…' }));
  on('#set-cost', ev => busy(ev.currentTarget, async () => { await api('POST', `/api/workorders/${id}/cost-override`, { amount: $('#cost-ov').value.replace(/[$,\s]/g, '') || null, reason: $('#cost-ov-reason').value }); toast('Cost saved'); reload(); }, { field: '#cost-ov' }));
  on('#notify', ev => busy(ev.currentTarget, async () => { const r = await api('POST', `/api/workorders/${id}/notify`, {}); toast(`Notified ${r.team}`); reload(); }, { label: 'Notifying…' }));
  if (d.route !== 'outsourced') return;
  // quotes
  $$('[data-select]').forEach(b => b.onclick = () => busy(b, async () => { await api('POST', `/api/workorders/${id}/quotes/${b.dataset.select}/select`); toast('Quote chosen'); reload(); }));
  on('#show-add', () => { $('#add-form').classList.toggle('hidden'); $('#phone-number').focus(); });
  on('#edit-number', () => { $('#number-form').classList.toggle('hidden'); $('#call-number-input').focus(); });
  on('#save-number', ev => busy(ev.currentTarget, async () => {
    const r = await api('POST', '/api/settings', { demo_call_number: $('#call-number-input').value });
    STATUS.demo.call_number = r.demo_call_number; toast(r.demo_call_number ? `Quote calls will go to ${r.demo_call_number}` : 'Number cleared'); reload();
  }, { field: '#call-number-input' }));
  on('#call-quote', ev => busy(ev.currentTarget, async () => dialModal(await api('POST', `/api/workorders/${id}/call-for-quote`, {})), { label: 'Preparing the call…' }));
  on('#mq-save', ev => busy(ev.currentTarget, async () => {
    await api('POST', `/api/workorders/${id}/quotes`, { vendor_name: $('#mq-vendor').value, price: $('#mq-price').value, inclusions: $('#mq-inc').value, exclusions: $('#mq-exc').value });
    toast('Quote added'); reload();
  }, { field: '#mq-price' }));
  const addPhone = (number, label, kind) => api('POST', `/api/workorders/${id}/phones`, { number, label, kind });
  on('#add-phone', ev => busy(ev.currentTarget, async () => {
    const mine = $('#phone-mine').checked;
    await addPhone($('#phone-number').value, $('#phone-label').value || (mine ? 'My test number' : ''), mine ? 'my_test' : 'manual');
    toast('Number added. Approve it to call.'); reload();
  }, { field: '#phone-number' }));
  $$('[data-quick]').forEach(b => b.onclick = () => busy(b, async () => { const [n, l] = b.dataset.quick.split('|'); await addPhone(n, l, 'manual'); toast(`${l} added. Approve it to call.`); reload(); }));
  on('#vendor-search', ev => busy(ev.currentTarget, async () => {
    const r = await api('POST', `/api/workorders/${id}/vendor-search`);
    toast(r.source === 'grok_live_search' ? `Grok found ${plural(r.data.vendors.length, 'vendor')}. Approve the ones you want to call.` : 'Live search is unavailable: ' + r.error, r.source !== 'grok_live_search');
    reload();
  }, { label: 'Searching the web…' }));
  $$('[data-approve]').forEach(c => c.onchange = async () => {
    if (c.dataset.inflight) return; c.dataset.inflight = '1'; const want = c.checked; c.disabled = true; clearError(c);
    try { await api('POST', `/api/workorders/${id}/phones/${c.dataset.approve}/approve`, { approved: want }); reload(); }
    catch (e) { c.checked = !want; showError(c, e.message, c.closest('label')); }
    finally { delete c.dataset.inflight; c.disabled = false; }
  });
  $$('[data-call]').forEach(b => b.onclick = () => busy(b, async () => dialModal(await api('POST', `/api/workorders/${id}/calls/preview`, { phone_id: +b.dataset.call }))));
  function dialModal(pv) {
    modal(`<h2>Call ${esc(pv.number)}?</h2>
      <p class="muted"><span data-testid="dial-number">${esc(pv.label)}</span> · <span data-testid="dial-mode">${pv.mode === 'diagnostic' ? 'asking for a diagnostic visit price' : 'asking for a repair quote'}</span> · ${pv.telephony.simulated ? 'simulated call' : 'real call'}</p>
      ${pv.approved ? '' : '<div class="notice bad">This number is not approved. The server will block the call.</div>'}
      <h3>What the assistant will say</h3>
      <div class="transcript" data-testid="dial-script"><p style="margin:0 0 8px">${esc(pv.script.opening)}</p><ol style="margin:0 0 8px;padding-left:20px">${pv.script.questions.map(q => `<li>${esc(q)}</li>`).join('')}</ol><p style="margin:0">${esc(pv.script.closing)}</p></div>
      <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="secondary" id="cancel-dial">Cancel</button><button id="confirm-dial" data-testid="confirm-dial">${pv.telephony.simulated ? 'Start simulated call' : 'Call now'}</button></div><div id="dial-result"></div>`);
    $('#cancel-dial').onclick = closeModal;
    $('#confirm-dial').onclick = ev => busy(ev.currentTarget, async () => {
      try {
        const r = await api('POST', `/api/workorders/${id}/calls`, { phone_id: pv.phone_id, preview_id: pv.preview_id, token: pv.token });
        closeModal(); toast(r.result ? `Quote received: ${money(r.result.price)}` : 'Call placed. No price was given yet.'); reload();
      } catch (e2) {
        if (e2.status === 403 || e2.status === 502) { $('#dial-result').innerHTML = `<div class="notice bad" data-testid="dial-blocked">${esc(e2.message)}</div>`; }
        else throw e2;
      }
    }, { label: 'Calling…' });
  }
}

$('#modal').onclick = e => { if (e.target.id === 'modal') closeModal(); };
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#modal').classList.contains('hidden')) closeModal(); });
loadStatus().then(render);
