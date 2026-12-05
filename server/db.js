const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const fs = require('fs');

const VAR_DIR = process.env.VAR_DIR || path.join(__dirname, '..', 'var');
const DB_PATH = process.env.DB_PATH || path.join(VAR_DIR, 'app.db');
const UPLOAD_DIR = path.join(VAR_DIR, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const SCHEMA = `
CREATE TABLE IF NOT EXISTS work_orders (
  id TEXT PRIMARY KEY, building_id TEXT, room TEXT, title TEXT, description TEXT, category TEXT,
  urgency TEXT, hazards TEXT, affected_area TEXT, dataset_patterns TEXT,
  scope_status TEXT DEFAULT 'unclear', scope_notes TEXT, required_items TEXT DEFAULT '[]',
  route TEXT, route_reason TEXT, route_confidence REAL, route_source TEXT,
  estimate TEXT, original_estimate TEXT, selected_quote_id INTEGER,
  priority_override TEXT, override_reason TEXT, cost_override REAL, cost_override_reason TEXT, status TEXT DEFAULT 'Open',
  created_at TEXT, updated_at TEXT);
CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT, wo_id TEXT, building_id TEXT, room TEXT, reporter TEXT, note TEXT,
  photo TEXT, grok_description TEXT, grok_category TEXT, final_description TEXT, final_category TEXT,
  edited INTEGER, grok_source TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, wo_id TEXT, ts TEXT, type TEXT, actor TEXT, summary TEXT, detail TEXT);
CREATE TABLE IF NOT EXISTS phones (
  id INTEGER PRIMARY KEY AUTOINCREMENT, wo_id TEXT, label TEXT, number TEXT, kind TEXT, vendor_name TEXT,
  source_url TEXT, approved INTEGER DEFAULT 0, approved_at TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS calls (
  id INTEGER PRIMARY KEY AUTOINCREMENT, wo_id TEXT, phone_id INTEGER, number TEXT, mode TEXT, script TEXT,
  status TEXT, provider TEXT, simulated INTEGER, transcript TEXT, error TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS quotes (
  id INTEGER PRIMARY KEY AUTOINCREMENT, wo_id TEXT, call_id INTEGER, vendor_name TEXT, number TEXT, quote_type TEXT,
  price REAL, inclusions TEXT, exclusions TEXT, availability TEXT, source TEXT, simulated INTEGER, created_at TEXT);
CREATE TABLE IF NOT EXISTS grok_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT, purpose TEXT, model TEXT, ok INTEGER, ms INTEGER, error TEXT);
CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS idempotency_keys (
  key TEXT PRIMARY KEY, fingerprint TEXT NOT NULL, status INTEGER NOT NULL, response TEXT NOT NULL, created_at TEXT NOT NULL);
`;

let db;
function open() {
  db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode=WAL;');
  db.exec(SCHEMA);
  const cols = db.prepare('PRAGMA table_info(work_orders)').all().map(c => c.name);
  for (const [c, t] of [['cost_override', 'REAL'], ['cost_override_reason', 'TEXT'], ['urgency_reason', 'TEXT'], ['urgency_source', 'TEXT'], ['needs_inspection', 'INTEGER DEFAULT 0'], ['notified_at', 'TEXT'], ['notified_team', 'TEXT'], ['urgency_evidence', 'TEXT']])
    if (!cols.includes(c)) db.exec(`ALTER TABLE work_orders ADD COLUMN ${c} ${t};`);
  return db;
}
function get() { return db || open(); }
function reset() {
  if (db) { db.close(); db = null; }
  for (const f of [DB_PATH, DB_PATH + '-wal', DB_PATH + '-shm']) if (fs.existsSync(f)) fs.rmSync(f);
  for (const f of fs.readdirSync(UPLOAD_DIR)) fs.rmSync(path.join(UPLOAD_DIR, f));
  open();
  get().prepare('INSERT INTO meta (k,v) VALUES (?,?)').run('seeded_at', new Date().toISOString());
}
module.exports = { get, reset, DB_PATH, UPLOAD_DIR, VAR_DIR };
