// Reset to a fresh state: empty app database (dataset files are read-only inputs).
const dbm = require('../server/db');
dbm.reset();
console.log('Fresh state: database reset at', dbm.DB_PATH);
