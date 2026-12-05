// Minimal MCP client (Streamable HTTP transport) for a phone-calling MCP server.
// Configure in .env:
//   CALL_MCP_URL         the server's MCP endpoint, e.g. https://example.com/mcp   (setting this turns real calls on)
//   CALL_MCP_API_KEY     sent as "Authorization: Bearer <key>" (optional)
//   CALL_MCP_TOOL        name of the tool that places a call (optional; otherwise the first tool named like call/dial/phone)
//   CALL_MCP_EXTRA_ARGS  JSON merged into the tool arguments, e.g. {"voice":"female"} (optional)
// The number and the script are filled into the tool's own input fields by name (phone/number/to → number;
// task/prompt/instructions/script/message → what to say). The key is read from the environment and never logged.
const PROTOCOL = '2025-03-26';
let session = null, initialized = false, nextId = 1;

const configured = () => !!process.env.CALL_MCP_URL;

async function rpc(method, params, notify = false) {
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
  if (process.env.CALL_MCP_API_KEY) headers.Authorization = `Bearer ${process.env.CALL_MCP_API_KEY}`;
  if (session) headers['Mcp-Session-Id'] = session;
  const body = notify ? { jsonrpc: '2.0', method, params } : { jsonrpc: '2.0', id: nextId++, method, params };
  const res = await fetch(process.env.CALL_MCP_URL, { method: 'POST', headers, body: JSON.stringify(body),
    signal: AbortSignal.timeout(Number(process.env.CALL_MCP_TIMEOUT_MS || 600000)) });
  const sid = res.headers.get('mcp-session-id'); if (sid) session = sid;
  const text = await res.text();
  const clean = s => String(s).replace(process.env.CALL_MCP_API_KEY || '\u0000', '[redacted]');
  if (!res.ok) { if (res.status === 404 && session) { session = null; initialized = false; } throw new Error(clean(`MCP HTTP ${res.status}: ${text.slice(0, 300)}`)); }
  if (notify) return null;
  let msg = null;
  if ((res.headers.get('content-type') || '').includes('text/event-stream')) {
    for (const line of text.split('\n')) {
      if (!line.startsWith('data:')) continue;
      try { const j = JSON.parse(line.slice(5).trim()); if (j.id === body.id) msg = j; } catch {}
    }
  } else if (text.trim()) msg = JSON.parse(text);
  if (!msg) throw new Error(`MCP: no response to ${method}`);
  if (msg.error) throw new Error(clean(`MCP error on ${method}: ${msg.error.message}`));
  return msg.result;
}

async function connect() {
  if (initialized) return;
  await rpc('initialize', { protocolVersion: PROTOCOL, capabilities: {}, clientInfo: { name: 'workorder-ai', version: '1.0.0' } });
  await rpc('notifications/initialized', {}, true);
  initialized = true;
}

const scriptText = s => [s.opening, 'Ask these questions and note the answers:', ...(s.questions || []).map((q, i) => `${i + 1}. ${q}`), s.closing].filter(Boolean).join('\n');

const PHONE_KEY = /phone|number|^to$|recipient|callee|destination/i;
// Pick the tool that STARTS a call: named like call/dial/phone, takes a phone number, and isn't a list/status/end tool.
function pickTool(tools) {
  const want = process.env.CALL_MCP_TOOL;
  if (want) return tools.find(t => t.name === want);
  const score = t => {
    const props = Object.keys((t.inputSchema && t.inputSchema.properties) || {});
    if (!/call|dial|phone/i.test(t.name) || /list|get|status|history|log|end|cancel|hang|transcript|recording/i.test(t.name)) return -1;
    return (props.some(k => PHONE_KEY.test(k)) ? 2 : 0) + (/make|start|place|create|outbound|initiate|dial/i.test(t.name) ? 1 : 0);
  };
  return tools.map(t => [score(t), t]).filter(([s]) => s >= 0).sort((a, b) => b[0] - a[0])[0]?.[1];
}

// Map our values onto the tool's own argument names.
function buildArgs(schema, number, script) {
  const props = (schema && schema.properties) || {};
  const required = (schema && schema.required) || [];
  const args = {};
  for (const k of Object.keys(props)) {
    if (PHONE_KEY.test(k)) args[k] = number;
    else if (/first.?(sentence|message)|greeting|opening/i.test(k)) args[k] = script.opening;
    else if (/task|prompt|instruction|script|objective|message|goal|purpose|context/i.test(k)) args[k] = scriptText(script);
  }
  if (!Object.keys(props).length) Object.assign(args, { to: number, task: scriptText(script) });
  try { Object.assign(args, JSON.parse(process.env.CALL_MCP_EXTRA_ARGS || '{}')); } catch { throw new Error('CALL_MCP_EXTRA_ARGS is not valid JSON'); }
  const missing = required.filter(k => args[k] === undefined);
  if (missing.length) throw new Error(`MCP call tool needs arguments we can't fill: ${missing.join(', ')}. Add them to CALL_MCP_EXTRA_ARGS.`);
  return args;
}

async function placeCall({ number, script }) {
  try { await connect(); } catch (e) { initialized = false; session = null; throw e; }
  const tools = (await rpc('tools/list', {})).tools || [];
  const want = process.env.CALL_MCP_TOOL;
  const tool = pickTool(tools);
  if (!tool) throw new Error(`MCP: no phone-call tool found${want ? ` named "${want}"` : ''}. Tools on the server: ${tools.map(t => t.name).join(', ') || 'none'}. Set CALL_MCP_TOOL in .env.`);
  const r = await rpc('tools/call', { name: tool.name, arguments: buildArgs(tool.inputSchema, number, script) });
  const text = (r.content || []).filter(c => c.type === 'text').map(c => c.text).join('\n');
  if (r.isError) throw new Error(`MCP tool ${tool.name} failed: ${text.slice(0, 300)}`);
  return { tool: tool.name, text: text || (r.structuredContent ? JSON.stringify(r.structuredContent) : '') };
}

module.exports = { configured, placeCall, buildArgs, pickTool, scriptText };
