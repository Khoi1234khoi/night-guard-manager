const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join(__dirname, 'night_guard.db');
const db = new Database(dbPath);

db.exec(`
  PRAGMA foreign_keys = OFF;

  DELETE FROM swap_requests;
  DELETE FROM schedules;

  -- 7 Vọng gác chuẩn theo yêu cầu thực tế của đơn vị
  DELETE FROM posts;
  INSERT INTO posts (id, name, location_desc, require_count) VALUES
    (1, 'Cổng 1', 'Cổng gác số 1', 1),
    (2, 'Cổng 2', 'Cổng gác số 2', 1),
    (3, 'Cổng 3', 'Cổng gác số 3', 1),
    (4, 'Nhà xe cán bộ', 'Khu vực bãi đỗ và nhà để xe cán bộ', 1),
    (5, 'Nhà hiệu bộ', 'Khu nhà làm việc Ban Giám hiệu / Chỉ huy', 1),
    (6, 'Bệnh xá', 'Khu vực trạm y tế / bệnh xá đơn vị', 1),
    (7, 'Sau nhà hiệu bộ', 'Khu vực sân sau và hành lang sau nhà hiệu bộ', 1);

  PRAGMA foreign_keys = ON;
`);

console.log('Updated 7 specific posts successfully!');
