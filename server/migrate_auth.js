const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join(__dirname, 'night_guard.db');
const db = new Database(dbPath);

// Bảng tài khoản người dùng (users)
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL DEFAULT '123456',
    full_name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'STUDENT', -- 'ADMIN' (quản trị/trực ban), 'STUDENT' (học viên)
    student_id INTEGER, -- Liên kết với bảng students nếu là học viên
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(student_id) REFERENCES students(id)
  );
`);

// Tạo tài khoản Admin mặc định nếu chưa có
const admin = db.prepare("SELECT * FROM users WHERE username = 'admin'").get();
if (!admin) {
  db.prepare(`
    INSERT INTO users (username, password, full_name, role)
    VALUES ('admin', 'admin123', 'Trực Ban Đơn Vị (Quản trị)', 'ADMIN')
  `).run();
}

// Đồng bộ tự động tài khoản đăng nhập cho toàn bộ học viên theo mã học viên
const students = db.prepare("SELECT * FROM students").all();
const insertUser = db.prepare(`
  INSERT OR IGNORE INTO users (username, password, full_name, role, student_id)
  VALUES (?, '123456', ?, 'STUDENT', ?)
`);

const tx = db.transaction(() => {
  for (const st of students) {
    insertUser.run(st.student_code.toLowerCase(), st.full_name, st.id);
  }
});
tx();

console.log('Migrated auth users table and synced all students as login accounts successfully!');
