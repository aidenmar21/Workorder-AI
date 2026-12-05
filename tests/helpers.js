const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const ROOT = path.join(__dirname, '..');

async function startServer(port, varDir, env = {}) {
  varDir = varDir || fs.mkdtempSync(path.join(os.tmpdir(), 'sf-'));
  const proc = spawn(process.execPath, [path.join(ROOT, 'server', 'app.js')], { env: { ...process.env, PORT: String(port), VAR_DIR: varDir, DEMO_MODE: '0', ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; proc.stdout.on('data', d => log += d); proc.stderr.on('data', d => log += d);
  const base = `http://localhost:${port}`;
  for (let i = 0; i < 100; i++) {
    try { const r = await fetch(base + '/api/status'); if (r.ok) return { proc, base, varDir, log: () => log }; } catch {}
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error('server did not start: ' + log);
}
function stop(s) { return new Promise(r => { s.proc.once('exit', r); s.proc.kill(); }); }

function client(base) {
  const req = async (method, p, body) => {
    const r = await fetch(base + p, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    return { status: r.status, body: j };
  };
  return {
    get: p => req('GET', p), post: (p, b) => req('POST', p, b || {}),
    async analyze(room, note, photoFile) {
      const fd = new FormData();
      fd.append('building_id', 'BPS-049'); fd.append('room', room); fd.append('note', note);
      if (photoFile) fd.append('photo', new Blob([fs.readFileSync(photoFile)], { type: 'image/jpeg' }), path.basename(photoFile));
      const r = await fetch(base + '/api/reports/analyze', { method: 'POST', body: fd });
      return r.json();
    },
  };
}
module.exports = { startServer, stop, client, ROOT };
