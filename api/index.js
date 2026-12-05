// Vercel serverless entry: runs the Express app from server/app.js.
// Vercel's filesystem is read-only except /tmp, so data lives there (it resets on cold starts).
process.env.VAR_DIR = process.env.VAR_DIR || '/tmp/workorder-ai';

const app = require('../server/app');
const dbm = require('../server/db');
const sample = require('../server/seed');

dbm.get();
if (process.env.DEMO_MODE !== '0') {
  try { sample.seed(); } catch (e) { console.error('seed failed', e); }
}

module.exports = app;
