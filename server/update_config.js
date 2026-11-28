const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join(__dirname, 'night_guard.db');
const db = new Database(dbPath);

db.exec(`
  PRAGMA foreign_keys = OFF;

  DELETE FROM swap_requests;
  DELETE FROM schedules;

  DELETE FROM shifts;
  INSERT INTO shifts (id, name, start_time, end_time, order_index) VALUES
    (1, 'Ca 1', '21:30', '23:30', 1),
    (2, 'Ca 2', '23:30', '01:30', 2),
    (3, 'Ca 3', '01:30', '03:30', 3),
    (4, 'Ca 4', '03:30', '05:30', 4);

  DELETE FROM posts;
  INSERT INTO posts (id, name, location_desc, require_count) VALUES
    (1, 'Vọng 1 - Cổng chính', 'Cổng gác Barie chính của đơn vị', 1),
    (2, 'Vọng 2 - Cổng phụ', 'Trạm gác số 2 và cổng phụ phía Tây', 1),
    (3, 'Vọng 3 - Khu Ký túc xá', 'Tuần tra hành lang và sảnh KTX', 1),
    (4, 'Vọng 4 - Giảng đường', 'Khu phòng học và nhà ban chỉ huy', 1),
    (5, 'Vọng 5 - Kho vũ khí & Vật tư', 'Khu vực kho kỹ thuật chuyên dụng', 1),
    (6, 'Vọng 6 - Nhà ăn & Bếp', 'Khu vực nhà ăn và chế biến', 1),
    (7, 'Vọng 7 - Khuôn viên thao trường', 'Khu vực bãi tập và đường biên', 1);

  PRAGMA foreign_keys = ON;
`);

const count = db.prepare("SELECT COUNT(*) as c FROM students").get().c;
if (count < 35) {
  const insertStudent = db.prepare(`
    INSERT OR IGNORE INTO students (student_code, full_name, unit, phone, room, exempt_status)
    VALUES (?, ?, ?, ?, ?, 'ACTIVE')
  `);
  for (let i = count + 1; i <= 35; i++) {
    const code = `HV${String(i).padStart(3, '0')}`;
    const unitNum = Math.floor((i - 1) / 10) + 1;
    const roomNum = `P${unitNum}0${((i - 1) % 5) + 1}`;
    insertStudent.run(code, `Học viên ${i}`, `Trung đội ${unitNum}`, `0912345${String(i).padStart(3, '0')}`, roomNum);
  }
}

console.log('Update shifts and posts successful!');
