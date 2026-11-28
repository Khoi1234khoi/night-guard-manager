const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join(__dirname, 'night_guard.db');
const db = new Database(dbPath);

// Cập nhật lại danh sách lớp chuẩn: Lớp A, Lớp B, Lớp C, Lớp D,...
// Mỗi lớp gồm 28 - 30 học viên để đủ quân số đảm nhiệm 28 vị trí gác (4 ca x 7 vọng) mỗi ngày
db.exec(`
  PRAGMA foreign_keys = OFF;
  DELETE FROM swap_requests;
  DELETE FROM schedules;
  DELETE FROM students;
  PRAGMA foreign_keys = ON;
`);

const insertStudent = db.prepare(`
  INSERT INTO students (student_code, full_name, unit, phone, room, exempt_status)
  VALUES (?, ?, ?, ?, ?, 'ACTIVE')
`);

const classes = ['Lớp Kỹ thuật 1', 'Lớp Kỹ thuật 2', 'Lớp Chỉ huy 1', 'Lớp Chỉ huy 2'];
const hoList = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Huỳnh', 'Phan', 'Vũ', 'Võ', 'Đặng', 'Bùi', 'Đỗ', 'Hồ', 'Ngô', 'Dương'];
const demList = ['Văn', 'Quang', 'Minh', 'Đình', 'Thanh', 'Quốc', 'Hữu', 'Tuấn', 'Hải', 'Bảo', 'Đức', 'Gia'];
const tenList = ['An', 'Bình', 'Cường', 'Dũng', 'Đạt', 'Giang', 'Hải', 'Huy', 'Khánh', 'Long', 'Minh', 'Nam', 'Phúc', 'Quân', 'Sơn', 'Tài', 'Thắng', 'Tùng', 'Vinh', 'Vũ', 'Trọng', 'Bách', 'Kiên', 'Hùng', 'Lâm', 'Hiếu', 'Thịnh', 'Khoa'];

const transaction = db.transaction(() => {
  let codeIndex = 1;

  for (let cIdx = 0; cIdx < classes.length; cIdx++) {
    const className = classes[cIdx];
    // Mỗi lớp tạo 28 học viên (đúng 28 ca gác mỗi đêm: 4 ca x 7 vọng)
    for (let i = 1; i <= 28; i++) {
      const code = `HV${String(codeIndex).padStart(3, '0')}`;
      const ho = hoList[(codeIndex * 3) % hoList.length];
      const dem = demList[(codeIndex * 7) % demList.length];
      const ten = tenList[(i - 1) % tenList.length];
      const fullName = `${ho} ${dem} ${ten}`;
      const room = `P${cIdx + 1}0${Math.floor((i - 1) / 6) + 1}`;
      const phone = `098${String(codeIndex).padStart(7, '0')}`;

      insertStudent.run(code, fullName, className, phone, room);
      codeIndex++;
    }
  }
});

transaction();
console.log('Seeded balanced classes with 28 students per class successfully!');
