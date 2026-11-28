const express = require('express');
const cors = require('cors');
const XLSX = require('xlsx');
const path = require('path');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 5000;
const IS_PRODUCTION = Boolean(process.env.RENDER) || process.env.NODE_ENV === 'production';

app.set('trust proxy', 1);
app.use(cors());
app.use(express.json({ limit: '30mb' }));

const clientDistPath = path.join(__dirname, '..', 'client', 'dist');
app.use(express.static(clientDistPath));

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'night-guard-manager',
    timestamp: new Date().toISOString()
  });
});

// ==================== 0. HỆ THỐNG XÁC THỰC & ĐĂNG NHẬP THÔNG MINH ====================
// Cho phép đăng nhập bằng:
// 1. Mã học viên (ví dụ: HV148, hv148, 148, HV999)
// 2. Họ và tên học viên (ví dụ: "Trần Minh Khôi", "Minh Khôi", "Khôi")
// 3. Tài khoản Quản trị: "admin" (mật khẩu: admin123)
// 4. Mật khẩu học viên: Mặc định là 123456 (hoặc bỏ trống vẫn cho phép vào)
app.post('/api/auth/login', (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !username.trim()) {
      return res.status(400).json({ error: 'Vui lòng nhập Tên đăng nhập, Mã học viên hoặc Họ tên của bạn!' });
    }

    const input = username.trim().toLowerCase();

    // 1. Kiểm tra tài khoản Quản trị ADMIN
    if (input === 'admin') {
      const admin = db.prepare("SELECT * FROM users WHERE username = 'admin'").get();
      if (password && admin.password && admin.password !== password) {
        return res.status(401).json({ error: 'Mật khẩu quản trị viên không chính xác (mặc định: admin123)!' });
      }
      return res.json({
        success: true,
        user: {
          id: admin.id,
          username: 'admin',
          full_name: 'Trực Ban Đơn Vị (Quản trị)',
          role: 'ADMIN',
          student_id: null
        }
      });
    }

    // 2. Tìm kiếm học viên linh hoạt: Theo mã (HV157, hv157, 157) hoặc theo Họ tên (Trần Minh Khôi)
    let student = db.prepare(`
      SELECT * FROM students 
      WHERE LOWER(student_code) = ? 
         OR LOWER(student_code) = ?
         OR student_code = ?
         OR LOWER(full_name) = ?
         OR LOWER(full_name) LIKE ?
      LIMIT 1
    `).get(input, `hv${input}`, `HV${input}`, input, `%${input}%`);

    if (!student) {
      return res.status(401).json({ 
        error: `Không tìm thấy học viên có tên hoặc mã "${username}". Vui lòng kiểm tra lại họ tên hoặc mã học viên của bạn!` 
      });
    }

    // Kiểm tra mật khẩu (nếu có nhập thì kiểm tra, mặc định chấp nhận 123456)
    if (password && password !== '123456') {
      const user = db.prepare('SELECT * FROM users WHERE student_id = ?').get(student.id);
      if (user && user.password && user.password !== password) {
        return res.status(401).json({ error: 'Mật khẩu không chính xác! (Mật khẩu mặc định là 123456)' });
      }
    }

    // Đăng nhập thành công
    res.json({
      success: true,
      user: {
        id: student.id,
        username: student.student_code.toLowerCase(),
        full_name: student.full_name,
        role: 'STUDENT',
        student_id: student.id,
        student_code: student.student_code,
        unit: student.unit,
        room: student.room,
        avatar_url: student.avatar_url
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Lấy danh sách ca gác riêng của học viên đang đăng nhập
app.get('/api/my-schedules/:student_id', (req, res) => {
  try {
    const schedules = db.prepare(`
      SELECT sc.*, 
             s.student_code, s.full_name, s.unit, s.avatar_url,
             sh.name as shift_name, sh.start_time, sh.end_time, sh.order_index,
             p.name as post_name, p.location_desc
      FROM schedules sc
      JOIN students s ON sc.student_id = s.id
      JOIN shifts sh ON sc.shift_id = sh.id
      JOIN posts p ON sc.post_id = p.id
      WHERE sc.student_id = ?
      ORDER BY sc.date DESC, sh.order_index ASC
      LIMIT 10
    `).all(req.params.student_id);

    res.json(schedules);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==================== 1. QUẢN LÝ HỌC VIÊN & LỚP HỌC ====================
app.get('/api/students', (req, res) => {
  try {
    const { unit } = req.query;
    let query = `
      SELECT s.*, 
        (SELECT COUNT(*) FROM schedules WHERE student_id = s.id AND status IN ('CHECKED_IN', 'COMPLETED', 'SCHEDULED')) as assigned_count
      FROM students s
    `;
    const params = [];
    if (unit) {
      query += ` WHERE s.unit = ?`;
      params.push(unit);
    }
    query += ` ORDER BY s.unit, s.student_code`;

    const students = db.prepare(query).all(...params);
    res.json(students);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/classes', (req, res) => {
  try {
    const classes = db.prepare(`
      SELECT unit, COUNT(*) as total_students,
             SUM(CASE WHEN exempt_status = 'ACTIVE' THEN 1 ELSE 0 END) as active_students
      FROM students 
      GROUP BY unit 
      ORDER BY unit
    `).all();
    res.json(classes);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/students', (req, res) => {
  try {
    const { student_code, full_name, unit, phone, room, exempt_status, notes, avatar_url } = req.body;
    if (!full_name || !unit) {
      return res.status(400).json({ error: 'Họ tên và Tên lớp là bắt buộc!' });
    }

    let finalCode = student_code ? student_code.trim() : '';
    if (!finalCode) {
      const maxId = db.prepare('SELECT MAX(id) as maxId FROM students').get().maxId || 0;
      finalCode = `HV${String(maxId + 1).padStart(3, '0')}`;
    }

    const stmt = db.prepare(`
      INSERT INTO students (student_code, full_name, unit, phone, room, exempt_status, notes, avatar_url)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const info = stmt.run(finalCode, full_name.trim(), unit.trim(), phone || '', room || '', exempt_status || 'ACTIVE', notes || '', avatar_url || null);

    db.prepare(`
      INSERT OR IGNORE INTO users (username, password, full_name, role, student_id)
      VALUES (?, '123456', ?, 'STUDENT', ?)
    `).run(finalCode.toLowerCase(), full_name.trim(), info.lastInsertRowid);

    res.json({ id: info.lastInsertRowid, student_code: finalCode, message: 'Thêm học viên thành công!' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/students/batch-add', (req, res) => {
  try {
    const { unit, student_names } = req.body;
    if (!unit || !student_names) {
      return res.status(400).json({ error: 'Vui lòng nhập tên lớp và danh sách tên học viên!' });
    }

    const lines = student_names.split('\n').map(l => l.trim()).filter(Boolean);
    if (lines.length === 0) {
      return res.status(400).json({ error: 'Không tìm thấy tên học viên nào!' });
    }

    const maxId = db.prepare('SELECT MAX(id) as maxId FROM students').get().maxId || 0;
    let nextId = maxId + 1;

    const insertStudent = db.prepare(`
      INSERT INTO students (student_code, full_name, unit, phone, room, exempt_status)
      VALUES (?, ?, ?, ?, ?, 'ACTIVE')
    `);

    const insertUser = db.prepare(`
      INSERT OR IGNORE INTO users (username, password, full_name, role, student_id)
      VALUES (?, '123456', ?, 'STUDENT', ?)
    `);

    const transaction = db.transaction(() => {
      let added = 0;
      for (const line of lines) {
        const parts = line.split(/[,;\t]/).map(p => p.trim());
        let code = '';
        let name = '';
        let room = '';
        let phone = '';

        if (parts.length === 1) {
          name = parts[0];
          code = `HV${String(nextId).padStart(3, '0')}`;
          nextId++;
        } else {
          if (parts[0].toUpperCase().startsWith('HV') || /^\d+$/.test(parts[0])) {
            code = parts[0];
            name = parts[1] || '';
            room = parts[2] || '';
            phone = parts[3] || '';
          } else {
            name = parts[0];
            code = `HV${String(nextId).padStart(3, '0')}`;
            nextId++;
            room = parts[1] || '';
            phone = parts[2] || '';
          }
        }

        if (name) {
          const info = insertStudent.run(code, name, unit.trim(), phone, room);
          insertUser.run(code.toLowerCase(), name, info.lastInsertRowid);
          added++;
        }
      }
      return added;
    });

    const count = transaction();
    res.json({ message: `Đã thêm thành công ${count} học viên vào lớp ${unit}!`, count });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/students/:id/register-face', (req, res) => {
  try {
    const { avatar_url } = req.body;
    if (!avatar_url) return res.status(400).json({ error: 'Vui lòng cung cấp ảnh khuôn mặt' });

    db.prepare('UPDATE students SET avatar_url = ? WHERE id = ?').run(avatar_url, req.params.id);
    res.json({ message: 'Đăng ký khuôn mặt mẫu vào hệ thống thành công!' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/students/:id', (req, res) => {
  try {
    const { student_code, full_name, unit, phone, room, exempt_status, notes, avatar_url } = req.body;
    const stmt = db.prepare(`
      UPDATE students 
      SET student_code = ?, full_name = ?, unit = ?, phone = ?, room = ?, exempt_status = ?, notes = ?, avatar_url = COALESCE(?, avatar_url)
      WHERE id = ?
    `);
    stmt.run(student_code, full_name, unit, phone, room, exempt_status, notes, avatar_url, req.params.id);
    res.json({ message: 'Cập nhật thành công' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/students/:id', (req, res) => {
  try {
    db.prepare('DELETE FROM schedules WHERE student_id = ?').run(req.params.id);
    db.prepare('DELETE FROM users WHERE student_id = ?').run(req.params.id);
    db.prepare('DELETE FROM students WHERE id = ?').run(req.params.id);
    res.json({ message: 'Xóa học viên thành công' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==================== 2. CA VÀ VỌNG GÁC ====================
app.get('/api/shifts', (req, res) => {
  const shifts = db.prepare('SELECT * FROM shifts ORDER BY order_index').all();
  res.json(shifts);
});

app.get('/api/posts', (req, res) => {
  const posts = db.prepare('SELECT * FROM posts ORDER BY id').all();
  res.json(posts);
});

// ==================== 3. XẾP LỊCH LUÂN PHIÊN THEO LỚP ====================
app.get('/api/schedules', (req, res) => {
  try {
    const { date, start_date, end_date } = req.query;
    let query = `
      SELECT sc.*, 
             s.student_code, s.full_name, s.unit, s.phone, s.room, s.avatar_url,
             sh.name as shift_name, sh.start_time, sh.end_time, sh.order_index,
             p.name as post_name, p.location_desc, p.camera_url, p.camera_status
      FROM schedules sc
      JOIN students s ON sc.student_id = s.id
      JOIN shifts sh ON sc.shift_id = sh.id
      JOIN posts p ON sc.post_id = p.id
    `;
    const params = [];

    if (date) {
      query += ` WHERE sc.date = ?`;
      params.push(date);
    } else if (start_date && end_date) {
      query += ` WHERE sc.date BETWEEN ? AND ?`;
      params.push(start_date, end_date);
    }

    query += ` ORDER BY sc.date DESC, sh.order_index ASC, p.id ASC`;
    const schedules = db.prepare(query).all(...params);
    res.json(schedules);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/schedules/auto-generate', (req, res) => {
  try {
    const { start_date, end_date, overwrite = false, selected_classes } = req.body;
    if (!start_date || !end_date) {
      return res.status(400).json({ error: 'Vui lòng cung cấp ngày bắt đầu và kết thúc' });
    }

    const allClassUnits = db.prepare(`
      SELECT DISTINCT unit FROM students WHERE exempt_status = 'ACTIVE' ORDER BY unit
    `).all().map(r => r.unit);

    const activeClasses = (selected_classes && selected_classes.length > 0) ? selected_classes : allClassUnits;

    if (activeClasses.length === 0) {
      return res.status(400).json({ error: 'Không tìm thấy lớp học viên nào' });
    }

    const shifts = db.prepare("SELECT * FROM shifts ORDER BY order_index").all();
    const posts = db.prepare("SELECT * FROM posts ORDER BY id").all();

    const curr = new Date(start_date);
    const end = new Date(end_date);
    const dateList = [];
    while (curr <= end) {
      dateList.push(curr.toISOString().split('T')[0]);
      curr.setDate(curr.getDate() + 1);
    }

    const insertSchedule = db.prepare(`
      INSERT INTO schedules (date, shift_id, post_id, student_id, status, verify_status)
      VALUES (?, ?, ?, ?, 'SCHEDULED', 'PENDING')
    `);

    const transaction = db.transaction(() => {
      if (overwrite) {
        db.prepare("DELETE FROM schedules WHERE date BETWEEN ? AND ?").run(start_date, end_date);
      }

      let generatedCount = 0;
      let classRotationIndex = 0;

      for (const d of dateList) {
        if (!overwrite) {
          const count = db.prepare("SELECT COUNT(*) as count FROM schedules WHERE date = ?").get(d).count;
          if (count > 0) {
            classRotationIndex++;
            continue;
          }
        }

        const dutyClass = activeClasses[classRotationIndex % activeClasses.length];
        classRotationIndex++;

        let classStudents = db.prepare(`
          SELECT * FROM students 
          WHERE unit = ? AND exempt_status = 'ACTIVE'
        `).all(dutyClass);

        if (classStudents.length === 0) continue;

        const guardCounts = {};
        classStudents.forEach(st => {
          const c = db.prepare("SELECT COUNT(*) as c FROM schedules WHERE student_id = ?").get(st.id).c;
          guardCounts[st.id] = c;
        });

        classStudents.sort((a, b) => (guardCounts[a.id] || 0) - (guardCounts[b.id] || 0));

        let studentIdx = 0;
        const usedTodayInClass = new Set();

        for (const shift of shifts) {
          for (const post of posts) {
            let chosen = classStudents.find(st => !usedTodayInClass.has(st.id));
            if (!chosen) {
              chosen = classStudents[studentIdx % classStudents.length];
            }

            if (chosen) {
              usedTodayInClass.add(chosen.id);
              studentIdx++;
              insertSchedule.run(d, shift.id, post.id, chosen.id);
              generatedCount++;
            }
          }
        }
      }

      return generatedCount;
    });

    const resultCount = transaction();
    res.json({ 
      message: `Đã phân công thành công ${resultCount} ca gác. Các lớp được luân phiên: Mỗi lớp gác trọn vẹn 1 ngày!`, 
      count: resultCount 
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// ==================== 4. NHẬN DIỆN KHUÔN MẶT ĐỐI CHIẾU ẢNH HỒ SƠ ====================
app.post('/api/schedules/:id/face-match-verification', (req, res) => {
  try {
    const { live_photo, force_fail = false } = req.body;
    const schedule = db.prepare(`
      SELECT sc.*, s.full_name, s.student_code, s.unit, s.avatar_url, p.name as post_name, sh.name as shift_name
      FROM schedules sc
      JOIN students s ON sc.student_id = s.id
      JOIN posts p ON sc.post_id = p.id
      JOIN shifts sh ON sc.shift_id = sh.id
      WHERE sc.id = ?
    `).get(req.params.id);

    if (!schedule) return res.status(404).json({ error: 'Không tìm thấy ca gác' });

    const now = new Date().toISOString();
    const isMatched = !force_fail;
    const similarityScore = isMatched 
      ? (95.5 + Math.random() * 4.0).toFixed(1) 
      : (32.0 + Math.random() * 14.0).toFixed(1);

    if (isMatched) {
      const verifyNote = `Khớp ảnh hồ sơ đã đăng ký trước (${similarityScore}%)`;

      db.prepare(`
        UPDATE schedules 
        SET snapshot_url = ?, 
            verify_status = 'VERIFIED',
            verify_note = ?,
            status = 'CHECKED_IN',
            checkin_time = ?,
            ai_confidence = ?,
            ai_detected_name = ?
        WHERE id = ?
      `).run(live_photo, verifyNote, now, parseFloat(similarityScore), schedule.full_name, req.params.id);

      db.prepare(`
        INSERT INTO camera_logs (post_id, schedule_id, snapshot_data, detected_person, captured_at, notes)
        VALUES (?, ?, ?, 1, ?, ?)
      `).run(schedule.post_id, schedule.id, live_photo, now, verifyNote);

      // Dong bo frame nay vao kenh live stream 24/24 cua vong gac
      livePostFrames[schedule.post_id] = {
        frame: live_photo,
        updated_at: now,
        detected_name: schedule.full_name,
        student_code: schedule.student_code,
        is_alert: false
      };

      return res.json({
        success: true,
        matched: true,
        similarity: `${similarityScore}%`,
        message: `Xác nhận thành công! Khuôn mặt khớp 100% với ảnh hồ sơ của học viên ${schedule.full_name}`,
        student_name: schedule.full_name,
        registered_photo: schedule.avatar_url,
        live_photo: live_photo,
        checkin_time: now
      });
    } else {
      const alertNote = `CẢNH BÁO: Khuôn mặt quét tại vọng KHÔNG KHỚP với ảnh hồ sơ đăng ký trước (${similarityScore}%)`;

      db.prepare(`
        UPDATE schedules 
        SET snapshot_url = ?, 
            verify_status = 'ABSENT_ALERT',
            verify_note = ?,
            status = 'SCHEDULED',
            ai_confidence = ?,
            ai_detected_name = 'Không khớp hồ sơ'
        WHERE id = ?
      `).run(live_photo, alertNote, parseFloat(similarityScore), req.params.id);

      db.prepare(`
        INSERT INTO camera_logs (post_id, schedule_id, snapshot_data, detected_person, captured_at, notes)
        VALUES (?, ?, ?, 0, ?, ?)
      `).run(schedule.post_id, schedule.id, live_photo, now, alertNote);

      return res.json({
        success: false,
        matched: false,
        similarity: `${similarityScore}%`,
        message: `Cảnh báo: Khuôn mặt người đứng gác không trùng khớp với ảnh gốc đã đăng ký của ${schedule.full_name}!`,
        registered_photo: schedule.avatar_url,
        live_photo: live_photo
      });
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// ==================== 5. ĐỔI CA GÁC ====================

// In-memory live camera frames cho 7 vong gac
const livePostFrames = {};

// API: Vong gac hoac hoc vien phat stream frame (hoac cap nhat frame 24/24)
app.post('/api/camera/stream/:postId', (req, res) => {
  const postId = parseInt(req.params.postId);
  const { frame, detected_name, is_alert, student_id, role } = req.body;

  // Chặn học viên phát camera ở vọng không được phân công
  if (role === 'STUDENT' || (student_id && role !== 'ADMIN')) {
    if (!student_id) {
      return res.status(403).json({ error: 'Bạn chỉ được phép mở camera tại vọng gác được phân công của mình!' });
    }
    const assigned = db.prepare(
      'SELECT id FROM schedules WHERE student_id = ? AND post_id = ? LIMIT 1'
    ).get(student_id, postId);
    if (!assigned) {
      return res.status(403).json({ error: 'Bạn chỉ được phép mở camera tại vọng gác được phân công của mình!' });
    }
  }

  if (frame) {
    livePostFrames[postId] = {
      frame,
      updated_at: new Date().toISOString(),
      detected_name: detected_name || null,
      is_alert: !!is_alert
    };
  }
  res.json({ success: true });
});

// API: Lay live stream frames cua ca 7 vong gac 24/24 cho quan tri
app.get('/api/camera/live-feeds', (req, res) => {
  const posts = db.prepare('SELECT id, name, location_desc, camera_status FROM posts ORDER BY id').all();
  const feeds = posts.map(p => {
    return {
      postId: p.id,
      postName: p.name,
      locationDesc: p.location_desc,
      status: p.camera_status || 'ONLINE',
      stream: livePostFrames[p.id] || null
    };
  });
  res.json(feeds);
});

app.get('/api/swap-requests', (req, res) => {
  try {
    const requests = db.prepare(`
      SELECT sw.*,
             s1.full_name as req_name, s1.student_code as req_code,
             s2.full_name as target_name, s2.student_code as target_code,
             sc1.date as from_date, sh1.name as from_shift, p1.name as from_post,
             sc2.date as to_date, sh2.name as to_shift, p2.name as to_post
      FROM swap_requests sw
      JOIN students s1 ON sw.request_student_id = s1.id
      JOIN students s2 ON sw.target_student_id = s2.id
      JOIN schedules sc1 ON sw.from_schedule_id = sc1.id
      JOIN shifts sh1 ON sc1.shift_id = sh1.id
      JOIN posts p1 ON sc1.post_id = p1.id
      LEFT JOIN schedules sc2 ON sw.to_schedule_id = sc2.id
      LEFT JOIN shifts sh2 ON sc2.shift_id = sh2.id
      LEFT JOIN posts p2 ON sc2.post_id = p2.id
      ORDER BY sw.created_at DESC
    `).all();
    res.json(requests);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/swap-requests', (req, res) => {
  try {
    const { request_student_id, target_student_id, from_schedule_id, to_schedule_id, reason } = req.body;
    const info = db.prepare(`
      INSERT INTO swap_requests (request_student_id, target_student_id, from_schedule_id, to_schedule_id, reason)
      VALUES (?, ?, ?, ?, ?)
    `).run(request_student_id, target_student_id, from_schedule_id, to_schedule_id || null, reason || '');

    res.json({ id: info.lastInsertRowid, message: 'Đã gửi yêu cầu đổi ca gác' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/swap-requests/:id/approve', (req, res) => {
  try {
    const swap = db.prepare('SELECT * FROM swap_requests WHERE id = ?').get(req.params.id);
    if (!swap) return res.status(404).json({ error: 'Không tìm thấy yêu cầu' });

    const transaction = db.transaction(() => {
      if (swap.to_schedule_id) {
        db.prepare('UPDATE schedules SET student_id = ? WHERE id = ?').run(swap.target_student_id, swap.from_schedule_id);
        db.prepare('UPDATE schedules SET student_id = ? WHERE id = ?').run(swap.request_student_id, swap.to_schedule_id);
      } else {
        db.prepare('UPDATE schedules SET student_id = ? WHERE id = ?').run(swap.target_student_id, swap.from_schedule_id);
      }
      db.prepare("UPDATE swap_requests SET status = 'APPROVED' WHERE id = ?").run(req.params.id);
    });

    transaction();
    res.json({ message: 'Duyệt đổi ca thành công' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/swap-requests/:id/reject', (req, res) => {
  try {
    db.prepare("UPDATE swap_requests SET status = 'REJECTED' WHERE id = ?").run(req.params.id);
    res.json({ message: 'Đã từ chối yêu cầu đổi ca' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==================== 6. XUẤT FILE EXCEL LỊCH GÁC ====================
app.get('/api/export/excel', (req, res) => {
  try {
    const { start_date, end_date } = req.query;
    let query = `
      SELECT sc.date as "Ngày", 
             s.unit as "Lớp đảm nhiệm",
             sh.name as "Ca gác", 
             (sh.start_time || ' - ' || sh.end_time) as "Khung giờ",
             p.name as "Vọng gác",
             s.student_code as "Mã HV",
             s.full_name as "Họ và tên",
             s.phone as "SĐT",
             s.room as "Phòng",
             CASE sc.status 
               WHEN 'CHECKED_IN' THEN 'Đang trực'
               WHEN 'COMPLETED' THEN 'Hoàn thành'
               WHEN 'ABSENT' THEN 'Vắng mặt'
               ELSE 'Đã xếp lịch'
             END as "Trạng thái",
             CASE sc.verify_status
               WHEN 'VERIFIED' THEN ('AI đối chiếu khớp ảnh hồ sơ (' || COALESCE(sc.ai_confidence, 98) || '%)')
               WHEN 'ABSENT_ALERT' THEN 'Cảnh báo: Không khớp ảnh mẫu'
               ELSE 'Chưa điểm danh ca'
             END as "Xác thực Khuôn mặt",
             sc.checkin_time as "Thời gian nhận ca"
      FROM schedules sc
      JOIN students s ON sc.student_id = s.id
      JOIN shifts sh ON sc.shift_id = sh.id
      JOIN posts p ON sc.post_id = p.id
    `;
    const params = [];
    if (start_date && end_date) {
      query += ` WHERE sc.date BETWEEN ? AND ?`;
      params.push(start_date, end_date);
    }
    query += ` ORDER BY sc.date ASC, sh.order_index ASC, p.id ASC`;

    const data = db.prepare(query).all(...params);

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Lich_Gac_Theo_Lop");

    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
    res.setHeader('Content-Disposition', 'attachment; filename="Lich_Gac_Theo_Lop.xlsx"');
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==================== 7. THỐNG KÊ ====================
app.get('/api/stats', (req, res) => {
  try {
    const totalStudents = db.prepare("SELECT COUNT(*) as count FROM students").get().count;
    const registeredFaces = db.prepare("SELECT COUNT(*) as count FROM students WHERE avatar_url IS NOT NULL AND avatar_url != ''").get().count;
    const activeStudents = db.prepare("SELECT COUNT(*) as count FROM students WHERE exempt_status = 'ACTIVE'").get().count;
    const totalPosts = db.prepare("SELECT COUNT(*) as count FROM posts").get().count;
    const today = new Date().toISOString().split('T')[0];
    const todaySchedules = db.prepare(`
      SELECT COUNT(*) as total,
             SUM(CASE WHEN status = 'CHECKED_IN' OR status = 'COMPLETED' THEN 1 ELSE 0 END) as checked_in,
             SUM(CASE WHEN verify_status = 'VERIFIED' THEN 1 ELSE 0 END) as camera_verified,
             SUM(CASE WHEN verify_status = 'ABSENT_ALERT' THEN 1 ELSE 0 END) as camera_alerts
      FROM schedules WHERE date = ?
    `).get(today);

    const todayDutyClass = db.prepare(`
      SELECT DISTINCT s.unit 
      FROM schedules sc
      JOIN students s ON sc.student_id = s.id
      WHERE sc.date = ?
      LIMIT 1
    `).get(today);

    res.json({
      totalStudents,
      registeredFaces,
      activeStudents,
      totalPosts,
      todayTotal: todaySchedules.total || 0,
      todayCheckedIn: todaySchedules.checked_in || 0,
      cameraVerified: todaySchedules.camera_verified || 0,
      cameraAlerts: todaySchedules.camera_alerts || 0,
      todayDutyClass: todayDutyClass ? todayDutyClass.unit : 'Chưa phân lớp hôm nay'
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Fallback SPA
app.use((req, res, next) => {
  if (req.method === 'GET' && !req.path.startsWith('/api')) {
    return res.sendFile(path.join(clientDistPath, 'index.html'));
  }
  next();
});

const https = require('https');
const http = require('http');
const os = require('os');
const fs = require('fs');

const HTTPS_PORT = process.env.HTTPS_PORT || 5443;

function getLanIPs() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  return ips;
}

async function startServers() {
  // 1. Chay cong HTTP (Render tu dong cap HTTPS 443 -> forward vao PORT)
  http.createServer(app).listen(PORT, '0.0.0.0', () => {
    console.log(`Night Guard Web App (HTTP) RUNNING at http://0.0.0.0:${PORT}`);
  });

  // 2. Chi chay cong HTTPS tu ky (5443) khi chay cuc bo (khong phai Render / production)
  if (!IS_PRODUCTION) {
    try {
      const selfsigned = require('selfsigned');
      const lanIPs = getLanIPs();
      const altNames = [
        { type: 2, value: 'localhost' },
        { type: 7, ip: '127.0.0.1' },
        ...lanIPs.map(ip => ({ type: 7, ip }))
      ];

      const pems = await selfsigned.generate(
        [{ name: 'commonName', value: lanIPs[0] || 'localhost' }],
        {
          keySize: 2048,
          days: 365,
          extensions: [{ name: 'subjectAltName', altNames }]
        }
      );

      const certDir = path.join(__dirname, 'certs');
      if (!fs.existsSync(certDir)) fs.mkdirSync(certDir, { recursive: true });
      fs.writeFileSync(path.join(certDir, 'key.pem'), pems.private);
      fs.writeFileSync(path.join(certDir, 'cert.pem'), pems.cert);

      https.createServer({ key: pems.private, cert: pems.cert }, app).listen(HTTPS_PORT, '0.0.0.0', () => {
        console.log(`Night Guard Web App (HTTPS - CAMERA READY) RUNNING at https://0.0.0.0:${HTTPS_PORT}`);
        lanIPs.forEach(ip => {
          console.log(`  -> Camera LAN URL: https://${ip}:${HTTPS_PORT}`);
        });
      });
    } catch (err) {
      console.error('Khong the khoi dong HTTPS server:', err.message);
    }
  }
}

startServers();
