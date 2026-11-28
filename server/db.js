const fs = require('fs');
const path = require('path');

const DATABASE_URL = process.env.DATABASE_URL ? process.env.DATABASE_URL.trim() : '';
const isPostgres = Boolean(DATABASE_URL);

let pgPool = null;
let sqliteDb = null;

if (isPostgres) {
  const { Pool } = require('pg');
  const isLocalPg = DATABASE_URL.includes('localhost') || DATABASE_URL.includes('127.0.0.1');
  pgPool = new Pool({
    connectionString: DATABASE_URL,
    ssl: isLocalPg ? false : { rejectUnauthorized: false },
    max: 10,
    idleTimeoutMillis: 30000
  });
} else {
  const Database = require('better-sqlite3');
  const dbPath = process.env.DB_PATH || path.join(__dirname, 'night_guard.db');
  const dbDir = path.dirname(dbPath);
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }
  sqliteDb = new Database(dbPath);
  sqliteDb.pragma('foreign_keys = ON');
}

// Chuyển placeholder ? sang $1, $2, ... cho PostgreSQL (bỏ qua dấu ? bên trong chuỗi '...')
function toPgParams(sql) {
  let index = 0;
  let inSingleQuote = false;
  let out = '';
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      inSingleQuote = !inSingleQuote;
      out += ch;
    } else if (ch === '?' && !inSingleQuote) {
      index++;
      out += `$${index}`;
    } else {
      out += ch;
    }
  }
  return out;
}

function makeClient(pgClient) {
  return {
    isPostgres,

    async get(sql, ...params) {
      if (isPostgres) {
        const res = await pgClient.query(toPgParams(sql), params);
        return res.rows[0];
      }
      return sqliteDb.prepare(sql).get(...params);
    },

    async all(sql, ...params) {
      if (isPostgres) {
        const res = await pgClient.query(toPgParams(sql), params);
        return res.rows;
      }
      return sqliteDb.prepare(sql).all(...params);
    },

    async run(sql, ...params) {
      if (isPostgres) {
        const res = await pgClient.query(toPgParams(sql), params);
        return {
          changes: res.rowCount || 0,
          lastInsertRowid: res.rows && res.rows[0] && res.rows[0].id !== undefined ? res.rows[0].id : null
        };
      }
      const info = sqliteDb.prepare(sql).run(...params);
      return {
        changes: info.changes,
        lastInsertRowid: info.lastInsertRowid
      };
    },

    async insert(sql, ...params) {
      if (isPostgres) {
        const hasReturning = /\bRETURNING\b/i.test(sql);
        const pgSql = toPgParams(hasReturning ? sql : `${sql.replace(/;\s*$/, '')} RETURNING id`);
        const res = await pgClient.query(pgSql, params);
        return res.rows && res.rows[0] ? res.rows[0].id : null;
      }
      const info = sqliteDb.prepare(sql).run(...params);
      return info.lastInsertRowid;
    },

    async exec(sql) {
      if (isPostgres) {
        await pgClient.query(sql);
      } else {
        sqliteDb.exec(sql);
      }
    }
  };
}

const rootClient = makeClient(pgPool);

async function transaction(fn) {
  if (isPostgres) {
    const client = await pgPool.connect();
    const tx = makeClient(client);
    try {
      await client.query('BEGIN');
      const result = await fn(tx);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } else {
    sqliteDb.exec('BEGIN');
    try {
      const result = await fn(rootClient);
      sqliteDb.exec('COMMIT');
      return result;
    } catch (err) {
      sqliteDb.exec('ROLLBACK');
      throw err;
    }
  }
}

async function syncSequences(tx = rootClient) {
  if (!isPostgres) return;
  const tables = ['students', 'shifts', 'posts', 'schedules', 'swap_requests', 'camera_logs', 'users', 'incidents'];
  for (const t of tables) {
    await tx.exec(
      `SELECT setval(pg_get_serial_sequence('${t}', 'id'), COALESCE((SELECT MAX(id) FROM ${t}), 1), true);`
    );
  }
}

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

async function initDb() {
  const idCol = isPostgres ? 'SERIAL PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
  const tsCol = isPostgres ? 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP' : 'DATETIME DEFAULT CURRENT_TIMESTAMP';
  const realCol = isPostgres ? 'DOUBLE PRECISION' : 'REAL';

  await rootClient.exec(`
    CREATE TABLE IF NOT EXISTS students (
      id ${idCol},
      student_code TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      unit TEXT NOT NULL,
      phone TEXT,
      room TEXT,
      exempt_status TEXT DEFAULT 'ACTIVE',
      notes TEXT,
      guard_count INTEGER DEFAULT 0,
      avatar_url TEXT,
      created_at ${tsCol}
    );

    CREATE TABLE IF NOT EXISTS shifts (
      id ${idCol},
      name TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      order_index INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS posts (
      id ${idCol},
      name TEXT NOT NULL,
      location_desc TEXT,
      require_count INTEGER DEFAULT 1,
      camera_url TEXT,
      camera_status TEXT DEFAULT 'ONLINE'
    );

    CREATE TABLE IF NOT EXISTS schedules (
      id ${idCol},
      date TEXT NOT NULL,
      shift_id INTEGER NOT NULL REFERENCES shifts(id),
      post_id INTEGER NOT NULL REFERENCES posts(id),
      student_id INTEGER NOT NULL REFERENCES students(id),
      status TEXT DEFAULT 'SCHEDULED',
      checkin_time TEXT,
      notes TEXT,
      snapshot_url TEXT,
      verify_status TEXT DEFAULT 'PENDING',
      verify_note TEXT,
      ai_confidence ${realCol},
      ai_detected_name TEXT,
      attendance_status TEXT DEFAULT 'PENDING',
      late_minutes INTEGER DEFAULT 0,
      checkout_time TEXT,
      handover_note TEXT,
      created_at ${tsCol}
    );

    CREATE TABLE IF NOT EXISTS incidents (
      id ${idCol},
      post_id INTEGER NOT NULL REFERENCES posts(id),
      schedule_id INTEGER REFERENCES schedules(id),
      student_id INTEGER REFERENCES students(id),
      reporter_name TEXT NOT NULL,
      severity TEXT DEFAULT 'HIGH',
      description TEXT NOT NULL,
      status TEXT DEFAULT 'OPEN',
      resolved_by TEXT,
      resolved_at TEXT,
      created_at ${tsCol}
    );

    CREATE TABLE IF NOT EXISTS swap_requests (
      id ${idCol},
      request_student_id INTEGER NOT NULL REFERENCES students(id),
      target_student_id INTEGER NOT NULL REFERENCES students(id),
      from_schedule_id INTEGER NOT NULL REFERENCES schedules(id),
      to_schedule_id INTEGER,
      reason TEXT,
      status TEXT DEFAULT 'PENDING',
      created_at ${tsCol}
    );

    CREATE TABLE IF NOT EXISTS camera_logs (
      id ${idCol},
      post_id INTEGER NOT NULL REFERENCES posts(id),
      schedule_id INTEGER REFERENCES schedules(id),
      snapshot_data TEXT,
      detected_person INTEGER DEFAULT 1,
      captured_at TEXT,
      notes TEXT
    );

    CREATE TABLE IF NOT EXISTS users (
      id ${idCol},
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL DEFAULT '123456',
      full_name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'STUDENT',
      student_id INTEGER REFERENCES students(id),
      created_at ${tsCol}
    );
  `);

  // Bổ sung cột mới cho cả SQLite lẫn PostgreSQL nếu DB đã tồn tại từ trước
  const safeAlters = isPostgres
    ? [
        "ALTER TABLE schedules ADD COLUMN IF NOT EXISTS attendance_status TEXT DEFAULT 'PENDING';",
        "ALTER TABLE schedules ADD COLUMN IF NOT EXISTS late_minutes INTEGER DEFAULT 0;",
        "ALTER TABLE schedules ADD COLUMN IF NOT EXISTS checkout_time TEXT;",
        "ALTER TABLE schedules ADD COLUMN IF NOT EXISTS handover_note TEXT;"
      ]
    : [
        "ALTER TABLE students ADD COLUMN avatar_url TEXT;",
        "ALTER TABLE posts ADD COLUMN camera_url TEXT;",
        "ALTER TABLE posts ADD COLUMN camera_status TEXT DEFAULT 'ONLINE';",
        "ALTER TABLE schedules ADD COLUMN snapshot_url TEXT;",
        "ALTER TABLE schedules ADD COLUMN verify_status TEXT DEFAULT 'PENDING';",
        "ALTER TABLE schedules ADD COLUMN verify_note TEXT;",
        "ALTER TABLE schedules ADD COLUMN ai_confidence REAL;",
        "ALTER TABLE schedules ADD COLUMN ai_detected_name TEXT;",
        "ALTER TABLE schedules ADD COLUMN attendance_status TEXT DEFAULT 'PENDING';",
        "ALTER TABLE schedules ADD COLUMN late_minutes INTEGER DEFAULT 0;",
        "ALTER TABLE schedules ADD COLUMN checkout_time TEXT;",
        "ALTER TABLE schedules ADD COLUMN handover_note TEXT;"
      ];
  for (const sql of safeAlters) {
    try {
      await rootClient.exec(sql);
    } catch (e) {}
  }

  // Seed 4 ca đêm chuẩn (21:30 - 05:30)
  const checkShifts = await rootClient.get('SELECT COUNT(*) as count FROM shifts');
  if (Number(checkShifts.count) === 0) {
    await transaction(async (tx) => {
      await tx.run('INSERT INTO shifts (name, start_time, end_time, order_index) VALUES (?, ?, ?, ?)', 'Ca 1', '21:30', '23:30', 1);
      await tx.run('INSERT INTO shifts (name, start_time, end_time, order_index) VALUES (?, ?, ?, ?)', 'Ca 2', '23:30', '01:30', 2);
      await tx.run('INSERT INTO shifts (name, start_time, end_time, order_index) VALUES (?, ?, ?, ?)', 'Ca 3', '01:30', '03:30', 3);
      await tx.run('INSERT INTO shifts (name, start_time, end_time, order_index) VALUES (?, ?, ?, ?)', 'Ca 4', '03:30', '05:30', 4);
    });
  }

  // Seed 7 vọng gác chuẩn
  const checkPosts = await rootClient.get('SELECT COUNT(*) as count FROM posts');
  if (Number(checkPosts.count) === 0) {
    await transaction(async (tx) => {
      const initialPosts = [
        ['Cổng 1', 'Cổng gác số 1'],
        ['Cổng 2', 'Cổng gác số 2'],
        ['Cổng 3', 'Cổng gác số 3'],
        ['Nhà xe cán bộ', 'Khu vực bãi đỗ và nhà để xe cán bộ'],
        ['Nhà hiệu bộ', 'Khu nhà làm việc Ban Giám hiệu / Chỉ huy'],
        ['Bệnh xá', 'Khu vực trạm y tế / bệnh xá đơn vị'],
        ['Sau nhà hiệu bộ', 'Khu vực sân sau và hành lang sau nhà hiệu bộ']
      ];
      for (const [name, desc] of initialPosts) {
        await tx.run(
          'INSERT INTO posts (name, location_desc, require_count, camera_url, camera_status) VALUES (?, ?, 1, NULL, ?)',
          name, desc, 'ONLINE'
        );
      }
    });
  }

  // Seed học viên mặc định lớp B5D14 nếu chưa có
  const checkStudents = await rootClient.get('SELECT COUNT(*) as count FROM students');
  if (Number(checkStudents.count) === 0) {
    await transaction(async (tx) => {
      for (const s of defaultStudents) {
        await tx.run(
          'INSERT INTO students (student_code, full_name, unit, phone, room, exempt_status) VALUES (?, ?, ?, ?, ?, ?)',
          ...s
        );
      }
    });
  }

  // Đảm bảo tài khoản admin và tài khoản học viên luôn tồn tại
  const adminUser = await rootClient.get("SELECT id FROM users WHERE username = 'admin'");
  if (!adminUser) {
    await rootClient.run(
      "INSERT INTO users (username, password, full_name, role) VALUES ('admin', 'admin123', 'Trực Ban Đơn Vị (Quản trị)', 'ADMIN') ON CONFLICT (username) DO NOTHING"
    );
  }

  const studentsWithoutUser = await rootClient.all(`
    SELECT s.id, s.student_code, s.full_name
    FROM students s
    LEFT JOIN users u ON u.student_id = s.id
    WHERE u.id IS NULL
  `);

  if (studentsWithoutUser.length > 0) {
    await transaction(async (tx) => {
      for (const st of studentsWithoutUser) {
        await tx.run(
          "INSERT INTO users (username, password, full_name, role, student_id) VALUES (?, '123456', ?, 'STUDENT', ?) ON CONFLICT (username) DO NOTHING",
          st.student_code.toLowerCase(),
          st.full_name,
          st.id
        );
      }
    });
  }

  console.log(`[DB] Connected & initialized (${isPostgres ? 'PostgreSQL Persistent' : 'SQLite Local'})`);
}

module.exports = {
  isPostgres,
  get: (...args) => rootClient.get(...args),
  all: (...args) => rootClient.all(...args),
  run: (...args) => rootClient.run(...args),
  insert: (...args) => rootClient.insert(...args),
  exec: (...args) => rootClient.exec(...args),
  transaction,
  syncSequences,
  initDb
};
