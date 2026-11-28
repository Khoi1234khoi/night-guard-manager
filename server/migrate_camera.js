const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join(__dirname, 'night_guard.db');
const db = new Database(dbPath);

// Nâng cấp bảng:
// 1. Thêm camera_rtsp, camera_status vào bảng posts
// 2. Thêm photo_url, verify_status, verified_by vào bảng schedules
// 3. Tạo bảng checkin_logs để lưu lịch sử quét/chụp ảnh theo ca
try {
  db.exec(`
    ALTER TABLE posts ADD COLUMN camera_url TEXT;
  `);
} catch (e) {}

try {
  db.exec(`
    ALTER TABLE posts ADD COLUMN camera_status TEXT DEFAULT 'ONLINE';
  `);
} catch (e) {}

try {
  db.exec(`
    ALTER TABLE schedules ADD COLUMN snapshot_url TEXT;
  `);
} catch (e) {}

try {
  db.exec(`
    ALTER TABLE schedules ADD COLUMN verify_status TEXT DEFAULT 'PENDING';
  `);
} catch (e) {}

try {
  db.exec(`
    ALTER TABLE schedules ADD COLUMN verify_note TEXT;
  `);
} catch (e) {}

db.exec(`
  CREATE TABLE IF NOT EXISTS camera_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    post_id INTEGER NOT NULL,
    schedule_id INTEGER,
    snapshot_data TEXT, -- Base64 ảnh hoặc đường dẫn ảnh
    detected_person INTEGER DEFAULT 1, -- 1: Có người, 0: Vắng mặt
    captured_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    notes TEXT,
    FOREIGN KEY(post_id) REFERENCES posts(id),
    FOREIGN KEY(schedule_id) REFERENCES schedules(id)
  );
`);

console.log('Database updated with camera monitoring capabilities!');
