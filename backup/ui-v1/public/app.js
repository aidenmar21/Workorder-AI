/* School Facilities SPA (vanilla JS, hash routes). */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => n == null ? '—' : '$' + Math.round(n).toLocaleString();
const ROUTES = { in_house: 'In-House', outsourced: 'Outsourced', needs_review: 'Needs Review' };
const ROUTE_TAG = { in_house: 'ih', outsourced: 'os', needs_review: 'nr' };
const PAGE_ROUTE = { 'in-house': 'in_house', outsourced: 'outsourced', 'needs-review': 'needs_review' };
const CATS = ['HVAC', 'Plumbing', 'Electrical', 'Carpentry', 'Roofing', 'Grounds', 'Life safety', 'Elevator', 'Other'];
const URGS = ['Emergency', 'High', 'Normal', 'Low'];
let STATUS = null;

// Idempotency: every POST carries an Idempotency-Key. Identical requests that overlap (a double tap) or that are retried
// after a network failure reuse the key, so the server runs the action once. The key is dropped once a response arrives.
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
    if (!k || Date.now() - k.ts > 60000) pendingKeys.set(fp, { key: newKey(), ts: Date.now() }); // a stale key must not replay an old action
    opt.headers['Idempotency-Key'] = pendingKeys.get(fp).key;
  }
  const r = await fetch(path, opt); // a network failure throws here and keeps the key, so a retry is safe
  if (fp) pendingKeys.delete(fp);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || r.statusText); e.status = r.status; e.body = j; throw e; }
  return j;
}

// Toasts live in one aria-live region (#toasts), stay inside the viewport, and are cleared when the route changes.
function toast(msg, err) {
  const t = document.createElement('div'); t.className = 'toast' + (err ? ' err' : ''); t.setAttribute('data-testid', 'toast');
  if (err) t.setAttribute('role', 'alert');
  t.textContent = msg; $('#toasts').appendChild(t); setTimeout(() => t.remove(), err ? 7000 : 4000);
}
const clearToasts = () => { $('#toasts').innerHTML = ''; };

// Inline errors: the message sits next to the control that needs fixing; what the user typed is never cleared.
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
  (anchor || (owner.parentElement && owner.parentElement.classList.contains('row') ? owner.parentElement : owner)).after(d);
  errFor.set(owner, d); return d;
}
function fieldError(el, msg) {
  const d = showError(el, msg); el.setAttribute('aria-invalid', 'true'); el.setAttribute('aria-describedby', d.id);
  el.addEventListener('input', () => clearError(el), { once: true }); if (el.focus) el.focus();
}
class FieldError extends Error { constructor(el, msg) { super(msg); this.fieldEl = el; } }
function modal(html) { $('#modal-box').innerHTML = html; $('#modal').classList.remove('hidden'); }
function closeModal() { $('#modal').classList.add('hidden'); $('#modal-box').innerHTML = ''; }
// Disable-on-submit: one run at a time per button; errors show inline (at opts.field when given, else under the button).
async function busy(btn, fn, opts = {}) {
  if (btn.dataset.inflight) return;
  btn.dataset.inflight = '1';
  const field = typeof opts.field === 'string' ? $(opts.field) : opts.field;
  clearError(btn); if (field) clearError(field);
  const t = btn.innerHTML; btn.disabled = true; btn.setAttribute('aria-busy', 'true'); btn.innerHTML = '<span class="spinner"></span> ' + t;
  try { return await fn(); } catch (e) {
    const msg = e.status || e.fieldEl || !(e instanceof TypeError) ? e.message : "Couldn't reach the server. Check your connection and try again. What you entered is still here.";
    const target = e.fieldEl || field;
    if (target) fieldError(target, msg); else showError(btn, msg);
  } finally { delete btn.dataset.inflight; btn.removeAttribute('aria-busy'); btn.disabled = false; btn.innerHTML = t; }
}
const routeTag = r => r ? `<span class="tag ${ROUTE_TAG[r]}">${ROUTES[r]}</span>` : '';
const urgTag = u => `<span class="tag ${['Emergency', 'High'].includes(u) ? 'urg' : ''}">${esc(u)}</span>`;
const SIM = '<span class="tag sim">SIMULATED</span>';

async function loadStatus() {
  STATUS = await api('GET', '/api/status');
  const g = STATUS.grok, t = STATUS.telephony;
  $('#status-chips').innerHTML = `<span class="chip ${g.configured ? 'ok' : 'warn'}" data-testid="grok-chip">Grok ${g.configured ? 'live · ' + esc(g.model) : 'not configured'}</span>
    <span class="chip ${t.simulated ? 'warn' : 'ok'}" data-testid="tel-chip">Telephony: ${t.simulated ? 'SIMULATED' : esc(t.active)}</span>`;
}

// ---------------- router ----------------
const TITLES = { report: 'Report an issue', 'in-house': 'In-House', outsourced: 'Outsourced', 'needs-review': 'Needs Review' };
function notFound(app, title, msg) {
  app.innerHTML = `<div class="notfound" data-testid="not-found"><h1>${title}</h1><p>${msg}</p><a class="btn" href="#/report" data-testid="back-to-reports">Back to reports</a></div>`;
}
let renderSeq = 0;
async function render() {
  const seq = ++renderSeq;
  const h = location.hash.replace(/^#\/?/, '') || 'report';
  const [page, arg] = h.split('/');
  $$('[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === page));
  const app = $('#app');
  document.title = (page === 'wo' && arg ? arg : TITLES[page] || 'Page not found') + ' · School Facilities';
  try {
    if (page === 'report') await renderReport(app, seq);
    else if (PAGE_ROUTE[page]) await renderAdmin(app, PAGE_ROUTE[page]);
    else if (page === 'wo') await renderWO(app, arg);
    else notFound(app, 'Page not found', "That page isn't in this app. Go back to the reports to keep working.");
  } catch (e) {
    if (seq !== renderSeq) return;
    if (e.status === 404 && page === 'wo') notFound(app, 'Work order not found', `We can't find work order ${esc(arg)}. It may have been removed or never existed.`);
    else app.innerHTML = `<div class="flag">Error: ${esc(e.message)}</div>`;
  }
}
window.addEventListener('hashchange', () => { clearToasts(); render(); });

// ---------------- staff reporting ----------------
const RS = { building: 'BPS-049', floor: '2', room: null, analysis: null, photo: null };
async function renderReport(app, seq) {
  const [buildings, map] = await Promise.all([api('GET', '/api/buildings'), api('GET', `/api/buildings/${RS.building}/map`)]);
  if (seq && seq !== renderSeq) return;
  if (!map.floors[RS.floor]) RS.floor = Object.keys(map.floors)[0];
  const openByRoom = {}; for (const w of map.open_work_orders) (openByRoom[w.room] ||= []).push(w);
  const rooms = map.floors[RS.floor] || [];
  const odd = rooms.filter(r => +r % 2), even = rooms.filter(r => !(+r % 2));
  const btn = r => { const n = (openByRoom[r] || []).length; return `<button class="room ${RS.room === r ? 'selected' : ''}" data-room="${r}" data-testid="room-${r}" aria-label="${roomLabel(r, n)}" title="${roomLabel(r, n)}">${r}${roomBadge(n)}</button>`; };
  app.innerHTML = `
  <h1>Report a facilities issue</h1>
  <p class="muted">Pick the room on the floor map, attach a photo (required), and optionally add a note, then review Grok's description before you submit.</p>
  <div class="grid2">
    <div class="card">
      <div class="row"><label for="building" style="margin:0">Building</label>
        <select id="building" class="grow" data-testid="building-select">${buildings.map(b => `<option value="${b.id}" ${b.id === RS.building ? 'selected' : ''}>${esc(b.name)} (${b.id})</option>`).join('')}</select></div>
      <p class="muted" style="margin:6px 0">${esc(map.building.address)} · built ${esc(map.building.year_built)} · ${map.building.enrollment.toLocaleString()} students (SY2026)</p>
      <div class="floor-tabs">${Object.keys(map.floors).map(f => `<button class="${f === RS.floor ? 'active' : ''}" data-floor="${f}" data-testid="floor-${f}">Floor ${f}</button>`).join('')}</div>
      <div class="floorplan" data-testid="floor-map">
        <div class="wing">${odd.map(btn).join('')}</div>
        <div class="corridor">Corridor · floor ${RS.floor}</div>
        <div class="wing">${even.map(btn).join('')}</div>
      </div>
      <p class="muted" style="font-size:12px">${esc(map.note)} <span class="dot-legend">A badge on a room means it has open work orders; the number is how many.</span></p>
      ${RS.room ? `<div data-testid="room-panel"><h3>Room ${RS.room}</h3>
        <div data-testid="room-open-wos">${openWoHtml(openByRoom[RS.room] || [])}</div>
        <div class="muted" style="margin-top:6px">Past tickets ${SIM}: ${(map.history[RS.room] || []).map(h => `${esc(h.date)} ${esc(h.description)} (${esc(h.status)})`).join(' · ') || 'none'}</div></div>` : ''}
    </div>
    <div class="card" id="report-form">
      <h3>${RS.room ? `New report for Room ${RS.room}` : 'Select a room on the map'}</h3>
      <label for="photo">Photo <span class="req-tag">Required</span></label>
      <p class="muted" id="photo-help" style="margin:0 0 4px;font-size:12px">Step 1: a photo is required to analyze or submit, including when linking a report to an existing work order. Demo fixture photos are generated images, not real school photos.</p>
      <input type="file" id="photo" accept="image/*" required aria-required="true" aria-describedby="photo-help${RS.room ? ' photo-needed' : ''}" data-testid="photo" ${RS.room ? '' : 'disabled'}>
      <div id="photo-preview"></div>
      ${RS.room ? '<p class="flag" id="photo-needed" data-testid="photo-needed">Add a photo to continue</p>' : ''}
      <label for="note">Note (optional)</label><textarea id="note" data-testid="note" placeholder="What's wrong? e.g. water dripping from the ceiling" ${RS.room ? '' : 'disabled'}></textarea>
      <div class="row" style="margin-top:10px"><button id="analyze" data-testid="analyze" aria-describedby="photo-needed" disabled>Analyze with Grok</button></div>
      <div id="review"></div>
    </div>
  </div>`;
  $('#building').onchange = e => { RS.building = e.target.value; RS.room = null; RS.floor = '2'; render(); };
  $$('[data-floor]').forEach(b => b.onclick = () => { RS.floor = b.dataset.floor; render(); });
  $$('.room').forEach(b => b.onclick = () => { RS.room = b.dataset.room; render(); });
  if (!RS.room) return;
  const gatePhoto = () => {
    const file = ($('#photo') && $('#photo').files[0]) || RS.photo;
    const has = !!file;
    const btn = $('#analyze'); if (btn) btn.disabled = !has;
    const msg = $('#photo-needed'); if (msg) msg.classList.toggle('hidden', has);
    const prev = $('#photo-preview');
    if (prev && file && !prev.querySelector('img')) prev.innerHTML = `<img class="photo-thumb" src="${URL.createObjectURL(file)}">`;
  };
  const onPhoto = () => { RS.photo = ($('#photo') && $('#photo').files[0]) || RS.photo; const f = RS.photo; const prev = $('#photo-preview'); if (prev) prev.innerHTML = f ? `<img class="photo-thumb" src="${URL.createObjectURL(f)}">` : ''; gatePhoto(); };
  const photoEl = $('#photo');
  if (photoEl) { photoEl.addEventListener('change', onPhoto); photoEl.addEventListener('input', onPhoto); }
  gatePhoto();
  $('#analyze').onclick = e => busy(e.currentTarget, async () => {
    const file = ($('#photo') && $('#photo').files[0]) || RS.photo;
    if (!file) throw new FieldError($('#photo'), 'Add a photo to continue');
    const fd = new FormData(); fd.append('building_id', RS.building); fd.append('room', RS.room); fd.append('note', $('#note').value);
    fd.append('photo', file);
    const r = await api('POST', '/api/reports/analyze', fd, true);
    RS.analysis = { ...r, note: $('#note').value };
    renderReview();
  });
}
const WRENCH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94z"/></svg>';
const roomLabel = (r, n) => `Room ${r}${n ? `, ${n} open work order${n === 1 ? '' : 's'}` : ''}`;
// Status is never color alone: icon + "Open" for one job, a count badge ("2 open") for several.
const roomBadge = n => n ? `<span class="room-badge${n > 1 ? ' count' : ''}" data-testid="room-badge" data-count="${n}">${n > 1 ? `${n} open` : `${WRENCH}Open`}</span>` : '';
function renderReview() {
  const r = RS.analysis, a = r.analysis;
  const dupId = r.duplicate.match_id;
  $('#review').innerHTML = `<hr><h3>Review Grok's draft <span class="tag ${r.analysis_source === 'grok' ? 'grok' : 'sim'}">${r.analysis_source === 'grok' ? 'Grok' : 'Fallback (Grok unavailable)'}</span></h3>
    <p class="muted">Edit anything that's wrong. Your version is saved, and Grok's original draft is kept in the history.</p>
    <label>Title</label><input type="text" id="f-title" data-testid="f-title" value="${esc(a.title)}">
    <label>Description</label><textarea id="f-desc" data-testid="f-desc" style="min-height:110px">${esc(a.description)}</textarea>
    <div class="row"><div class="grow"><label>Category</label><select id="f-cat" data-testid="f-cat">${CATS.map(c => `<option ${c === a.category ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
      <div class="grow"><label>Urgency</label><select id="f-urg" data-testid="f-urg">${URGS.map(c => `<option ${c === a.urgency ? 'selected' : ''}>${c}</option>`).join('')}</select></div></div>
    ${(a.questions_for_reporter || []).length ? `<p class="muted"><b>Grok asks:</b> ${a.questions_for_reporter.map(esc).join(' · ')}</p>` : ''}
    ${a.photo_observations ? `<p class="muted"><b>Grok saw in the photo:</b> ${esc(a.photo_observations)}</p>` : ''}
    <p class="muted">Scope: ${esc(a.scope_clarity)} · likely cause: ${esc(a.likely_cause)} · comparable dataset tickets: ${esc((a.dataset_patterns || []).join('; ') || 'none')}</p>
    <div class="${dupId ? 'flag' : 'okbox'}" data-testid="dup-box">
      ${dupId ? `<b>Grok thinks this is the same issue as ${dupId}</b> (${Math.round((r.duplicate.confidence || 0) * 100)}%): ${esc(r.duplicate.reason)}` : `<b>No matching open work order.</b> ${esc(r.duplicate.reason)}`}
      ${r.candidates.length ? `<div style="margin-top:6px">${r.candidates.map(c => `<label style="font-weight:400"><input type="radio" name="link" value="${c.id}" data-testid="link-${c.id}" ${c.id === dupId ? 'checked' : ''}> Link to ${c.id}: ${esc(c.title)} [${esc(c.category)}]</label>`).join('')}
        <label style="font-weight:400"><input type="radio" name="link" value="" data-testid="link-new" ${dupId ? '' : 'checked'}> Create a separate work order</label></div>` : ''}
    </div>
    <button id="submit-report" data-testid="submit-report">${dupId ? 'Submit report' : 'Submit & create work order'}</button>
    <div id="submit-result"></div>`;
  $('#submit-report').onclick = e => busy(e.currentTarget, async () => {
    const link = $('input[name=link]:checked')?.value || null;
    if (!$('#f-desc').value.trim()) throw new FieldError($('#f-desc'), 'Add a short description before you submit.');
    const res = await api('POST', '/api/reports', { building_id: RS.building, room: RS.room, note: r.note, photo: r.photo, analysis: a, analysis_source: r.analysis_source,
      final: { title: $('#f-title').value, description: $('#f-desc').value, category: $('#f-cat').value, urgency: $('#f-urg').value }, link_to: link });
    const wo = res.work_order;
    renderSeq++; // drop any in-flight page paint that would overwrite this update
    // Update the room panel synchronously from the response so it is current before the success banner appears.
    refreshRoomAfterSubmit({ open_work_orders: [wo] }, wo);
    $('#review').innerHTML = `<div class="okbox" data-testid="submit-ok">${res.linked ? `Report linked to existing work order <a href="#/wo/${wo.id}" data-testid="result-wo">${wo.id}</a>.` : `Created work order <a href="#/wo/${wo.id}" data-testid="result-wo">${wo.id}</a>. Grok sent it to ${routeTag(wo.route)}`}</div>`;
    $('#note').value = ''; $('#photo').value = ''; $('#photo-preview').innerHTML = '';
    RS.analysis = null; RS.photo = null;
    gatePhoto();
    api('GET', `/api/buildings/${RS.building}/map`).then(m => refreshRoomAfterSubmit(m, wo)).catch(() => {});
  });
}
function openWoHtml(list) {
  return list.length
    ? list.map(w => `<div data-open-wo="${esc(w.id)}">Open: <a href="#/wo/${w.id}">${w.id}</a> ${esc(w.title)} ${routeTag(w.route)}</div>`).join('')
    : '<div class="muted">No open work orders in this room.</div>';
}
function refreshRoomAfterSubmit(map, extra) {
  const sameRoom = w => w && w.id && (w.room == null || String(w.room) === String(RS.room)) && w.status !== 'Closed';
  const box = $('[data-testid=room-open-wos]');
  const fromDom = box ? [...box.querySelectorAll('[data-open-wo]')].map(el => ({ id: el.getAttribute('data-open-wo'), room: RS.room, title: (el.textContent || '').replace(/^Open:\s*\S+\s*/, '').trim() })) : [];
  const byId = {};
  for (const w of [...fromDom, ...(map.open_work_orders || []), extra]) {
    if (sameRoom(w)) byId[w.id] = Object.assign({}, byId[w.id], w);
  }
  const open = Object.values(byId);
  if (box) box.innerHTML = openWoHtml(open);
  const btn = $(`.room[data-room="${RS.room}"]`);
  if (btn) {
    const lbl = roomLabel(RS.room, open.length);
    btn.setAttribute('aria-label', lbl); btn.setAttribute('title', lbl);
    const old = btn.querySelector('.room-badge'); if (old) old.remove();
    btn.insertAdjacentHTML('beforeend', roomBadge(open.length));
  }
}

// ---------------- admin pages ----------------
const BASIS = { in_house_comparables: 'simulated dataset comparables', public_benchmark: 'public benchmark estimate', mixed: 'public benchmarks + simulated comparables' };
function basisText(e) { return `${esc(BASIS[e.basis] || 'estimate')} · ${esc(e.confidence || '?')} confidence${e.comparable_stats ? ` · ${e.comparable_stats.n} comparable records ${SIM}` : ''}`; }
function estimateText(e) {
  if (!e) return '<span class="muted">No estimate</span>';
  if (e.status !== 'estimated') return `<span class="tag bad" data-testid="insufficient">Insufficient data</span> <span class="muted">${esc(e.rationale)}</span>`;
  return `<b>${money(e.low)}–${money(e.high)}</b> <span class="tag grok">Grok estimate</span> <span class="muted">${basisText(e)}</span>`;
}
function rankBox(rk) {
  if (!rk) return '';
  if (rk.rank) return `<div class="rankbox" data-testid="rankbox"><b class="big" data-testid="overall-rank">#${rk.rank}</b> overall · <b>${rk.per_1k.toFixed(1)}</b> impact per $1k ${rk.override ? `<span class="tag urg">Override ${rk.override.toUpperCase()}</span>` : ''}<div class="muted" data-testid="rank-why">${esc(rk.explanation)}</div></div>`;
  return `<div class="rankbox" data-testid="rankbox"><b>Not ranked</b> <span class="muted">(${esc(rk.unranked_reason)})</span> ${['Emergency', 'High'].includes(rk.urgency) ? '<span class="tag urg">Urgent — keep visible for inspection</span>' : ''}</div>`;
}
function overallTable(rk, route) {
  if (!rk.ranked.length) return '<p class="muted">No scoped, priced jobs yet.</p>';
  return `<table data-testid="overall-ranking"><tr><th>Rank</th><th>Job</th><th>Page</th><th>Impact</th><th>Cost basis</th><th>Impact / $1k</th></tr>
    ${rk.ranked.map(r => `<tr class="${r.route === route ? 'here' : ''}" data-rank-id="${r.id}"><td><b>#${r.rank}</b>${r.override ? ` <span class="tag urg">${r.override.toUpperCase()}</span>` : ''}</td>
      <td><a href="#/wo/${r.id}">${r.id}</a> ${esc(r.title)}</td><td>${routeTag(r.route)}</td><td>${r.impact.score}</td><td>${money(r.cost.cost)} <span class="muted">${esc(r.cost.basis)}</span></td><td><b>${r.per_1k.toFixed(1)}</b></td></tr>`).join('')}</table>
    <p class="muted" style="font-size:12px">${esc(rk.method)}</p>`;
}
function jobCard(w, route) {
  const rk = w.ranking;
  return `<div class="card job-card r-${w.route}" data-wo="${w.id}" data-testid="job-${w.id}">
    <div class="row"><h3 style="margin:0" class="grow"><a href="#/wo/${w.id}">${w.id}</a> · ${esc(w.title)}</h3>${urgTag(w.urgency)}<span class="tag">${esc(w.category)}</span><span class="tag">Room ${esc(w.room)}</span><span class="tag">${w.report_count} report${w.report_count === 1 ? '' : 's'}</span></div>
    <div style="margin-top:6px"><span class="tag ${w.route_source === 'admin' ? '' : 'grok'}">${w.route_source === 'admin' ? 'Admin decision' : w.route_source === 'grok' ? 'Grok suggests' : 'Fallback'}</span> ${routeTag(w.route)} <span data-testid="route-reason">${esc(w.route_reason)}</span></div>
    <div style="margin-top:6px">Scope: <b>${esc(w.scope_status)}</b> · Cost: ${estimateText(w.estimate)}${w.selected_quote_id && rk?.cost ? ` · <b>Selected quote ${money(rk.cost.cost)}</b>` : ''}</div>
    ${rankBox(rk)}
    <div class="row">
      <select data-move="${w.id}" data-testid="move-${w.id}">${Object.entries(ROUTES).filter(([k]) => k !== w.route).map(([k, v]) => `<option value="${k}">Move to ${v}</option>`).join('')}</select>
      <input type="text" class="grow" placeholder="Reason for moving" data-move-reason="${w.id}">
      <button class="small" data-move-btn="${w.id}" data-testid="move-btn-${w.id}">Move</button>
      <select data-prio="${w.id}" data-testid="prio-${w.id}"><option value="">No priority override</option>${['critical', 'high', 'low'].map(p => `<option value="${p}" ${w.priority_override === p ? 'selected' : ''}>Override: ${p.toUpperCase()}</option>`).join('')}</select>
      <input type="text" placeholder="Override reason" data-prio-reason="${w.id}" value="${esc(w.override_reason || '')}">
      <button class="small ghost" data-prio-btn="${w.id}" data-testid="prio-btn-${w.id}">Set priority</button>
    </div></div>`;
}
const PAGE_HELP = {
  in_house: 'Jobs Grok thinks the district\'s own trades should handle. Ranks are positions in the ONE shared overall ranking across In-House and Outsourced.',
  outsourced: 'Jobs that need a contractor. Ranks are positions in the ONE shared overall ranking. Open a job to collect phone quotes.',
  needs_review: 'Jobs Grok could not route with confidence. Decide who handles them; they are not ranked until routed, scoped and priced.',
};
async function renderAdmin(app, route) {
  const [list, rk] = await Promise.all([api('GET', '/api/workorders?route=' + route), api('GET', '/api/ranking')]);
  list.sort((a, b) => (a.ranking?.rank ?? 999) - (b.ranking?.rank ?? 999) || a.id.localeCompare(b.id));
  app.innerHTML = `<h1 data-testid="page-title">${ROUTES[route]}</h1><p class="muted">${PAGE_HELP[route]}</p>
    ${route !== 'needs_review' ? `<div class="card"><h2 style="margin-top:0">Shared overall ranking (impact per dollar)</h2>${overallTable(rk, route)}</div>` : ''}
    <div class="card"><h2 style="margin-top:0">Urgent — keep visible for inspection</h2>
      ${rk.urgent.length ? `<table data-testid="urgent-list"><tr><th>Job</th><th>Page</th><th>Urgency</th><th>Why not ranked</th></tr>${rk.urgent.map(u => `<tr data-urgent-id="${u.id}"><td><a href="#/wo/${u.id}">${u.id}</a> ${esc(u.title)}</td><td>${routeTag(u.route)}</td><td>${urgTag(u.urgency)}${u.override ? ` <span class="tag urg">${u.override.toUpperCase()}</span>` : ''}</td><td class="muted">${esc(u.unranked_reason)}</td></tr>`).join('')}</table>` : '<p class="muted" data-testid="urgent-list">No urgent unranked jobs.</p>'}</div>
    <h2>${list.length} job${list.length === 1 ? '' : 's'} on this page</h2>
    ${list.map(w => jobCard(w, route)).join('') || '<p class="muted">Nothing here yet.</p>'}`;
  $$('[data-move-btn]').forEach(b => b.onclick = () => busy(b, async () => {
    const id = b.dataset.moveBtn;
    await api('POST', `/api/workorders/${id}/move`, { route: $(`[data-move="${id}"]`).value, reason: $(`[data-move-reason="${id}"]`).value });
    toast(`${id} moved`); render();
  }));
  $$('[data-prio-btn]').forEach(b => b.onclick = () => busy(b, async () => {
    const id = b.dataset.prioBtn;
    await api('POST', `/api/workorders/${id}/priority`, { override: $(`[data-prio="${id}"]`).value || null, reason: $(`[data-prio-reason="${id}"]`).value });
    toast(`Priority updated for ${id}`); render();
  }));
}

// ---------------- work order detail ----------------
async function renderWO(app, id) {
  const d = await api('GET', '/api/workorders/' + id);
  const e = d.estimate, sel = d.quotes.find(q => q.id === d.selected_quote_id);
  const cited = new Set(e?.cited_ids || []);
  app.innerHTML = `
  <p><a href="#/${Object.keys(PAGE_ROUTE).find(k => PAGE_ROUTE[k] === d.route)}">← Back to ${ROUTES[d.route]}</a></p>
  <h1 data-testid="wo-title">${d.id} · ${esc(d.title)}</h1>
  <div class="row">${routeTag(d.route)}${urgTag(d.urgency)}<span class="tag">${esc(d.category)}</span><span class="tag">${esc(d.building.name)} · Room ${esc(d.room)}</span><span class="tag">Scope: ${esc(d.scope_status)}</span></div>
  <div class="grid2" style="margin-top:12px">
   <div>
    <div class="card"><h2 style="margin-top:0">Description</h2><p data-testid="wo-desc" style="white-space:pre-line">${esc(d.description)}</p>
      <h3>Staff reports (${d.reports.length})</h3>
      ${d.reports.map(r => `<div class="card" data-testid="report-${r.id}" style="background:#fafbfd">
        <div class="row"><b>#${r.id}</b><span class="muted">${new Date(r.created_at).toLocaleString()} · ${esc(r.reporter)}</span>${r.edited ? '<span class="tag">Staff edited Grok draft</span>' : '<span class="tag grok">Grok draft accepted</span>'}</div>
        ${r.photo ? `<img class="photo-thumb" src="/uploads/${esc(r.photo)}" alt="report photo">` : ''}
        <div><b>Note:</b> ${esc(r.note)}</div><div style="white-space:pre-line"><b>Final:</b> [${esc(r.final_category)}] ${esc(r.final_description)}</div>
        ${r.edited ? `<div class="muted" style="white-space:pre-line"><b>Grok's draft:</b> [${esc(r.grok_category)}] ${esc(r.grok_description)}</div>` : ''}</div>`).join('')}
    </div>
    <div class="card"><h2 style="margin-top:0">Who should handle it</h2>
      <div><span class="tag ${d.route_source === 'admin' ? '' : 'grok'}">${d.route_source === 'admin' ? 'Admin decision' : 'Grok'}</span> ${routeTag(d.route)} ${d.route_confidence != null && d.route_source !== 'admin' ? `<span class="muted">confidence ${Math.round(d.route_confidence * 100)}%</span>` : ''}</div>
      <p data-testid="wo-route-reason">${esc(d.route_reason)}</p>
      <label>Required scope items (every quote must include these; one per line)</label>
      <textarea id="req-items" data-testid="req-items">${esc(d.required_items.join('\n'))}</textarea>
      <div class="row" style="margin-top:6px"><button class="small ghost" id="save-req">Save required items</button><button class="small ghost" id="reroute" data-testid="reroute">Ask Grok to re-route</button></div>
      <h3>Confirm scope</h3>
      ${d.scope_status === 'confirmed' ? `<div class="okbox">Scope confirmed: ${esc(d.scope_notes)}</div>` : '<p class="muted">Cause or scope not confirmed yet. Phone calls ask for diagnostic pricing until it is.</p>'}
      <textarea id="scope-notes" data-testid="scope-notes" placeholder="e.g. What the contractor or inspector confirmed on site, and any access equipment needed">${d.scope_status === 'confirmed' ? '' : ''}</textarea>
      <div class="row" style="margin-top:6px"><select id="scope-cat"><option value="">Keep category (${esc(d.category)})</option>${CATS.map(c => `<option>${c}</option>`).join('')}</select>
      <button class="small" id="confirm-scope" data-testid="confirm-scope">Confirm scope & re-run Grok routing + estimate</button></div>
    </div>
    <div class="card"><h2 style="margin-top:0">Cost estimate & ranking</h2>
      <div data-testid="estimate">${e && e.status === 'estimated' ? `<div class="estimate">${money(e.low)}–${money(e.high)} <span class="tag grok">Grok's estimate</span></div><div class="muted" data-testid="estimate-basis">Basis: <b>${basisText(e)}</b>${e.route === 'outsourced' ? ' · outsourced job: not capped to the in-house dataset range' : ''}</div>` : `<div class="estimate"><span class="tag bad" data-testid="insufficient">Insufficient data</span></div>`}
        <p>${esc(e?.rationale)}</p></div>
      ${sel ? `<div class="okbox" data-testid="selected-quote">Selected quote: <b>${money(sel.price)}</b> from ${esc(sel.vendor_name)} ${sel.simulated ? SIM : ''}. The ranking now uses this price. Grok's original estimate (${e && e.status === 'estimated' ? money(e.low) + '–' + money(e.high) : 'insufficient data'}) is kept above for comparison.</div>` : ''}
      ${rankBox(d.rank || d.unranked)}
      <div class="row" style="margin-bottom:8px"><input type="text" id="cost-ov" data-testid="cost-ov" placeholder="Admin internal cost override, $ (optional)" value="${d.cost_override || ''}" style="max-width:260px"><input type="text" id="cost-ov-reason" data-testid="cost-ov-reason" class="grow" placeholder="Reason / source of cost" value="${esc(d.cost_override_reason || '')}"><button class="small ghost" id="set-cost" data-testid="set-cost">Set cost</button></div>
      ${d.cost_override ? `<div class="okbox" data-testid="cost-override-note">Ranking uses the admin-entered cost <b>${money(d.cost_override)}</b>. Grok's estimate above is kept for comparison.</div>` : ''}
      <div class="row"><select id="prio" data-testid="detail-prio"><option value="">No priority override</option>${['critical', 'high', 'low'].map(p => `<option value="${p}" ${d.priority_override === p ? 'selected' : ''}>Override: ${p.toUpperCase()}</option>`).join('')}</select>
        <input type="text" id="prio-reason" class="grow" placeholder="Reason" value="${esc(d.override_reason || '')}"><button class="small ghost" id="set-prio">Set priority</button></div>
      ${e?.assumptions?.length ? `<h3>Assumptions</h3><ul data-testid="assumptions">${e.assumptions.map(a => `<li>${esc(a)}</li>`).join('')}<li>Labor priced at ${money(e.labor_rate_usd)}/h (assumed; the dataset records hours, not rates).</li></ul>` : ''}
      ${e?.benchmarks_used?.length ? `<h3>Sources: public benchmark estimates <span class="tag">ESTIMATES, not quotes</span></h3><table data-testid="benchmarks"><tr><th>Benchmark</th><th>Range</th><th>Excludes</th><th>Source</th></tr>${e.benchmarks_used.map(b => `<tr><td>${esc(b.job)} <span class="muted">(${esc(b.trade)})</span></td><td>${money(b.low)}–${money(b.high)}${b.unit ? ' ' + esc(b.unit) : ''}</td><td>${esc(b.excludes || '—')}</td><td><a href="${esc(b.source_url)}" target="_blank" rel="noopener">${esc(b.source_url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 48))}</a></td></tr>`).join('')}</table><p class="muted" style="font-size:12px">${esc(e.benchmark_label)}</p>` : ''}
      ${e?.comparable_stats ? `<h3>Sources: comparable records ${SIM}</h3><p class="muted">${esc(e.dataset_file)} · patterns: ${esc(e.comparable_patterns.join('; '))}<br>${e.comparable_stats.n} records · P25 ${money(e.comparable_stats.p25)} · median ${money(e.comparable_stats.median)} · P75 ${money(e.comparable_stats.p75)} · P90 ${money(e.comparable_stats.p90)}. Highlighted rows were cited by Grok.${e.comparable_stats.discriminative === false ? ' <b>The dataset cannot distinguish this job type from the average ticket (median within 15% of all tickets).</b>' : ''}</p>
        <div style="max-height:260px;overflow:auto"><table data-testid="sources"><tr><th>Record</th><th>Building</th><th>Date</th><th>Description</th><th>Hours</th><th>Material</th><th>Total</th></tr>
        ${e.sources.map(s => `<tr class="${cited.has(s.id) ? 'cited' : ''}"><td>${esc(s.id)}</td><td>${esc(s.building_id)}</td><td>${esc(s.date)}</td><td>${esc(s.description)}</td><td>${s.labor_hours}</td><td>${money(s.material_usd)}</td><td>${money(s.total_usd)}</td></tr>`).join('')}</table></div>` : ''}
    </div>
   </div>
   <div>
    <div class="card" id="quotes-panel"><h2 style="margin-top:0">Phone quotes</h2>
      ${d.route !== 'outsourced' ? `<p class="muted" data-testid="quotes-locked">Phone quotes are for Outsourced jobs. Move this job to Outsourced to collect quotes.</p>` : `
      <div class="${STATUS?.telephony.simulated ? 'flag' : 'okbox'}" style="font-size:13px" data-testid="tel-status">${esc(STATUS?.telephony.note)}</div>
      <p>Call type for this job: <b data-testid="call-mode">${d.call_mode === 'diagnostic' ? 'Diagnostic pricing (cause not confirmed)' : 'Repair quote (scope confirmed)'}</b></p>
      <h3>Add a number</h3>
      <div class="row"><input type="tel" id="phone-number" data-testid="phone-number" placeholder="+1 617 555 0100" style="width:170px"><input type="text" id="phone-label" data-testid="phone-label" class="grow" placeholder="Label / vendor name">
        <label style="font-weight:400;margin:0"><input type="checkbox" id="phone-mine" data-testid="phone-mine"> My own test number</label><button class="small" id="add-phone" data-testid="add-phone">Add</button></div>
      <div class="row" style="margin-top:8px"><button class="small ghost" id="vendor-search" data-testid="vendor-search">Find local vendors with Grok (live web search)</button> <button class="small ghost" id="seed-vendors" data-testid="seed-vendors">Add suggested Boston ${esc(d.category)} vendors (unverified, not called)</button></div>
      <div id="vendor-search-result"></div>
      <h3>Numbers for ${d.id}</h3>
      ${d.phones.length ? `<table data-testid="phones"><tr><th>Who</th><th>Number</th><th>Approved for ${d.id}</th><th></th></tr>${d.phones.map(p => `<tr data-phone="${p.number}">
        <td>${esc(p.label)} ${p.kind === 'my_test' ? '<span class="tag">My test number</span>' : ''}${p.kind === 'seed_unverified' ? `<span class="tag sim" data-testid="unverified-tag">Unverified, not called</span> <a href="${esc(p.source_url)}" target="_blank" rel="noopener" data-testid="source-link">source</a>` : ''}${p.kind === 'grok_vendor' ? `<span class="tag live">Real vendor · live search</span> <a href="${esc(p.source_url)}" target="_blank" rel="noopener" data-testid="source-link">source</a>` : ''}</td>
        <td>${esc(p.number)}</td>
        <td><label style="font-weight:400;margin:0"><input type="checkbox" data-approve="${p.id}" data-testid="approve-${p.number}" ${p.approved ? 'checked' : ''}> ${p.approved ? '<span class="tag ok">Approved</span>' : '<span class="tag bad">Not approved</span>'}</label></td>
        <td><button class="small" data-call="${p.id}" data-testid="call-${p.number}">Call…</button></td></tr>`).join('')}</table>` : '<p class="muted">No numbers yet.</p>'}
      <p class="muted" style="font-size:12px">Only numbers approved for this work order can be dialed. The server checks this on every call.</p>`}
      ${d.calls.length ? `<h3>Calls</h3>${d.calls.map(c => `<div class="card" style="background:#fafbfd" data-testid="call-${c.status}">
        <div class="row"><b>${esc(c.number)}</b>${c.status === 'blocked' ? '<span class="tag bad">BLOCKED</span>' : `<span class="tag ok">${esc(c.status)}</span>`}${c.simulated ? SIM : ''}<span class="tag">${c.mode === 'diagnostic' ? 'Diagnostic pricing' : 'Repair quote'}</span><span class="muted">${new Date(c.created_at).toLocaleString()}</span></div>
        ${c.error ? `<div class="muted">${esc(c.error)}</div>` : ''}
        ${c.transcript ? `<details class="transcript"><summary>Transcript ${c.simulated ? '(simulated)' : ''}</summary>${c.transcript.map(t => `<div><b>${esc(t.speaker)}:</b> ${esc(t.text)}</div>`).join('')}</details>` : ''}</div>`).join('')}` : ''}
    </div>
    <div class="card"><h2 style="margin-top:0">History</h2><ul class="timeline" data-testid="history">${d.events.map(ev => `<li data-event="${ev.type}"><b>${esc(ev.summary)}</b><div class="muted" style="font-size:12px">${new Date(ev.ts).toLocaleString()} · ${esc(ev.actor)}${ev.detail?.reason && ev.type !== 'routed' ? ' · reason: ' + esc(ev.detail.reason) : ''}${ev.type === 'routed' && ev.detail?.reason ? ' · ' + esc(ev.detail.reason) : ''}</div></li>`).join('')}</ul></div>
   </div>
  </div>
      ${d.quotes.length ? `<div class="card" style="margin-top:4px" id="quotes-card" data-testid="quotes-card"><h2 style="margin-top:0">Quotes for ${d.id}</h2>
        ${d.comparison.scope_difference ? `<div class="flag" data-testid="scope-flag"><b>⚠ Scope difference.</b> ${esc(d.comparison.summary)}</div>` : ''}
        <table data-testid="quotes"><tr><th>Vendor</th><th>Price</th><th>Includes</th><th>Excludes</th><th>Availability</th><th>Required items</th><th></th></tr>
        ${d.quotes.map(q => { const row = d.comparison.rows.find(r => r.quote_id === q.id); const test = q.test_call || row?.test_call; return `<tr data-quote="${q.price}" data-test-call="${test ? '1' : '0'}">
          <td>${esc(q.vendor_name)} ${q.simulated ? SIM : ''}${test ? '<span class="tag sim" data-testid="test-call-tag">Simulated test call</span>' : ''}<div class="muted">${q.quote_type === 'diagnostic' ? 'Diagnostic price' : 'Repair quote'}</div></td><td><b>${money(q.price)}</b></td>
          <td>${q.inclusions.map(esc).join('<br>')}</td><td>${q.exclusions.map(esc).join('<br>')}</td><td>${esc(q.availability)}</td>
          <td>${test ? '<span class="tag sim">Not a comparable</span>' : (row.items.map(i => `<span class="tag ${i.status === 'included' ? 'ok' : 'bad'}">${i.status === 'included' ? '✓' : i.status === 'excluded' ? '✗ excludes' : '? not mentioned'} ${esc(i.item)}</span>`).join('') || '<span class="muted">none set</span>')}</td>
          <td>${d.selected_quote_id === q.id ? '<span class="tag ok">Selected</span>' : test ? '<span class="muted">Cannot select</span>' : `<button class="small" data-select="${q.id}" data-testid="select-quote-${q.price}">Select</button>`}</td></tr>`; }).join('')}</table>
        <p class="muted" style="font-size:12px">${esc(d.comparison.method)}</p></div>` : ''}`;
  const reload = () => renderWO(app, id);
  $('#save-req').onclick = ev => busy(ev.currentTarget, async () => { await api('POST', `/api/workorders/${id}/required-items`, { items: $('#req-items').value.split('\n') }); toast('Saved'); reload(); });
  $('#reroute').onclick = ev => busy(ev.currentTarget, async () => { await api('POST', `/api/workorders/${id}/reroute`); reload(); });
  $('#confirm-scope').onclick = ev => busy(ev.currentTarget, async () => {
    if (!$('#scope-notes').value.trim()) throw new FieldError($('#scope-notes'), 'Describe the confirmed scope before you confirm it.');
    await api('POST', `/api/workorders/${id}/scope`, { scope_notes: $('#scope-notes').value, category: $('#scope-cat').value || undefined }); toast('Scope confirmed; Grok re-routed and re-estimated'); reload();
  }, { field: '#scope-notes' });
  $('#set-cost').onclick = ev => busy(ev.currentTarget, async () => { await api('POST', `/api/workorders/${id}/cost-override`, { amount: $('#cost-ov').value || null, reason: $('#cost-ov-reason').value }); toast('Cost override saved'); reload(); }, { field: '#cost-ov' });
  $('#set-prio').onclick = ev => busy(ev.currentTarget, async () => { await api('POST', `/api/workorders/${id}/priority`, { override: $('#prio').value || null, reason: $('#prio-reason').value }); reload(); });
  $$('[data-select]').forEach(b => b.onclick = () => busy(b, async () => { await api('POST', `/api/workorders/${id}/quotes/${b.dataset.select}/select`); toast('Quote selected; shared ranking updated'); reload(); }));
  if (d.route !== 'outsourced') return;
  $('#add-phone').onclick = ev => busy(ev.currentTarget, async () => {
    const mine = $('#phone-mine').checked;
    await api('POST', `/api/workorders/${id}/phones`, { number: $('#phone-number').value, label: $('#phone-label').value || (mine ? 'My test number' : ''), kind: mine ? 'my_test' : 'manual' });
    toast('Number added (not approved yet)'); reload();
  }, { field: '#phone-number' });
  $('#vendor-search').onclick = ev => busy(ev.currentTarget, async () => {
    const r = await api('POST', `/api/workorders/${id}/vendor-search`);
    toast(r.source === 'grok_live_search' ? `Grok found ${r.data.vendors.length} vendors (${r.added} added, none approved)` : 'Live search unavailable: ' + r.error, r.source !== 'grok_live_search');
    reload();
  });
  $('#seed-vendors').onclick = ev => busy(ev.currentTarget, async () => { const r = await api('POST', `/api/workorders/${id}/seed-vendors`); toast(`${r.added} unverified suggestions added (none approved, none called)`); reload(); });
  $$('[data-approve]').forEach(c => c.onchange = async () => {
    if (c.dataset.inflight) return; c.dataset.inflight = '1'; const want = c.checked; c.disabled = true; clearError(c);
    try { await api('POST', `/api/workorders/${id}/phones/${c.dataset.approve}/approve`, { approved: want }); reload(); }
    catch (e) { c.checked = !want; showError(c, e.message, c.closest('label')); }
    finally { delete c.dataset.inflight; c.disabled = false; }
  });
  $$('[data-call]').forEach(b => b.onclick = () => busy(b, async () => {
    const pv = await api('POST', `/api/workorders/${id}/calls/preview`, { phone_id: +b.dataset.call });
    modal(`<h2 style="margin-top:0">Before dialing</h2>
      <p>Number: <b data-testid="dial-number">${esc(pv.number)}</b> (${esc(pv.label)}) ${pv.approved ? '<span class="tag ok">Approved for this work order</span>' : '<span class="tag bad">NOT approved — the server will block this call</span>'}</p>
      <p>Call type: <b data-testid="dial-mode">${pv.mode === 'diagnostic' ? 'Diagnostic pricing (cause not yet known)' : 'Repair quote (scope confirmed)'}</b> · ${pv.telephony.simulated ? SIM + ' no telephony provider configured' : 'LIVE call via ' + esc(pv.telephony.active)}</p>
      <h3>What Grok will say and ask <span class="tag grok">${pv.script_source === 'grok' ? 'Grok' : 'Template'}</span></h3>
      <div class="transcript" data-testid="dial-script"><p>${esc(pv.script.opening)}</p><ol>${pv.script.questions.map(q => `<li>${esc(q)}</li>`).join('')}</ol><p>${esc(pv.script.closing)}</p></div>
      <div class="row" style="margin-top:12px"><button id="confirm-dial" data-testid="confirm-dial">${pv.telephony.simulated ? 'Dial (simulated call)' : 'Dial now'}</button><button class="ghost" id="cancel-dial">Cancel</button></div><div id="dial-result"></div>`);
    $('#cancel-dial').onclick = closeModal;
    $('#confirm-dial').onclick = ev => busy(ev.currentTarget, async () => {
      try {
        const r = await api('POST', `/api/workorders/${id}/calls`, { phone_id: +b.dataset.call, preview_id: pv.preview_id, token: pv.token });
        closeModal(); toast(`${r.simulated ? 'Simulated call' : 'Call'} complete${r.result ? ': ' + money(r.result.price) : ''}`); reload();
      } catch (e2) {
        if (e2.status === 403) { $('#dial-result').innerHTML = `<div class="flag" data-testid="dial-blocked">${esc(e2.message)}</div><button class="ghost" id="close-blocked">Close</button>`; $('#close-blocked').onclick = () => { closeModal(); reload(); }; }
        else throw e2;
      }
    }).catch(() => {});
  }));
}

$('#modal').onclick = e => { if (e.target.id === 'modal') closeModal(); };
loadStatus().then(render);
