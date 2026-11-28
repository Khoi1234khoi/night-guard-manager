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
app.use(express.json({ limit: '50mb' }));

const clientDistPath = path.join(__dirname, '..', 'client', 'dist');
app.use(express.static(clientDistPath));

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'night-guard-manager',
    storage: db.isPostgres ? 'postgresql' : 'sqlite',
    persistent: db.isPostgres,
    timestamp: new Date().toISOString()
  });
});

// ==================== TIỆN ÍCH KIỂM SOÁT GIỜ CA ĐÊM (MÚI GIỜ VN UTC+7) ====================
function parseShiftWindowVN(dateStr, startTime, endTime) {
  // dateStr: 'YYYY-MM-DD', startTime/endTime: 'HH:mm'
  const [sh, sm] = String(startTime || '21:30').split(':').map(Number);
  const [eh, em] = String(endTime || '23:30').split(':').map(Number);

  // Ca bắt đầu trước 12:00 trưa (vd: 01:30, 03:30) thuộc rạng sáng hôm sau (dateStr + 1 ngày)
  const startBase = new Date(`${dateStr}T00:00:00+07:00`);
  if (sh < 12) startBase.setUTCDate(startBase.getUTCDate() + 1);
  const startMs = startBase.getTime() + (sh * 60 + sm) * 60 * 1000;

  const endBase = new Date(`${dateStr}T00:00:00+07:00`);
  if (eh < 12 || (eh < sh)) endBase.setUTCDate(endBase.getUTCDate() + 1);
  const endMs = endBase.getTime() + (eh * 60 + em) * 60 * 1000;

  return { startMs, endMs };
}

function evaluateShiftTiming(dateStr, startTime, endTime, nowMs = Date.now()) {
  const { startMs, endMs } = parseShiftWindowVN(dateStr, startTime, endTime);
  const openMs = startMs - 15 * 60 * 1000; // Mở quét mặt trước 15 phút
  const lateGraceMs = startMs + 10 * 60 * 1000; // Sau 10 phút tính là Đi muộn

  if (nowMs < openMs) {
    const minsLeft = Math.ceil((openMs - nowMs) / 60000);
    return { phase: 'TOO_EARLY', minsLeft, lateMinutes: 0, attendanceStatus: 'PENDING' };
  }
  if (nowMs > endMs) {
    return { phase: 'EXPIRED', minsLeft: 0, lateMinutes: 0, attendanceStatus: 'ABSENT' };
  }
  if (nowMs > lateGraceMs) {
    const lateMinutes = Math.max(1, Math.floor((nowMs - startMs) / 60000));
    return { phase: 'LATE', minsLeft: 0, lateMinutes, attendanceStatus: 'LATE' };
  }
  return { phase: 'ON_TIME', minsLeft: 0, lateMinutes: 0, attendanceStatus: 'ON_TIME' };
}

function enrichScheduleStatus(sc, nowMs = Date.now()) {
  if (sc.status === 'SCHEDULED') {
    const timing = evaluateShiftTiming(sc.date, sc.start_time, sc.end_time, nowMs);
    if (timing.phase === 'EXPIRED') {
      return { ...sc, status: 'ABSENT', attendance_status: 'ABSENT' };
    }
  }
  return sc;
}

// ==================== 0. HỆ THỐNG XÁC THỰC & ĐĂNG NHẬP THÔNG MINH ====================
app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !username.trim()) {
      return res.status(400).json({ error: 'Vui lòng nhập Tên đăng nhập, Mã học viên hoặc Họ tên của bạn!' });
    }

    const input = username.trim().toLowerCase();

    if (input === 'admin') {
      const admin = await db.get("SELECT * FROM users WHERE username = 'admin'");
      if (password && admin && admin.password && admin.password !== password) {
        return res.status(401).json({ error: 'Mật khẩu quản trị viên không chính xác (mặc định: admin123)!' });
      }
      return res.json({
        success: true,
        user: {
          id: admin ? admin.id : 1,
          username: 'admin',
          full_name: 'Trực Ban Đơn Vị (Quản trị)',
          role: 'ADMIN',
          student_id: null
        }
      });
    }

    const student = await db.get(
      `
      SELECT * FROM students
      WHERE LOWER(student_code) = ?
         OR LOWER(student_code) = ?
         OR student_code = ?
         OR LOWER(full_name) = ?
         OR LOWER(full_name) LIKE ?
      LIMIT 1
      `,
      input, `hv${input}`, `HV${input}`, input, `%${input}%`
    );

    if (!student) {
      return res.status(401).json({
        error: `Không tìm thấy học viên có tên hoặc mã "${username}". Vui lòng kiểm tra lại họ tên hoặc mã học viên của bạn!`
      });
    }

    if (password && password !== '123456') {
      const user = await db.get('SELECT * FROM users WHERE student_id = ?', student.id);
      if (user && user.password && user.password !== password) {
        return res.status(401).json({ error: 'Mật khẩu không chính xác! (Mật khẩu mặc định là 123456)' });
      }
    }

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
app.get('/api/my-schedules/:student_id', async (req, res) => {
  try {
    const schedules = await db.all(
      `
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
      `,
      req.params.student_id
    );

    res.json(schedules);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==================== 1. QUẢN LÝ HỌC VIÊN & LỚP HỌC ====================
app.get('/api/students', async (req, res) => {
  try {
    const { unit } = req.query;
    let query = `
      SELECT s.*,
        (SELECT COUNT(*) FROM schedules WHERE student_id = s.id AND status IN ('CHECKED_IN', 'COMPLETED', 'SCHEDULED')) as assigned_count
      FROM students s
    `;
    const params = [];
    if (unit) {
      query += ' WHERE s.unit = ?';
      params.push(unit);
    }
    query += ' ORDER BY s.unit, s.student_code';

    const students = await db.all(query, ...params);
    res.json(students.map(s => ({ ...s, assigned_count: Number(s.assigned_count || 0) })));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/classes', async (req, res) => {
  try {
    const classes = await db.all(`
      SELECT unit, COUNT(*) as total_students,
             SUM(CASE WHEN exempt_status = 'ACTIVE' THEN 1 ELSE 0 END) as active_students
      FROM students
      GROUP BY unit
      ORDER BY unit
    `);
    res.json(
      classes.map(c => ({
        ...c,
        total_students: Number(c.total_students || 0),
        active_students: Number(c.active_students || 0)
      }))
    );
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/students', async (req, res) => {
  try {
    const { student_code, full_name, unit, phone, room, exempt_status, notes, avatar_url } = req.body;
    if (!full_name || !unit) {
      return res.status(400).json({ error: 'Họ tên và Tên lớp là bắt buộc!' });
    }

    let finalCode = student_code ? student_code.trim() : '';
    if (!finalCode) {
      const row = await db.get('SELECT MAX(id) as max_id FROM students');
      const maxId = Number(row?.max_id || 0);
      finalCode = `HV${String(maxId + 1).padStart(3, '0')}`;
    }

    const newId = await db.insert(
      `
      INSERT INTO students (student_code, full_name, unit, phone, room, exempt_status, notes, avatar_url)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `,
      finalCode, full_name.trim(), unit.trim(), phone || '', room || '', exempt_status || 'ACTIVE', notes || '', avatar_url || null
    );

    await db.run(
      `
      INSERT INTO users (username, password, full_name, role, student_id)
      VALUES (?, '123456', ?, 'STUDENT', ?)
      ON CONFLICT (username) DO NOTHING
      `,
      finalCode.toLowerCase(), full_name.trim(), newId
    );

    res.json({ id: newId, student_code: finalCode, message: 'Thêm học viên thành công!' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/students/batch-add', async (req, res) => {
  try {
    const { unit, student_names } = req.body;
    if (!unit || !student_names) {
      return res.status(400).json({ error: 'Vui lòng nhập tên lớp và danh sách tên học viên!' });
    }

    const lines = student_names.split('\n').map(l => l.trim()).filter(Boolean);
    if (lines.length === 0) {
      return res.status(400).json({ error: 'Không tìm thấy tên học viên nào!' });
    }

    const row = await db.get('SELECT MAX(id) as max_id FROM students');
    let nextId = Number(row?.max_id || 0) + 1;

    const count = await db.transaction(async (tx) => {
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
        } else if (parts[0].toUpperCase().startsWith('HV') || /^\d+$/.test(parts[0])) {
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

        if (name) {
          const newId = await tx.insert(
            `
            INSERT INTO students (student_code, full_name, unit, phone, room, exempt_status)
            VALUES (?, ?, ?, ?, ?, 'ACTIVE')
            `,
            code, name, unit.trim(), phone, room
          );
          await tx.run(
            `
            INSERT INTO users (username, password, full_name, role, student_id)
            VALUES (?, '123456', ?, 'STUDENT', ?)
            ON CONFLICT (username) DO NOTHING
            `,
            code.toLowerCase(), name, newId
          );
          added++;
        }
      }
      return added;
    });

    res.json({ message: `Đã thêm thành công ${count} học viên vào lớp ${unit}!`, count });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/students/:id/register-face', async (req, res) => {
  try {
    const { avatar_url } = req.body;
    if (!avatar_url) return res.status(400).json({ error: 'Vui lòng cung cấp ảnh khuôn mặt' });

    await db.run('UPDATE students SET avatar_url = ? WHERE id = ?', avatar_url, req.params.id);
    res.json({ message: 'Đăng ký khuôn mặt mẫu vào hệ thống thành công!' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/students/:id', async (req, res) => {
  try {
    const { student_code, full_name, unit, phone, room, exempt_status, notes, avatar_url } = req.body;
    await db.run(
      `
      UPDATE students
      SET student_code = ?, full_name = ?, unit = ?, phone = ?, room = ?, exempt_status = ?, notes = ?, avatar_url = COALESCE(?, avatar_url)
      WHERE id = ?
      `,
      student_code, full_name, unit, phone, room, exempt_status, notes, avatar_url || null, req.params.id
    );
    res.json({ message: 'Cập nhật thành công' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/students/:id', async (req, res) => {
  try {
    await db.transaction(async (tx) => {
      await tx.run('DELETE FROM swap_requests WHERE request_student_id = ? OR target_student_id = ?', req.params.id, req.params.id);
      await tx.run('DELETE FROM camera_logs WHERE schedule_id IN (SELECT id FROM schedules WHERE student_id = ?)', req.params.id);
      await tx.run('DELETE FROM schedules WHERE student_id = ?', req.params.id);
      await tx.run('DELETE FROM users WHERE student_id = ?', req.params.id);
      await tx.run('DELETE FROM students WHERE id = ?', req.params.id);
    });
    res.json({ message: 'Xóa học viên thành công' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==================== 2. CA VÀ VỌNG GÁC ====================
app.get('/api/shifts', async (req, res) => {
  try {
    const shifts = await db.all('SELECT * FROM shifts ORDER BY order_index');
    res.json(shifts);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/posts', async (req, res) => {
  try {
    const posts = await db.all('SELECT * FROM posts ORDER BY id');
    res.json(posts);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==================== 3. XẾP LỊCH LUÂN PHIÊN THEO LỚP ====================
app.get('/api/schedules', async (req, res) => {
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
      query += ' WHERE sc.date = ?';
      params.push(date);
    } else if (start_date && end_date) {
      query += ' WHERE sc.date BETWEEN ? AND ?';
      params.push(start_date, end_date);
    }

    query += ' ORDER BY sc.date DESC, sh.order_index ASC, p.id ASC';
    const schedules = await db.all(query, ...params);
    const nowMs = Date.now();
    res.json(schedules.map(sc => enrichScheduleStatus(sc, nowMs)));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/schedules/auto-generate', async (req, res) => {
  try {
    const { start_date, end_date, overwrite = false, selected_classes } = req.body;
    if (!start_date || !end_date) {
      return res.status(400).json({ error: 'Vui lòng cung cấp ngày bắt đầu và kết thúc' });
    }

    const classRows = await db.all("SELECT DISTINCT unit FROM students WHERE exempt_status = 'ACTIVE' ORDER BY unit");
    const allClassUnits = classRows.map(r => r.unit);
    const activeClasses = (selected_classes && selected_classes.length > 0) ? selected_classes : allClassUnits;

    if (activeClasses.length === 0) {
      return res.status(400).json({ error: 'Không tìm thấy lớp học viên nào' });
    }

    const shifts = await db.all('SELECT * FROM shifts ORDER BY order_index');
    const posts = await db.all('SELECT * FROM posts ORDER BY id');

    const curr = new Date(start_date);
    const end = new Date(end_date);
    const dateList = [];
    while (curr <= end) {
      dateList.push(curr.toISOString().split('T')[0]);
      curr.setDate(curr.getDate() + 1);
    }

    const resultCount = await db.transaction(async (tx) => {
      if (overwrite) {
        await tx.run('DELETE FROM swap_requests WHERE from_schedule_id IN (SELECT id FROM schedules WHERE date BETWEEN ? AND ?)', start_date, end_date);
        await tx.run('DELETE FROM camera_logs WHERE schedule_id IN (SELECT id FROM schedules WHERE date BETWEEN ? AND ?)', start_date, end_date);
        await tx.run('DELETE FROM schedules WHERE date BETWEEN ? AND ?', start_date, end_date);
      }

      let generatedCount = 0;
      let classRotationIndex = 0;

      for (const d of dateList) {
        if (!overwrite) {
          const countRow = await tx.get('SELECT COUNT(*) as count FROM schedules WHERE date = ?', d);
          if (Number(countRow?.count || 0) > 0) {
            classRotationIndex++;
            continue;
          }
        }

        const dutyClass = activeClasses[classRotationIndex % activeClasses.length];
        classRotationIndex++;

        const classStudents = await tx.all(
          "SELECT * FROM students WHERE unit = ? AND exempt_status = 'ACTIVE'",
          dutyClass
        );

        if (classStudents.length === 0) continue;

        const guardCounts = {};
        for (const st of classStudents) {
          const cRow = await tx.get('SELECT COUNT(*) as c FROM schedules WHERE student_id = ?', st.id);
          guardCounts[st.id] = Number(cRow?.c || 0);
        }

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
              await tx.run(
                `
                INSERT INTO schedules (date, shift_id, post_id, student_id, status, verify_status)
                VALUES (?, ?, ?, ?, 'SCHEDULED', 'PENDING')
                `,
                d, shift.id, post.id, chosen.id
              );
              generatedCount++;
            }
          }
        }
      }

      return generatedCount;
    });

    res.json({
      message: `Đã phân công thành công ${resultCount} ca gác. Các lớp được luân phiên: Mỗi lớp gác trọn vẹn 1 ngày!`,
      count: resultCount
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// ==================== 4. NHẬN DIỆN KHUÔN MẶT THẬT BẰNG AI (FACENET 128-D) ====================
app.post('/api/schedules/:id/face-match-verification', async (req, res) => {
  try {
    const {
      live_photo,
      force_fail = false,
      ai_matched,
      ai_similarity,
      ai_distance,
      ai_reason,
      live_face_detected
    } = req.body;

    const schedule = await db.get(
      `
      SELECT sc.*, s.full_name, s.student_code, s.unit, s.avatar_url, p.name as post_name,
             sh.name as shift_name, sh.start_time, sh.end_time
      FROM schedules sc
      JOIN students s ON sc.student_id = s.id
      JOIN posts p ON sc.post_id = p.id
      JOIN shifts sh ON sc.shift_id = sh.id
      WHERE sc.id = ?
      `,
      req.params.id
    );

    if (!schedule) return res.status(404).json({ error: 'Không tìm thấy ca gác' });

    const now = new Date().toISOString();
    const timing = evaluateShiftTiming(schedule.date, schedule.start_time, schedule.end_time, Date.now());
    const allowEarlyTest = Boolean(req.body.allow_early_test);

    if (!force_fail && !allowEarlyTest && timing.phase === 'TOO_EARLY') {
      return res.status(400).json({
        success: false,
        matched: false,
        too_early: true,
        similarity: `${typeof ai_similarity === 'number' ? ai_similarity.toFixed(1) : 0}%`,
        message: `Chưa đến giờ vào ca! Hệ thống chỉ mở quét mặt từ 15 phút trước giờ bắt đầu (${schedule.start_time}). Còn khoảng ${timing.minsLeft} phút nữa.`
      });
    }

    if (!force_fail && !allowEarlyTest && timing.phase === 'EXPIRED') {
      return res.status(400).json({
        success: false,
        matched: false,
        expired: true,
        similarity: '0%',
        message: `Ca gác (${schedule.start_time} - ${schedule.end_time}) đã kết thúc và bị đánh dấu Vắng mặt!`
      });
    }

    const isMatched = !force_fail && ai_matched === true;
    const numericSimilarity = typeof ai_similarity === 'number' && !Number.isNaN(ai_similarity)
      ? Number(ai_similarity.toFixed(1))
      : 0;

    if (isMatched) {
      const attStatus = timing.phase === 'LATE' ? 'LATE' : 'ON_TIME';
      const lateMins = timing.phase === 'LATE' ? timing.lateMinutes : 0;
      const lateTag = attStatus === 'LATE' ? ` • Đi muộn ${lateMins} phút` : ' • Đúng giờ';
      const verifyNote = (ai_reason || `AI FaceNet khớp ảnh hồ sơ (${numericSimilarity}%)`) + lateTag;

      await db.run(
        `
        UPDATE schedules
        SET snapshot_url = ?,
            verify_status = 'VERIFIED',
            verify_note = ?,
            status = 'CHECKED_IN',
            checkin_time = ?,
            ai_confidence = ?,
            ai_detected_name = ?,
            attendance_status = ?,
            late_minutes = ?
        WHERE id = ?
        `,
        live_photo, verifyNote, now, numericSimilarity, schedule.full_name, attStatus, lateMins, req.params.id
      );

      await db.run(
        `
        INSERT INTO camera_logs (post_id, schedule_id, snapshot_data, detected_person, captured_at, notes)
        VALUES (?, ?, ?, 1, ?, ?)
        `,
        schedule.post_id, schedule.id, live_photo, now, verifyNote
      );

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
        similarity: `${numericSimilarity}%`,
        distance: ai_distance ?? null,
        attendance_status: attStatus,
        late_minutes: lateMins,
        message: `AI xác nhận thành công (${attStatus === 'LATE' ? `Đi muộn ${lateMins} phút` : 'Đúng giờ'})! Khuôn mặt khớp với hồ sơ của ${schedule.full_name}`,
        student_name: schedule.full_name,
        registered_photo: schedule.avatar_url,
        live_photo: live_photo,
        checkin_time: now
      });
    } else {
      const alertNote = ai_reason || `CẢNH BÁO AI: Khuôn mặt quét tại vọng KHÔNG KHỚP với ảnh hồ sơ của ${schedule.full_name} (${numericSimilarity}%)`;
      const detectedFlag = live_face_detected ? 1 : 0;

      await db.run(
        `
        UPDATE schedules
        SET snapshot_url = ?,
            verify_status = 'ABSENT_ALERT',
            verify_note = ?,
            status = 'SCHEDULED',
            ai_confidence = ?,
            ai_detected_name = ?
        WHERE id = ?
        `,
        live_photo, alertNote, numericSimilarity, live_face_detected ? 'Không khớp hồ sơ' : 'Không thấy khuôn mặt', req.params.id
      );

      await db.run(
        `
        INSERT INTO camera_logs (post_id, schedule_id, snapshot_data, detected_person, captured_at, notes)
        VALUES (?, ?, ?, ?, ?, ?)
        `,
        schedule.post_id, schedule.id, live_photo, detectedFlag, now, alertNote
      );

      return res.json({
        success: false,
        matched: false,
        similarity: `${numericSimilarity}%`,
        distance: ai_distance ?? null,
        message: alertNote,
        registered_photo: schedule.avatar_url,
        live_photo: live_photo
      });
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// ==================== 5. CAMERA TRỰC TIẾP 24/24, LƯU BẰNG CHỨNG & ĐỔI CA GÁC ====================
const livePostFrames = {};
const lastEvidenceSavedAt = {};
const AUTO_EVIDENCE_INTERVAL_MS = 5 * 60 * 1000; // Tự động lưu 1 ảnh bằng chứng mỗi 5 phút

app.post('/api/camera/stream/:postId', async (req, res) => {
  try {
    const postId = parseInt(req.params.postId);
    const { frame, detected_name, is_alert, student_id, role } = req.body;

    // Chặn học viên phát camera ở vọng không phải ca trực hợp lệ của mình
    if (role === 'STUDENT' || (student_id && role !== 'ADMIN')) {
      if (!student_id) {
        return res.status(403).json({ error: 'Bạn chỉ được phép mở camera tại vọng gác được phân công của mình!' });
      }
      // Lấy các ca của học viên tại vọng này (ưu tiên ca đã CHECKED_IN hoặc ca ngày hôm nay)
      const studentSchedulesAtPost = await db.all(
        `
        SELECT sc.id, sc.date, sc.status, sh.start_time, sh.end_time
        FROM schedules sc
        JOIN shifts sh ON sc.shift_id = sh.id
        WHERE sc.student_id = ? AND sc.post_id = ?
        ORDER BY CASE WHEN sc.status = 'CHECKED_IN' THEN 0 ELSE 1 END, sc.date DESC
        `,
        student_id, postId
      );

      if (studentSchedulesAtPost.length === 0) {
        return res.status(403).json({ error: 'Bạn chỉ được phép mở camera tại vọng gác được phân công của mình!' });
      }

      // Kiểm tra xem có ít nhất 1 ca đang CHECKED_IN hoặc đang trong ngày hôm nay tại vọng này không
      const todayVN = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().split('T')[0];
      const hasValidShift = studentSchedulesAtPost.some(sc => {
        if (sc.status === 'CHECKED_IN') return true;
        if (sc.date === todayVN && sc.status !== 'COMPLETED') return true;
        return false;
      });
      if (!hasValidShift) {
        return res.status(403).json({ error: 'Bạn chỉ được phép mở camera tại đúng vọng của ca trực hôm nay!' });
      }

      // 1 học viên không thể đứng cùng lúc ở 2 vọng: xóa frame cũ của cùng student_id ở các vọng khác
      for (const [pid, data] of Object.entries(livePostFrames)) {
        if (Number(pid) !== postId && data && Number(data.student_id) === Number(student_id)) {
          delete livePostFrames[pid];
        }
      }
    }

    let evidenceSaved = false;
    if (frame) {
      const nowIso = new Date().toISOString();
      const nowMs = Date.now();
      livePostFrames[postId] = {
        frame,
        updated_at: nowIso,
        detected_name: detected_name || null,
        student_id: student_id || null,
        is_alert: !!is_alert
      };

      // Tự động lưu ảnh bằng chứng định kỳ mỗi 5 phút khi camera đang mở
      if (!lastEvidenceSavedAt[postId] || (nowMs - lastEvidenceSavedAt[postId]) >= AUTO_EVIDENCE_INTERVAL_MS) {
        lastEvidenceSavedAt[postId] = nowMs;
        const today = nowIso.split('T')[0];
        const activeSchedule = await db.get(
          "SELECT id FROM schedules WHERE post_id = ? AND date = ? AND status = 'CHECKED_IN' ORDER BY id DESC LIMIT 1",
          postId, today
        );
        const note = `Tự động lưu bằng chứng giám sát 24/24 (${detected_name || 'Camera vọng gác'})`;
        await db.run(
          'INSERT INTO camera_logs (post_id, schedule_id, snapshot_data, detected_person, captured_at, notes) VALUES (?, ?, ?, ?, ?, ?)',
          postId, activeSchedule ? activeSchedule.id : null, frame, is_alert ? 0 : 1, nowIso, note
        );
        evidenceSaved = true;
      }
    }
    res.json({ success: true, evidenceSaved });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Tắt tín hiệu live của 1 vọng khi học viên dừng phát hoặc bàn giao ca
app.post('/api/camera/stop/:postId', (req, res) => {
  const postId = parseInt(req.params.postId);
  delete livePostFrames[postId];
  res.json({ success: true });
});

app.get('/api/camera/live-feeds', async (req, res) => {
  try {
    const posts = await db.all('SELECT id, name, location_desc, camera_status FROM posts ORDER BY id');
    const today = new Date().toISOString().split('T')[0];
    const activeCheckedIn = await db.all(
      "SELECT DISTINCT post_id FROM schedules WHERE date = ? AND status = 'CHECKED_IN'",
      today
    );
    const activePostSet = new Set(activeCheckedIn.map(r => Number(r.post_id)));
    const nowMs = Date.now();

    const feeds = posts.map(p => {
      const stream = livePostFrames[p.id] || null;
      const lastSeenSec = stream?.updated_at
        ? Math.floor((nowMs - new Date(stream.updated_at).getTime()) / 1000)
        : null;
      const isDutyActive = activePostSet.has(Number(p.id));
      const signalLost = isDutyActive && (lastSeenSec === null || lastSeenSec > 30);

      return {
        postId: p.id,
        postName: p.name,
        locationDesc: p.location_desc,
        status: p.camera_status || 'ONLINE',
        stream,
        lastSeenSec,
        isDutyActive,
        signalLost
      };
    });
    res.json(feeds);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Lấy kho ảnh bằng chứng giám sát hậu kiểm
app.get('/api/camera/evidence', async (req, res) => {
  try {
    const { post_id, limit = 60 } = req.query;
    const maxLimit = Math.min(200, Math.max(1, parseInt(limit) || 60));
    let sql = `
      SELECT cl.id, cl.post_id, cl.schedule_id, cl.snapshot_data, cl.detected_person, cl.captured_at, cl.notes,
             p.name as post_name,
             s.full_name as student_name, s.student_code, s.unit,
             sh.name as shift_name
      FROM camera_logs cl
      JOIN posts p ON cl.post_id = p.id
      LEFT JOIN schedules sc ON cl.schedule_id = sc.id
      LEFT JOIN students s ON sc.student_id = s.id
      LEFT JOIN shifts sh ON sc.shift_id = sh.id
    `;
    const params = [];
    if (post_id && post_id !== 'ALL') {
      sql += ' WHERE cl.post_id = ?';
      params.push(parseInt(post_id));
    }
    sql += ' ORDER BY cl.id DESC LIMIT ?';
    params.push(maxLimit);

    const rows = await db.all(sql, ...params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Trực ban chụp lưu bằng chứng thủ công ngay lập tức từ luồng live
app.post('/api/camera/evidence/capture', async (req, res) => {
  try {
    const { post_id, note, captured_by } = req.body;
    const postId = parseInt(post_id);
    const live = livePostFrames[postId];
    if (!live || !live.frame) {
      return res.status(400).json({ error: 'Vọng này hiện chưa có hình ảnh camera trực tiếp để lưu bằng chứng!' });
    }

    const nowIso = new Date().toISOString();
    const today = nowIso.split('T')[0];
    const activeSchedule = await db.get(
      "SELECT id FROM schedules WHERE post_id = ? AND date = ? AND status = 'CHECKED_IN' ORDER BY id DESC LIMIT 1",
      postId, today
    );
    const finalNote = (note && note.trim())
      ? `${note.trim()} (Lưu bởi ${captured_by || 'Trực ban'})`
      : `Trực ban chụp lưu bằng chứng giám sát (${captured_by || 'Admin'})`;

    const newId = await db.insert(
      'INSERT INTO camera_logs (post_id, schedule_id, snapshot_data, detected_person, captured_at, notes) VALUES (?, ?, ?, 1, ?, ?)',
      postId, activeSchedule ? activeSchedule.id : null, live.frame, nowIso, finalNote
    );

    res.json({ success: true, id: newId, captured_at: nowIso, message: 'Đã chụp và lưu bằng chứng giám sát thành công!' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Xóa 1 ảnh bằng chứng cũ (Admin)
app.delete('/api/camera/evidence/:id', async (req, res) => {
  try {
    await db.run('DELETE FROM camera_logs WHERE id = ?', req.params.id);
    res.json({ success: true, message: 'Đã xóa ảnh bằng chứng' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==================== 5B. BÀN GIAO CA & BÁO SỰ CỐ KHẨN CẤP ====================
app.post('/api/schedules/:id/handover', async (req, res) => {
  try {
    const { handover_note } = req.body;
    const schedule = await db.get('SELECT * FROM schedules WHERE id = ?', req.params.id);
    if (!schedule) return res.status(404).json({ error: 'Không tìm thấy ca gác' });

    const now = new Date().toISOString();
    const note = (handover_note && handover_note.trim())
      ? handover_note.trim()
      : 'Tình hình vọng gác bình thường, không có sự cố.';

    await db.run(
      "UPDATE schedules SET status = 'COMPLETED', checkout_time = ?, handover_note = ? WHERE id = ?",
      now, note, req.params.id
    );

    res.json({ success: true, checkout_time: now, handover_note: note, message: 'Đã kết thúc & bàn giao ca gác thành công!' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/incidents', async (req, res) => {
  try {
    const { status, date } = req.query;
    let sql = `
      SELECT inc.*, p.name as post_name
      FROM incidents inc
      JOIN posts p ON inc.post_id = p.id
    `;
    const conditions = [];
    const params = [];
    if (status && status !== 'ALL') {
      conditions.push('inc.status = ?');
      params.push(status);
    }
    if (date) {
      conditions.push('CAST(inc.created_at AS TEXT) LIKE ?');
      params.push(`${date}%`);
    }
    if (conditions.length > 0) {
      sql += ' WHERE ' + conditions.join(' AND ');
    }
    sql += ' ORDER BY inc.id DESC LIMIT 50';

    const rows = await db.all(sql, ...params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/incidents', async (req, res) => {
  try {
    const { post_id, schedule_id, student_id, reporter_name, severity = 'HIGH', description } = req.body;
    if (!post_id || !description || !description.trim()) {
      return res.status(400).json({ error: 'Vui lòng chọn vọng gác và nhập nội dung sự cố!' });
    }
    const newId = await db.insert(
      `
      INSERT INTO incidents (post_id, schedule_id, student_id, reporter_name, severity, description, status)
      VALUES (?, ?, ?, ?, ?, ?, 'OPEN')
      `,
      parseInt(post_id), schedule_id || null, student_id || null, reporter_name || 'Học viên trực gác', severity, description.trim()
    );

    // Đánh dấu cảnh báo trên live stream vọng đó nếu có
    if (livePostFrames[parseInt(post_id)]) {
      livePostFrames[parseInt(post_id)].is_alert = true;
    }

    res.json({ success: true, id: newId, message: 'Đã gửi báo động sự cố khẩn cấp tới Trực ban!' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/incidents/:id/resolve', async (req, res) => {
  try {
    const { resolved_by } = req.body;
    const now = new Date().toISOString();
    await db.run(
      "UPDATE incidents SET status = 'RESOLVED', resolved_by = ?, resolved_at = ? WHERE id = ?",
      resolved_by || 'Trực Ban Đơn Vị', now, req.params.id
    );
    res.json({ success: true, message: 'Đã xác nhận xử lý sự cố!' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==================== 5C. BÁO CÁO TỔNG KẾT ĐÊM TRỰC 1 TRANG A4 ====================
app.get('/api/reports/night-summary', async (req, res) => {
  try {
    const date = req.query.date || new Date().toISOString().split('T')[0];
    const rawSchedules = await db.all(
      `
      SELECT sc.*,
             s.student_code, s.full_name, s.unit, s.phone, s.room,
             sh.name as shift_name, sh.start_time, sh.end_time, sh.order_index,
             p.name as post_name
      FROM schedules sc
      JOIN students s ON sc.student_id = s.id
      JOIN shifts sh ON sc.shift_id = sh.id
      JOIN posts p ON sc.post_id = p.id
      WHERE sc.date = ?
      ORDER BY sh.order_index ASC, p.id ASC
      `,
      date
    );

    const nowMs = Date.now();
    const schedules = rawSchedules.map(sc => enrichScheduleStatus(sc, nowMs));
    const dutyClasses = Array.from(new Set(schedules.map(s => s.unit)));

    const total = schedules.length;
    const checkedInOrCompleted = schedules.filter(s => s.status === 'CHECKED_IN' || s.status === 'COMPLETED').length;
    const completedCount = schedules.filter(s => s.status === 'COMPLETED').length;
    const onTimeCount = schedules.filter(s => s.attendance_status === 'ON_TIME').length;
    const lateList = schedules.filter(s => s.attendance_status === 'LATE');
    const absentList = schedules.filter(s => s.status === 'ABSENT' || s.attendance_status === 'ABSENT');
    const alertList = schedules.filter(s => s.verify_status === 'ABSENT_ALERT');

    // Lấy sự cố trong ngày (hoặc rạng sáng ngày hôm sau)
    const nextDay = new Date(`${date}T00:00:00Z`);
    nextDay.setUTCDate(nextDay.getUTCDate() + 1);
    const nextDateStr = nextDay.toISOString().split('T')[0];

    const incidents = await db.all(
      `
      SELECT inc.*, p.name as post_name
      FROM incidents inc
      JOIN posts p ON inc.post_id = p.id
      WHERE CAST(inc.created_at AS TEXT) LIKE ? OR CAST(inc.created_at AS TEXT) LIKE ?
      ORDER BY inc.id DESC
      `,
      `${date}%`, `${nextDateStr}%`
    );

    const evidences = await db.all(
      `
      SELECT cl.id, cl.post_id, cl.snapshot_data, cl.detected_person, cl.captured_at, cl.notes, p.name as post_name
      FROM camera_logs cl
      JOIN posts p ON cl.post_id = p.id
      WHERE CAST(cl.captured_at AS TEXT) LIKE ? OR CAST(cl.captured_at AS TEXT) LIKE ?
      ORDER BY cl.id DESC
      LIMIT 6
      `,
      `${date}%`, `${nextDateStr}%`
    );

    res.json({
      date,
      generated_at: new Date().toISOString(),
      duty_class: dutyClasses.length > 0 ? dutyClasses.join(', ') : 'Chưa phân công lớp',
      summary: {
        total,
        checkedInOrCompleted,
        completedCount,
        onTimeCount,
        lateCount: lateList.length,
        absentCount: absentList.length,
        alertCount: alertList.length,
        incidentCount: incidents.length
      },
      schedules,
      lateList,
      absentList,
      alertList,
      incidents,
      evidences
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/swap-requests', async (req, res) => {
  try {
    const requests = await db.all(`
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
    `);
    res.json(requests);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/swap-requests', async (req, res) => {
  try {
    const { request_student_id, target_student_id, from_schedule_id, to_schedule_id, reason } = req.body;
    const newId = await db.insert(
      `
      INSERT INTO swap_requests (request_student_id, target_student_id, from_schedule_id, to_schedule_id, reason)
      VALUES (?, ?, ?, ?, ?)
      `,
      request_student_id, target_student_id, from_schedule_id, to_schedule_id || null, reason || ''
    );

    res.json({ id: newId, message: 'Đã gửi yêu cầu đổi ca gác' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/swap-requests/:id/approve', async (req, res) => {
  try {
    const swap = await db.get('SELECT * FROM swap_requests WHERE id = ?', req.params.id);
    if (!swap) return res.status(404).json({ error: 'Không tìm thấy yêu cầu' });

    await db.transaction(async (tx) => {
      if (swap.to_schedule_id) {
        await tx.run('UPDATE schedules SET student_id = ? WHERE id = ?', swap.target_student_id, swap.from_schedule_id);
        await tx.run('UPDATE schedules SET student_id = ? WHERE id = ?', swap.request_student_id, swap.to_schedule_id);
      } else {
        await tx.run('UPDATE schedules SET student_id = ? WHERE id = ?', swap.target_student_id, swap.from_schedule_id);
      }
      await tx.run("UPDATE swap_requests SET status = 'APPROVED' WHERE id = ?", req.params.id);
    });

    res.json({ message: 'Duyệt đổi ca thành công' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/swap-requests/:id/reject', async (req, res) => {
  try {
    await db.run("UPDATE swap_requests SET status = 'REJECTED' WHERE id = ?", req.params.id);
    res.json({ message: 'Đã từ chối yêu cầu đổi ca' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==================== 6. XUẤT FILE EXCEL LỊCH GÁC ====================
app.get('/api/export/excel', async (req, res) => {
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
               WHEN 'VERIFIED' THEN ('AI đối chiếu khớp ảnh hồ sơ (' || CAST(COALESCE(sc.ai_confidence, 98) AS TEXT) || '%)')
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
      query += ' WHERE sc.date BETWEEN ? AND ?';
      params.push(start_date, end_date);
    }
    query += ' ORDER BY sc.date ASC, sh.order_index ASC, p.id ASC';

    const data = await db.all(query, ...params);

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Lich_Gac_Theo_Lop');

    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
    res.setHeader('Content-Disposition', 'attachment; filename="Lich_Gac_Theo_Lop.xlsx"');
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==================== 7. SAO LƯU & KHÔI PHỤC DỮ LIỆU (JSON BACKUP/RESTORE) ====================
app.get('/api/backup/export', async (req, res) => {
  try {
    const backup = {
      version: 1,
      exported_at: new Date().toISOString(),
      storage: db.isPostgres ? 'postgresql' : 'sqlite',
      data: {
        shifts: await db.all('SELECT * FROM shifts ORDER BY id'),
        posts: await db.all('SELECT * FROM posts ORDER BY id'),
        students: await db.all('SELECT * FROM students ORDER BY id'),
        users: await db.all('SELECT * FROM users ORDER BY id'),
        schedules: await db.all('SELECT * FROM schedules ORDER BY id'),
        swap_requests: await db.all('SELECT * FROM swap_requests ORDER BY id'),
        camera_logs: await db.all('SELECT * FROM camera_logs ORDER BY id'),
        incidents: await db.all('SELECT * FROM incidents ORDER BY id')
      }
    };
    const dateTag = new Date().toISOString().split('T')[0];
    res.setHeader('Content-Disposition', `attachment; filename="night-guard-backup-${dateTag}.json"`);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.send(JSON.stringify(backup, null, 2));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/backup/import', async (req, res) => {
  try {
    const payload = req.body?.data || req.body;
    if (!payload || !Array.isArray(payload.students) || !Array.isArray(payload.posts) || !Array.isArray(payload.shifts)) {
      return res.status(400).json({ error: 'File sao lưu không hợp lệ!' });
    }

    await db.transaction(async (tx) => {
      await tx.run('DELETE FROM incidents');
      await tx.run('DELETE FROM camera_logs');
      await tx.run('DELETE FROM swap_requests');
      await tx.run('DELETE FROM schedules');
      await tx.run('DELETE FROM users');
      await tx.run('DELETE FROM students');
      await tx.run('DELETE FROM posts');
      await tx.run('DELETE FROM shifts');

      const shiftIds = new Set(payload.shifts.map(x => x.id));
      const postIds = new Set(payload.posts.map(x => x.id));
      const studentIds = new Set(payload.students.map(x => x.id));
      const validScheduleIds = new Set();

      for (const sh of payload.shifts) {
        await tx.run(
          'INSERT INTO shifts (id, name, start_time, end_time, order_index) VALUES (?, ?, ?, ?, ?)',
          sh.id, sh.name, sh.start_time, sh.end_time, sh.order_index || 0
        );
      }

      for (const p of payload.posts) {
        await tx.run(
          'INSERT INTO posts (id, name, location_desc, require_count, camera_url, camera_status) VALUES (?, ?, ?, ?, ?, ?)',
          p.id, p.name, p.location_desc || '', p.require_count || 1, p.camera_url || null, p.camera_status || 'ONLINE'
        );
      }

      for (const st of payload.students) {
        await tx.run(
          'INSERT INTO students (id, student_code, full_name, unit, phone, room, exempt_status, notes, guard_count, avatar_url) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          st.id, st.student_code, st.full_name, st.unit, st.phone || '', st.room || '', st.exempt_status || 'ACTIVE', st.notes || '', st.guard_count || 0, st.avatar_url || null
        );
      }

      for (const u of (payload.users || [])) {
        if (u.student_id && !studentIds.has(u.student_id)) continue;
        await tx.run(
          'INSERT INTO users (id, username, password, full_name, role, student_id) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (username) DO NOTHING',
          u.id, u.username, u.password || '123456', u.full_name, u.role || 'STUDENT', u.student_id || null
        );
      }

      for (const sc of (payload.schedules || [])) {
        if (!shiftIds.has(sc.shift_id) || !postIds.has(sc.post_id) || !studentIds.has(sc.student_id)) continue;
        await tx.run(
          'INSERT INTO schedules (id, date, shift_id, post_id, student_id, status, checkin_time, notes, snapshot_url, verify_status, verify_note, ai_confidence, ai_detected_name, attendance_status, late_minutes, checkout_time, handover_note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          sc.id, sc.date, sc.shift_id, sc.post_id, sc.student_id, sc.status || 'SCHEDULED', sc.checkin_time || null, sc.notes || null, sc.snapshot_url || null, sc.verify_status || 'PENDING', sc.verify_note || null, sc.ai_confidence || null, sc.ai_detected_name || null, sc.attendance_status || 'PENDING', sc.late_minutes || 0, sc.checkout_time || null, sc.handover_note || null
        );
        validScheduleIds.add(sc.id);
      }

      for (const sw of (payload.swap_requests || [])) {
        if (!studentIds.has(sw.request_student_id) || !studentIds.has(sw.target_student_id) || !validScheduleIds.has(sw.from_schedule_id)) continue;
        await tx.run(
          'INSERT INTO swap_requests (id, request_student_id, target_student_id, from_schedule_id, to_schedule_id, reason, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
          sw.id, sw.request_student_id, sw.target_student_id, sw.from_schedule_id, (sw.to_schedule_id && validScheduleIds.has(sw.to_schedule_id)) ? sw.to_schedule_id : null, sw.reason || '', sw.status || 'PENDING'
        );
      }

      for (const cl of (payload.camera_logs || [])) {
        if (!postIds.has(cl.post_id)) continue;
        const schId = (cl.schedule_id && validScheduleIds.has(cl.schedule_id)) ? cl.schedule_id : null;
        await tx.run(
          'INSERT INTO camera_logs (id, post_id, schedule_id, snapshot_data, detected_person, captured_at, notes) VALUES (?, ?, ?, ?, ?, ?, ?)',
          cl.id, cl.post_id, schId, cl.snapshot_data || null, cl.detected_person ?? 1, cl.captured_at || null, cl.notes || null
        );
      }

      for (const inc of (payload.incidents || [])) {
        if (!postIds.has(inc.post_id)) continue;
        const schId = (inc.schedule_id && validScheduleIds.has(inc.schedule_id)) ? inc.schedule_id : null;
        const stId = (inc.student_id && studentIds.has(inc.student_id)) ? inc.student_id : null;
        await tx.run(
          'INSERT INTO incidents (id, post_id, schedule_id, student_id, reporter_name, severity, description, status, resolved_by, resolved_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          inc.id, inc.post_id, schId, stId, inc.reporter_name || 'Học viên', inc.severity || 'HIGH', inc.description || '', inc.status || 'OPEN', inc.resolved_by || null, inc.resolved_at || null
        );
      }

      await db.syncSequences(tx);
    });

    res.json({
      success: true,
      message: `Khôi phục thành công ${payload.students.length} học viên và ${(payload.schedules || []).length} ca gác!`
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Lỗi khi khôi phục dữ liệu: ' + err.message });
  }
});

// ==================== 8. THỐNG KÊ ====================
app.get('/api/stats', async (req, res) => {
  try {
    const totalStudents = Number((await db.get('SELECT COUNT(*) as count FROM students'))?.count || 0);
    const registeredFaces = Number((await db.get("SELECT COUNT(*) as count FROM students WHERE avatar_url IS NOT NULL AND avatar_url != ''"))?.count || 0);
    const activeStudents = Number((await db.get("SELECT COUNT(*) as count FROM students WHERE exempt_status = 'ACTIVE'"))?.count || 0);
    const totalPosts = Number((await db.get('SELECT COUNT(*) as count FROM posts'))?.count || 0);
    const today = new Date().toISOString().split('T')[0];
    const todaySchedules = await db.get(
      `
      SELECT COUNT(*) as total,
             SUM(CASE WHEN status = 'CHECKED_IN' OR status = 'COMPLETED' THEN 1 ELSE 0 END) as checked_in,
             SUM(CASE WHEN verify_status = 'VERIFIED' THEN 1 ELSE 0 END) as camera_verified,
             SUM(CASE WHEN verify_status = 'ABSENT_ALERT' THEN 1 ELSE 0 END) as camera_alerts
      FROM schedules WHERE date = ?
      `,
      today
    );

    const todayDutyClass = await db.get(
      `
      SELECT DISTINCT s.unit
      FROM schedules sc
      JOIN students s ON sc.student_id = s.id
      WHERE sc.date = ?
      LIMIT 1
      `,
      today
    );

    res.json({
      totalStudents,
      registeredFaces,
      activeStudents,
      totalPosts,
      storage: db.isPostgres ? 'postgresql' : 'sqlite',
      persistent: db.isPostgres,
      todayTotal: Number(todaySchedules?.total || 0),
      todayCheckedIn: Number(todaySchedules?.checked_in || 0),
      cameraVerified: Number(todaySchedules?.camera_verified || 0),
      cameraAlerts: Number(todaySchedules?.camera_alerts || 0),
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
  await db.initDb();

  // 1. Chạy cổng HTTP (Render tự động cấp HTTPS 443 -> forward vào PORT)
  http.createServer(app).listen(PORT, '0.0.0.0', () => {
    console.log(`Night Guard Web App (HTTP) RUNNING at http://0.0.0.0:${PORT}`);
  });

  // 2. Chỉ chạy cổng HTTPS tự ký (5443) khi chạy cục bộ (không phải Render / production)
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

startServers().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
