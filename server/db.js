const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');

const dbPath = process.env.DB_PATH || path.join(__dirname, 'night_guard.db');
const dbDir = path.dirname(dbPath);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const db = new Database(dbPath);

// Khởi tạo đầy đủ các bảng cơ sở dữ liệu
db.exec(`
  -- Bảng học viên
  CREATE TABLE IF NOT EXISTS students (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_code TEXT UNIQUE NOT NULL,
    full_name TEXT NOT NULL,
    unit TEXT NOT NULL, -- Trung đội / Lớp / Đại đội
    phone TEXT,
    room TEXT,
    exempt_status TEXT DEFAULT 'ACTIVE', -- ACTIVE (sẵn sàng), EXEMPT (miễn gác), TEMPORARY_OFF (nghỉ tạm thời)
    notes TEXT,
    guard_count INTEGER DEFAULT 0,
    avatar_url TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  -- Bảng ca gác (4 ca đêm 21:30 - 05:30)
  CREATE TABLE IF NOT EXISTS shifts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    order_index INTEGER DEFAULT 0
  );

  -- Bảng vị trí / vọng gác (7 vọng gác)
  CREATE TABLE IF NOT EXISTS posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    location_desc TEXT,
    require_count INTEGER DEFAULT 1, -- Số lượng học viên cần cho mỗi ca tại vọng này
    camera_url TEXT,
    camera_status TEXT DEFAULT 'ONLINE'
  );

  -- Bảng lịch gác phân công (Schedules)
  CREATE TABLE IF NOT EXISTS schedules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL, -- YYYY-MM-DD
    shift_id INTEGER NOT NULL,
    post_id INTEGER NOT NULL,
    student_id INTEGER NOT NULL,
    status TEXT DEFAULT 'SCHEDULED', -- SCHEDULED, CHECKED_IN, COMPLETED, ABSENT, SWAPPED
    checkin_time DATETIME,
    notes TEXT,
    snapshot_url TEXT,
    verify_status TEXT DEFAULT 'PENDING',
    verify_note TEXT,
    ai_confidence REAL,
    ai_detected_name TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(shift_id) REFERENCES shifts(id),
    FOREIGN KEY(post_id) REFERENCES posts(id),
    FOREIGN KEY(student_id) REFERENCES students(id)
  );

  -- Bảng yêu cầu đổi ca gác
  CREATE TABLE IF NOT EXISTS swap_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    request_student_id INTEGER NOT NULL,
    target_student_id INTEGER NOT NULL,
    from_schedule_id INTEGER NOT NULL,
    to_schedule_id INTEGER,
    reason TEXT,
    status TEXT DEFAULT 'PENDING', -- PENDING, APPROVED, REJECTED
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(request_student_id) REFERENCES students(id),
    FOREIGN KEY(target_student_id) REFERENCES students(id),
    FOREIGN KEY(from_schedule_id) REFERENCES schedules(id)
  );

  -- Bảng nhật ký camera giám sát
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

  -- Bảng tài khoản người dùng (users)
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

// Đảm bảo tương thích với các file DB cũ còn thiếu cột mới
const safeAlterStatements = [
  "ALTER TABLE students ADD COLUMN avatar_url TEXT;",
  "ALTER TABLE posts ADD COLUMN camera_url TEXT;",
  "ALTER TABLE posts ADD COLUMN camera_status TEXT DEFAULT 'ONLINE';",
  "ALTER TABLE schedules ADD COLUMN snapshot_url TEXT;",
  "ALTER TABLE schedules ADD COLUMN verify_status TEXT DEFAULT 'PENDING';",
  "ALTER TABLE schedules ADD COLUMN verify_note TEXT;",
  "ALTER TABLE schedules ADD COLUMN ai_confidence REAL;",
  "ALTER TABLE schedules ADD COLUMN ai_detected_name TEXT;"
];

for (const sql of safeAlterStatements) {
  try {
    db.exec(sql);
  } catch (e) {
    // Cột đã tồn tại
  }
}

// Seed 4 ca gác đêm chuẩn (21:30 - 05:30) nếu chưa có
const checkShifts = db.prepare("SELECT COUNT(*) as count FROM shifts").get();
if (checkShifts.count === 0) {
  const insertShift = db.prepare("INSERT INTO shifts (name, start_time, end_time, order_index) VALUES (?, ?, ?, ?)");
  const seedShifts = db.transaction(() => {
    insertShift.run('Ca 1', '21:30', '23:30', 1);
    insertShift.run('Ca 2', '23:30', '01:30', 2);
    insertShift.run('Ca 3', '01:30', '03:30', 3);
    insertShift.run('Ca 4', '03:30', '05:30', 4);
  });
  seedShifts();
}

// Seed 7 vọng gác chuẩn nếu chưa có
const checkPosts = db.prepare("SELECT COUNT(*) as count FROM posts").get();
if (checkPosts.count === 0) {
  const insertPost = db.prepare(
    "INSERT INTO posts (name, location_desc, require_count, camera_url, camera_status) VALUES (?, ?, ?, ?, ?)"
  );
  const seedPosts = db.transaction(() => {
    insertPost.run('Cổng 1', 'Cổng gác số 1', 1, null, 'ONLINE');
    insertPost.run('Cổng 2', 'Cổng gác số 2', 1, null, 'ONLINE');
    insertPost.run('Cổng 3', 'Cổng gác số 3', 1, null, 'ONLINE');
    insertPost.run('Nhà xe cán bộ', 'Khu vực bãi đỗ và nhà để xe cán bộ', 1, null, 'ONLINE');
    insertPost.run('Nhà hiệu bộ', 'Khu nhà làm việc Ban Giám hiệu / Chỉ huy', 1, null, 'ONLINE');
    insertPost.run('Bệnh xá', 'Khu vực trạm y tế / bệnh xá đơn vị', 1, null, 'ONLINE');
    insertPost.run('Sau nhà hiệu bộ', 'Khu vực sân sau và hành lang sau nhà hiệu bộ', 1, null, 'ONLINE');
  });
  seedPosts();
}

// Seed danh sách học viên mặc định lớp B5D14 nếu chưa có
const checkStudents = db.prepare("SELECT COUNT(*) as count FROM students").get();
if (checkStudents.count === 0) {
  const insertStudent = db.prepare(`
    INSERT INTO students (student_code, full_name, unit, phone, room, exempt_status)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const defaultStudents = [
    ['HV999', 'Phạm Trần Hoài An', 'B5D14', '0980000059', 'P105E4', 'ACTIVE'],
    ['HV148', 'Đỗ Minh Hiếu #2', 'B5D14', '', '', 'ACTIVE'],
    ['HV149', 'Trần Mạnh Chiến #2', 'B5D14', '', '', 'ACTIVE'],
    ['HV150', 'Dương Quốc Chỉnh #3', 'B5D14', '', '', 'ACTIVE'],
    ['HV151', 'Lưu Khánh Duy #4', 'B5D14', '', '', 'ACTIVE'],
    ['HV152', 'Nguyễn Tùng Dương #5', 'B5D14', '', '', 'ACTIVE'],
    ['HV153', 'Vũ Thị Thuỳ Dương #6', 'B5D14', '', '', 'ACTIVE'],
    ['HV154', 'Nguyễn Thanh Minh Hiếu #7', 'B5D14', '', '', 'ACTIVE'],
    ['HV155', 'Hồ Văn Hòa', 'B5D14', '', '', 'ACTIVE'],
    ['HV156', 'Vũ Quang Huy', 'B5D14', '', '', 'ACTIVE'],
    ['HV157', 'Trần Minh Khôi', 'B5D14', '', '', 'ACTIVE'],
    ['HV158', 'Trần Hải Lâm', 'B5D14', '', '', 'ACTIVE'],
    ['HV159', 'Hoàng Ngọc Khánh Linh', 'B5D14', '', '', 'ACTIVE'],
    ['HV160', 'Đỗ Hoài Nam', 'B5D14', '', '', 'ACTIVE'],
    ['HV161', 'Phạm Minh Nguyên', 'B5D14', '', '', 'ACTIVE'],
    ['HV162', 'Lê Hồng Nhân', 'B5D14', '', '', 'ACTIVE'],
    ['HV163', 'Phạm Thế Nhật', 'B5D14', '', '', 'ACTIVE'],
    ['HV164', 'Nguyễn Tấn Phát', 'B5D14', '', '', 'ACTIVE'],
    ['HV165', 'Đỗ Bá Sơn', 'B5D14', '', '', 'ACTIVE'],
    ['HV166', 'Nguyễn Thanh Tùng', 'B5D14', '', '', 'ACTIVE'],
    ['HV167', 'Lê Chí Thanh', 'B5D14', '', '', 'ACTIVE'],
    ['HV168', 'Lê Xuân Thành', 'B5D14', '', '', 'ACTIVE'],
    ['HV169', 'Nguyễn Văn Thành', 'B5D14', '', '', 'ACTIVE'],
    ['HV170', 'Trần Thị Thanh Thảo', 'B5D14', '', '', 'ACTIVE'],
    ['HV171', 'Võ Anh Thư', 'B5D14', '', '', 'ACTIVE'],
    ['HV172', 'Vũ Trường Vĩ', 'B5D14', '', '', 'ACTIVE']
  ];

  const seedStudents = db.transaction(() => {
    for (const s of defaultStudents) {
      insertStudent.run(...s);
    }
  });
  seedStudents();
}

// Đảm bảo tài khoản quản trị mặc định (admin / admin123) và tài khoản học viên luôn tồn tại
const adminUser = db.prepare("SELECT id FROM users WHERE username = 'admin'").get();
if (!adminUser) {
  db.prepare(`
    INSERT INTO users (username, password, full_name, role)
    VALUES ('admin', 'admin123', 'Trực Ban Đơn Vị (Quản trị)', 'ADMIN')
  `).run();
}

const syncUsersTx = db.transaction(() => {
  const studentsWithoutUser = db.prepare(`
    SELECT s.id, s.student_code, s.full_name
    FROM students s
    LEFT JOIN users u ON u.student_id = s.id
    WHERE u.id IS NULL
  `).all();

  const insertUser = db.prepare(`
    INSERT OR IGNORE INTO users (username, password, full_name, role, student_id)
    VALUES (?, '123456', ?, 'STUDENT', ?)
  `);

  for (const st of studentsWithoutUser) {
    insertUser.run(st.student_code.toLowerCase(), st.full_name, st.id);
  }
});
syncUsersTx();

module.exports = db;
