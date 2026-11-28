const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join(__dirname, 'night_guard.db');
const db = new Database(dbPath);

try {
  db.exec(`ALTER TABLE students ADD COLUMN avatar_url TEXT;`);
} catch (e) {}

try {
  db.exec(`ALTER TABLE schedules ADD COLUMN ai_confidence REAL;`);
} catch (e) {}

try {
  db.exec(`ALTER TABLE schedules ADD COLUMN ai_detected_name TEXT;`);
} catch (e) {}

console.log('Migrated face recognition columns successfully!');
