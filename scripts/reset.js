#!/usr/bin/env node
// Reset to a fresh state (empty app database; dataset files are read-only inputs).
// If a server is running for this VAR_DIR (var/server.json) or on $PORT (default 3000),
// this calls POST /api/admin/reset so the live DatabaseSync handle is closed and reopened
// in-process. Unlinking the files from a second process cannot close that handle and
// would leave :3000 serving stale data or crash the server.
// If no server is reachable, the files are reset directly.
const fs = require('fs');
const path = require('path');
const dbm = require('../server/db');

if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to reset: NODE_ENV=production. Reset is a developer tool and is disabled in production.');
  process.exit(1);
}

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.RESET_HOST || '127.0.0.1';

function runningInfo() {
  const infoPath = path.join(dbm.VAR_DIR, 'server.json');
  if (fs.existsSync(infoPath)) {
    try {
      const info = JSON.parse(fs.readFileSync(infoPath, 'utf8'));
      if (info.pid) { process.kill(info.pid, 0); return info; }
    } catch {}
  }
  return { port: PORT, pid: null };
}

async function resetViaHttp(port) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 5000);
  try {
    const res = await fetch(`http://${HOST}:${port}/api/admin/reset`, { method: 'POST', signal: ctrl.signal });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) { const e = new Error(body.error || `HTTP ${res.status}`); e.fromServer = true; throw e; }
    return body;
  } finally { clearTimeout(t); }
}

(async () => {
  const info = runningInfo();
  const port = Number(info.port || PORT);
  try {
    await resetViaHttp(port);
    console.log(`Fresh state: reset via the running server at http://${HOST}:${port}` +
      (info.pid ? ` (pid ${info.pid})` : '') + `. Database: ${dbm.DB_PATH}`);
  } catch (e) {
    // A server answered but refused (for example reset is disabled there): never fall back to deleting its files.
    if (e.fromServer) { console.error(`Reset refused by the running server on port ${port}: ${e.message}`); process.exit(1); }
    dbm.reset();
    console.log(`Fresh state: database files reset at ${dbm.DB_PATH} (no reachable server on port ${port}: ${e.message})`);
  }
})().catch(e => { console.error(e); process.exit(1); });
