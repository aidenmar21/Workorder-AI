// Thin xAI (Grok) client. The API key is read from XAI_API_KEY and never logged.
const MODEL = process.env.GROK_MODEL || 'grok-4.20-0309-non-reasoning';
const SEARCH_MODEL = process.env.GROK_SEARCH_MODEL || MODEL;
const BASE = process.env.XAI_BASE_URL || 'https://api.x.ai/v1';
let logFn = () => {};
function setLogger(fn) { logFn = fn; }
function available() { return !!process.env.XAI_API_KEY; }

async function post(pathname, body, purpose, timeoutMs = 90000) {
  if (!available()) throw new Error('XAI_API_KEY not set');
  const t0 = Date.now();
  const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(BASE + pathname, {
      method: 'POST', signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.XAI_API_KEY}` },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`xAI HTTP ${res.status}: ${text.slice(0, 300)}`);
    logFn({ purpose, model: body.model, ok: 1, ms: Date.now() - t0, error: null });
    return JSON.parse(text);
  } catch (e) {
    const msg = String(e.message || e).replace(process.env.XAI_API_KEY || '\u0000', '[redacted]');
    logFn({ purpose, model: body.model, ok: 0, ms: Date.now() - t0, error: msg });
    throw new Error(msg);
  } finally { clearTimeout(timer); }
}

function extractJSON(s) {
  try { return JSON.parse(s); } catch {}
  const m = s.match(/```(?:json)?\s*([\s\S]*?)```/); if (m) { try { return JSON.parse(m[1]); } catch {} }
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  const a2 = s.indexOf('['), b2 = s.lastIndexOf(']');
  if (a2 >= 0 && (a < 0 || a2 < a)) { try { return JSON.parse(s.slice(a2, b2 + 1)); } catch {} }
  if (a >= 0) return JSON.parse(s.slice(a, b + 1));
  throw new Error('No JSON in Grok response');
}

// Chat completion returning parsed JSON. `image` is an optional data: URL.
async function json(purpose, system, user, image) {
  const content = image ? [{ type: 'image_url', image_url: { url: image, detail: 'high' } }, { type: 'text', text: user }] : user;
  const body = { model: MODEL, temperature: 0.1, response_format: { type: 'json_object' },
    messages: [{ role: 'system', content: system + '\nRespond with a single JSON object only.' }, { role: 'user', content }] };
  let lastErr;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const d = await post('/chat/completions', body, purpose);
      return extractJSON(d.choices[0].message.content);
    } catch (e) { lastErr = e; }
  }
  throw lastErr;
}

// Responses API with live web search. Returns {text, sources[]}.
async function webSearch(purpose, prompt) {
  const d = await post('/responses', { model: SEARCH_MODEL, input: [{ role: 'user', content: prompt }], tools: [{ type: 'web_search' }] }, purpose, 180000);
  const sources = new Set(); let text = '';
  for (const o of d.output || []) {
    if (o.type === 'web_search_call') for (const s of o.action?.sources || []) if (s.url) sources.add(s.url);
    if (o.type === 'message') for (const c of o.content || []) {
      if (c.type === 'output_text') { text += c.text; for (const a of c.annotations || []) if (a.url) sources.add(a.url); }
    }
  }
  return { text, sources: [...sources] };
}

module.exports = { json, webSearch, extractJSON, available, setLogger, MODEL, SEARCH_MODEL };
