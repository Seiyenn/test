require('dotenv').config();
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('./db');

const app = express();
app.use(cors());
app.use(express.json());

// ---------- File uploads ----------
const uploadDir = path.join(__dirname, 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: uploadDir,
    filename: (req, file, cb) =>
      cb(null, Date.now() + '-' + file.originalname.replace(/[^\w.\-]/g, '_')),
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
});

app.use('/uploads', express.static(uploadDir));

// ---------- Login checks ----------
function requireLogin(req, res, next) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Please log in' });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    requireLogin(req, res, () => {
      if (!roles.includes(req.user.role)) {
        return res.status(403).json({ error: 'Not allowed for your role' });
      }
      next();
    });
  };
}

const requireStaff = requireRole('Staff', 'Admin');
const requireStudentOrAdmin = requireRole('Student', 'Admin');
const requireAdmin = requireRole('Admin');

const isStudent = (req) => req.user.role === 'Student';

// ---------- Scholarships and terms (public) ----------
app.get('/api/scholarships', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM scholarships');
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

app.get('/api/scholarships/:id', async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT * FROM scholarships WHERE scholarship_id = ?',
      [req.params.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Scholarship not found' });
    }
    const [requirements] = await pool.query(
      `SELECT rt.requirement_id, rt.requirement_name, rt.description, sr.is_mandatory
       FROM scholarship_requirement sr
       JOIN requirement_type rt ON rt.requirement_id = sr.requirement_id
       WHERE sr.scholarship_id = ?`,
      [req.params.id]
    );
    res.json({ ...rows[0], requirements });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

app.get('/api/terms', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT term_id, academic_year, semester,
              (CURDATE() BETWEEN start_date AND end_date) AS is_current
       FROM academic_term ORDER BY start_date DESC`
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

// ---------- Current student ----------
app.get('/api/me', requireLogin, async (req, res) => {
  if (!isStudent(req)) {
    return res.status(400).json({ error: 'Students only' });
  }
  try {
    const [rows] = await pool.query(
      `SELECT student_id, student_number, first_name, middle_name, last_name, contact_number
       FROM students WHERE student_id = ?`,
      [req.user.student_id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Student not found' });
    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

// ---------- Dashboard stats ----------
app.get('/api/stats', requireLogin, async (req, res) => {
  try {
    const mine = isStudent(req);
    const where = mine ? 'WHERE student_id = ?' : '';
    const params = mine ? [req.user.student_id] : [];
    const [[a]] = await pool.query(
      `SELECT COUNT(*) AS total,
              SUM(current_status = 'Pending') AS pending,
              SUM(current_status = 'Approved') AS approved
       FROM applications ${where}`,
      params
    );
    const [[s]] = await pool.query('SELECT COUNT(*) AS n FROM students');
    const [[sch]] = await pool.query(
      `SELECT COUNT(*) AS n FROM scholarships
       WHERE CURDATE() BETWEEN application_start_date AND application_end_date`
    );
    res.json({
      students: mine ? null : s.n,
      activeScholarships: sch.n,
      applications: a.total,
      pending: Number(a.pending || 0),
      approved: Number(a.approved || 0),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

// ---------- Students (admin only) ----------
app.get('/api/students', requireAdmin, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT student_id, student_number, first_name, middle_name, last_name,
              email, contact_number, course, year_level
       FROM students ORDER BY last_name`
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

// ---------- Applications ----------
app.get('/api/applications', requireLogin, async (req, res) => {
  try {
    const params = [];
    let where = '';
    if (isStudent(req)) {
      where = 'WHERE a.student_id = ?';
      params.push(req.user.student_id);
    }
    const [rows] = await pool.query(
      `SELECT a.application_id, a.submission_date, a.current_status,
              s.student_number,
              CONCAT(s.first_name, ' ', s.last_name) AS student_name,
              sch.scholarship_name,
              t.academic_year, t.semester
       FROM applications a
       JOIN students s ON s.student_id = a.student_id
       JOIN scholarships sch ON sch.scholarship_id = a.scholarship_id
       JOIN academic_term t ON t.term_id = a.term_id
       ${where}
       ORDER BY a.submission_date DESC`,
      params
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

app.get('/api/applications/:id', requireLogin, async (req, res) => {
  try {
    const [apps] = await pool.query(
      `SELECT a.application_id, a.student_id, a.submission_date, a.current_status, a.notes,
              s.student_number,
              CONCAT(s.first_name, ' ', s.last_name) AS student_name,
              sch.scholarship_name,
              t.academic_year, t.semester
       FROM applications a
       JOIN students s ON s.student_id = a.student_id
       JOIN scholarships sch ON sch.scholarship_id = a.scholarship_id
       JOIN academic_term t ON t.term_id = a.term_id
       WHERE a.application_id = ?`,
      [req.params.id]
    );
    if (apps.length === 0 || (isStudent(req) && apps[0].student_id !== req.user.student_id)) {
      return res.status(404).json({ error: 'Application not found' });
    }

    const [documents] = await pool.query(
      `SELECT d.document_id, rt.requirement_name, d.file_name,
              d.submission_date, d.verification_status
       FROM submitted_document d
       JOIN requirement_type rt ON rt.requirement_id = d.requirement_id
       WHERE d.application_id = ?`,
      [req.params.id]
    );

    const [history] = await pool.query(
      `SELECT h.history_no, h.status, h.remarks, h.status_date,
              CONCAT(st.first_name, ' ', st.last_name) AS updated_by
       FROM application_status_history h
       JOIN osas_staff st ON st.staff_id = h.updated_by
       WHERE h.application_id = ?
       ORDER BY h.history_no`,
      [req.params.id]
    );

    res.json({ ...apps[0], documents, history });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

// Apply: students for themselves, admin for any student
app.post('/api/applications', requireStudentOrAdmin, async (req, res) => {
  const scholarship_id = req.body.scholarship_id;
  const student_id = isStudent(req) ? req.user.student_id : req.body.student_id;
  const notes = (req.body.notes || '').trim() || null;
  const contact = (req.body.contact_number || '').trim() || null;

  if (!student_id || !scholarship_id) {
    return res.status(400).json({ error: 'Please select a student and a scholarship' });
  }
  if (contact && !/^[0-9+\-\s()]{7,20}$/.test(contact)) {
    return res.status(400).json({ error: 'Enter a valid contact number' });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    let termId = req.body.term_id;
    if (termId) {
      const [t] = await conn.query('SELECT term_id FROM academic_term WHERE term_id = ?', [termId]);
      if (t.length === 0) {
        await conn.rollback();
        return res.status(400).json({ error: 'Invalid academic term' });
      }
    } else {
      const [terms] = await conn.query(
        `SELECT term_id FROM academic_term
         ORDER BY (CURDATE() BETWEEN start_date AND end_date) DESC, start_date DESC
         LIMIT 1`
      );
      if (terms.length === 0) {
        await conn.rollback();
        return res.status(400).json({ error: 'No academic term set up' });
      }
      termId = terms[0].term_id;
    }

    const [dupes] = await conn.query(
      `SELECT application_id FROM applications
       WHERE student_id = ? AND scholarship_id = ? AND term_id = ?`,
      [student_id, scholarship_id, termId]
    );
    if (dupes.length > 0) {
      await conn.rollback();
      return res.status(409).json({ error: 'Already applied for this scholarship this term' });
    }

    const [result] = await conn.query(
      `INSERT INTO applications
       (student_id, scholarship_id, term_id, submission_date, current_status, notes)
       VALUES (?, ?, ?, NOW(), 'Pending', ?)`,
      [student_id, scholarship_id, termId, notes]
    );

    // updated_by = 1 is the admin account (history needs a staff id)
    await conn.query(
      `INSERT INTO application_status_history
       (application_id, history_no, status, remarks, updated_by, status_date)
       VALUES (?, 1, 'Pending', 'Application submitted', 1, NOW())`,
      [result.insertId]
    );

    if (contact) {
      await conn.query(
        'UPDATE students SET contact_number = ? WHERE student_id = ?',
        [contact, student_id]
      );
    }

    await conn.commit();
    res.status(201).json({ application_id: result.insertId });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  } finally {
    conn.release();
  }
});

app.get('/api/applications/:id/requirements', requireLogin, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT rt.requirement_id, rt.requirement_name
       FROM applications a
       JOIN scholarship_requirement sr ON sr.scholarship_id = a.scholarship_id
       JOIN requirement_type rt ON rt.requirement_id = sr.requirement_id
       WHERE a.application_id = ?`,
      [req.params.id]
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

// Upload a document: students for their own application, admin for any
app.post('/api/applications/:id/documents', requireStudentOrAdmin, upload.single('file'), async (req, res) => {
  try {
    const { requirement_id } = req.body;
    if (!req.file || !requirement_id) {
      return res.status(400).json({ error: 'File and requirement are required' });
    }

    const [owner] = await pool.query(
      'SELECT student_id FROM applications WHERE application_id = ?',
      [req.params.id]
    );
    if (owner.length === 0 || (isStudent(req) && owner[0].student_id !== req.user.student_id)) {
      return res.status(404).json({ error: 'Application not found' });
    }

    const [valid] = await pool.query(
      `SELECT 1 FROM applications a
       JOIN scholarship_requirement sr ON sr.scholarship_id = a.scholarship_id
       WHERE a.application_id = ? AND sr.requirement_id = ?`,
      [req.params.id, requirement_id]
    );
    if (valid.length === 0) {
      return res.status(400).json({ error: 'Requirement does not belong to this scholarship' });
    }

    await pool.query(
      `INSERT INTO submitted_document
       (application_id, requirement_id, file_name, submission_date, verification_status)
       VALUES (?, ?, ?, NOW(), 'Pending')`,
      [req.params.id, requirement_id, req.file.filename]
    );
    res.status(201).json({ message: 'Document uploaded' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

// ---------- Staff + admin actions ----------
app.put('/api/documents/:id/verify', requireStaff, async (req, res) => {
  try {
    const [result] = await pool.query(
      `UPDATE submitted_document
       SET verification_status = 'Verified', verified_by = ?
       WHERE document_id = ?`,
      [req.user.staff_id, req.params.id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Document not found' });
    }
    res.json({ message: 'Document verified' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

app.put('/api/applications/:id/status', requireStaff, async (req, res) => {
  const { status, remarks } = req.body;
  const allowed = ['Pending', 'Under Review', 'Approved', 'Rejected'];
  if (!allowed.includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [apps] = await conn.query(
      'SELECT application_id FROM applications WHERE application_id = ? FOR UPDATE',
      [req.params.id]
    );
    if (apps.length === 0) {
      await conn.rollback();
      return res.status(404).json({ error: 'Application not found' });
    }

    const [[{ next }]] = await conn.query(
      `SELECT COALESCE(MAX(history_no), 0) + 1 AS next
       FROM application_status_history WHERE application_id = ?`,
      [req.params.id]
    );

    await conn.query(
      'UPDATE applications SET current_status = ? WHERE application_id = ?',
      [status, req.params.id]
    );
    await conn.query(
      `INSERT INTO application_status_history
       (application_id, history_no, status, remarks, updated_by, status_date)
       VALUES (?, ?, ?, ?, ?, NOW())`,
      [req.params.id, next, status, remarks || null, req.user.staff_id]
    );

    await conn.commit();
    res.json({ message: 'Status updated' });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  } finally {
    conn.release();
  }
});

// ---------- Admin only ----------
app.get('/api/staff', requireAdmin, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT staff_id, first_name, last_name, position, email, role
       FROM osas_staff
       WHERE role <> 'Admin'
       ORDER BY staff_id`
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

app.delete('/api/staff/:id', requireAdmin, async (req, res) => {
  const [target] = await pool.query(
    'SELECT role FROM osas_staff WHERE staff_id = ?',
    [req.params.id]
  );
  if (target.length && target[0].role === 'Admin') {
    return res.status(403).json({ error: 'Admin accounts cannot be deleted' });
  }
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query(
      'UPDATE application_status_history SET updated_by = ? WHERE updated_by = ?',
      [req.user.staff_id, req.params.id]
    );
    const [result] = await conn.query(
      'DELETE FROM osas_staff WHERE staff_id = ?',
      [req.params.id]
    );
    await conn.commit();
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Staff not found' });
    }
    res.json({ message: 'Staff deleted' });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  } finally {
    conn.release();
  }
});

app.delete('/api/students/:id', requireAdmin, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query('DELETE FROM applications WHERE student_id = ?', [req.params.id]);
    const [result] = await conn.query(
      'DELETE FROM students WHERE student_id = ?',
      [req.params.id]
    );
    await conn.commit();
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Student not found' });
    }
    res.json({ message: 'Student deleted' });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  } finally {
    conn.release();
  }
});

app.delete('/api/applications/:id', requireAdmin, async (req, res) => {
  try {
    const [result] = await pool.query(
      'DELETE FROM applications WHERE application_id = ?',
      [req.params.id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Application not found' });
    }
    res.json({ message: 'Application deleted' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

// ---------- Account creation ----------
async function createStudent(body) {
  const clean = (v) => (typeof v === 'string' ? v.trim() : v);
  const student_number = clean(body.student_number);
  const first_name = clean(body.first_name);
  const middle_name = clean(body.middle_name) || null;
  const last_name = clean(body.last_name);
  const email = clean(body.email);
  const contact_number = clean(body.contact_number) || null;
  const course = clean(body.course);
  const year_level = Number(body.year_level);
  const password = body.password;

  if (!student_number || !first_name || !last_name || !email || !course || !year_level || !password) {
    return { status: 400, error: 'Please fill in all required fields' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { status: 400, error: 'Enter a valid email address' };
  }
  if (contact_number && !/^[0-9+\-\s()]{7,20}$/.test(contact_number)) {
    return { status: 400, error: 'Enter a valid contact number' };
  }
  if (!Number.isInteger(year_level) || year_level < 1 || year_level > 4) {
    return { status: 400, error: 'Year level must be 1 to 4' };
  }
  if (password.length < 8) {
    return { status: 400, error: 'Password must be at least 8 characters' };
  }

  if (!/^[A-Za-z0-9\-]{3,30}$/.test(student_number)) {
    return { status: 400, error: 'Student ID can only use letters, numbers and dashes (3 to 30 characters)' };
  }
  const [clash] = await pool.query('SELECT 1 FROM osas_staff WHERE username = ?', [student_number]);
  if (clash.length > 0) {
    return { status: 409, error: 'That ID is already in use' };
  }

  try {
    const hash = await bcrypt.hash(password, 10);
    await pool.query(
      `INSERT INTO students
       (student_number, first_name, middle_name, last_name, email, contact_number,
        course, year_level, registration_date, created_date, password_hash)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURDATE(), NOW(), ?)`,
      [student_number, first_name, middle_name, last_name, email, contact_number,
       course, year_level, hash]
    );
    return { status: 201, message: 'Student account created' };
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return { status: 409, error: 'Student ID or email is already registered' };
    }
    console.error(err);
    return { status: 500, error: 'Database error' };
  }
}

// Public: students register themselves
app.post('/api/register', async (req, res) => {
  const r = await createStudent(req.body);
  res.status(r.status).json(r.error ? { error: r.error } : { message: r.message });
});

// Admin: create a student account
app.post('/api/students', requireAdmin, async (req, res) => {
  const r = await createStudent(req.body);
  res.status(r.status).json(r.error ? { error: r.error } : { message: r.message });
});

// Admin: create a staff account
app.post('/api/staff', requireAdmin, async (req, res) => {
  const clean = (v) => (typeof v === 'string' ? v.trim() : v);
  const first_name = clean(req.body.first_name);
  const last_name = clean(req.body.last_name);
  const position = clean(req.body.position);
  const email = clean(req.body.email);
  const password = req.body.password;

  if (!email || !password || !first_name || !last_name || !position) {
    return res.status(400).json({ error: 'All fields are required' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Enter a valid email address' });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters' });
  }

  try {
    const hash = await bcrypt.hash(password, 10);
    // username column is still required by the table, so it mirrors the email
    await pool.query(
      `INSERT INTO osas_staff
       (first_name, last_name, position, email, username, password_hash, role)
       VALUES (?, ?, ?, ?, ?, ?, 'Staff')`,
      [first_name, last_name, position, email, email, hash]
    );
    res.status(201).json({ message: 'Staff account created' });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'A staff account with that email already exists' });
    }
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

// ---------- Login (staff/admin by username, students by student number or email) ----------
app.post('/api/login', async (req, res) => {
  try {
    const id = (req.body.id || '').trim();
    const password = req.body.password || '';
    const type = req.body.type === 'staff' ? 'staff' : 'student';

    // Staff tab: staff by email, admin by username.
    // Student tab: admin by username only (students are checked below).
    const [staffRows] = await pool.query(
      type === 'staff'
        ? `SELECT * FROM osas_staff
           WHERE (role = 'Admin' AND username = ?) OR (role <> 'Admin' AND email = ?)`
        : `SELECT * FROM osas_staff WHERE role = 'Admin' AND username = ?`,
      type === 'staff' ? [id, id] : [id]
    );
    const staff = staffRows[0];
    if (staff) {
      if (!(await bcrypt.compare(password, staff.password_hash))) {
        return res.status(401).json({ error: 'Wrong login or password' });
      }
      const token = jwt.sign(
        { staff_id: staff.staff_id, role: staff.role },
        process.env.JWT_SECRET,
        { expiresIn: '8h' }
      );
      return res.json({
        token,
        role: staff.role,
        name: `${staff.first_name} ${staff.last_name}`.trim(),
      });
    }

    if (type === 'student') {
      const [stuRows] = await pool.query(
        'SELECT * FROM students WHERE student_number = ?',
        [id]
      );
      const student = stuRows[0];
      if (student && student.password_hash &&
          (await bcrypt.compare(password, student.password_hash))) {
        const token = jwt.sign(
          { student_id: student.student_id, role: 'Student' },
          process.env.JWT_SECRET,
          { expiresIn: '8h' }
        );
        return res.json({
          token,
          role: 'Student',
          name: `${student.first_name} ${student.last_name}`,
        });
      }
    }

    res.status(401).json({ error: 'Wrong login or password' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

// ---------- Profile ----------
app.get('/api/profile', requireLogin, async (req, res) => {
  try {
    if (isStudent(req)) {
      const [rows] = await pool.query(
        `SELECT student_number, first_name, middle_name, last_name, email,
                contact_number, course, year_level, registration_date
         FROM students WHERE student_id = ?`,
        [req.user.student_id]
      );
      if (rows.length === 0) return res.status(404).json({ error: 'Profile not found' });
      return res.json({ role: 'Student', ...rows[0] });
    }
    const [rows] = await pool.query(
      `SELECT first_name, last_name, position, email, username
       FROM osas_staff WHERE staff_id = ?`,
      [req.user.staff_id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Profile not found' });
    res.json({ role: req.user.role, ...rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

app.put('/api/profile', requireLogin, async (req, res) => {
  const clean = (v) => (typeof v === 'string' ? v.trim() : v);
  const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e || '');

  try {
    if (isStudent(req)) {
      const first_name = clean(req.body.first_name);
      const middle_name = clean(req.body.middle_name) || null;
      const last_name = clean(req.body.last_name);
      const email = clean(req.body.email);
      const contact_number = clean(req.body.contact_number) || null;
      const course = clean(req.body.course);
      const year_level = Number(req.body.year_level);

      if (!first_name || !last_name || !email || !course) {
        return res.status(400).json({ error: 'Please fill in all required fields' });
      }
      if (!emailOk(email)) {
        return res.status(400).json({ error: 'Enter a valid email address' });
      }
      if (contact_number && !/^[0-9+\-\s()]{7,20}$/.test(contact_number)) {
        return res.status(400).json({ error: 'Enter a valid contact number' });
      }
      if (!Number.isInteger(year_level) || year_level < 1 || year_level > 6) {
        return res.status(400).json({ error: 'Year level must be 1 to 6' });
      }

      await pool.query(
        `UPDATE students
         SET first_name = ?, middle_name = ?, last_name = ?, email = ?,
             contact_number = ?, course = ?, year_level = ?
         WHERE student_id = ?`,
        [first_name, middle_name, last_name, email, contact_number, course,
         year_level, req.user.student_id]
      );
      return res.json({ message: 'Profile updated' });
    }

    // Staff and admin
    const first_name = clean(req.body.first_name);
    const last_name = clean(req.body.last_name) || '';
    const email = clean(req.body.email);

    if (!first_name || (req.user.role !== 'Admin' && !last_name)) {
      return res.status(400).json({ error: 'Please fill in all required fields' });
    }
    if (!emailOk(email)) {
      return res.status(400).json({ error: 'Enter a valid email address' });
    }

    // staff log in with their email, so their username follows it
    await pool.query(
      `UPDATE osas_staff
       SET first_name = ?, last_name = ?, email = ?,
           username = IF(role = 'Admin', username, ?)
       WHERE staff_id = ?`,
      [first_name, last_name, email, email, req.user.staff_id]
    );
    res.json({ message: 'Profile updated' });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'That email is already in use' });
    }
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

app.put('/api/profile/password', requireLogin, async (req, res) => {
  const { current_password, new_password } = req.body;
  if (!current_password || !new_password) {
    return res.status(400).json({ error: 'Please fill in all fields' });
  }
  if (new_password.length < 8) {
    return res.status(400).json({ error: 'New password must be at least 8 characters' });
  }
  try {
    const student = isStudent(req);
    const table = student ? 'students' : 'osas_staff';
    const idCol = student ? 'student_id' : 'staff_id';
    const id = student ? req.user.student_id : req.user.staff_id;

    const [rows] = await pool.query(
      `SELECT password_hash FROM ${table} WHERE ${idCol} = ?`,
      [id]
    );
    if (rows.length === 0 || !(await bcrypt.compare(current_password, rows[0].password_hash))) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }

    const hash = await bcrypt.hash(new_password, 10);
    await pool.query(`UPDATE ${table} SET password_hash = ? WHERE ${idCol} = ?`, [hash, id]);
    res.json({ message: 'Password changed' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

// ---------- Create scholarships and requirements (staff + admin) ----------
app.get('/api/requirements', requireStaff, async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT requirement_id, requirement_name, description FROM requirement_type ORDER BY requirement_name'
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

app.post('/api/requirements', requireStaff, async (req, res) => {
  const name = (req.body.requirement_name || '').trim();
  const description = (req.body.description || '').trim() || null;
  if (!name) {
    return res.status(400).json({ error: 'Requirement name is required' });
  }
  try {
    const [result] = await pool.query(
      'INSERT INTO requirement_type (requirement_name, description) VALUES (?, ?)',
      [name, description]
    );
    res.status(201).json({ requirement_id: result.insertId });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'That requirement already exists' });
    }
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

app.post('/api/scholarships', requireStaff, async (req, res) => {
  const clean = (v) => (typeof v === 'string' ? v.trim() : '');
  const name = clean(req.body.scholarship_name);
  const description = clean(req.body.description) || null;
  const eligibility = clean(req.body.eligibility_criteria);
  const start = clean(req.body.application_start_date);
  const end = clean(req.body.application_end_date);
  const requirements = Array.isArray(req.body.requirements) ? req.body.requirements : [];

  if (!name || !eligibility || !start || !end) {
    return res.status(400).json({ error: 'Please fill in all required fields' });
  }
  const dateOk = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d);
  if (!dateOk(start) || !dateOk(end)) {
    return res.status(400).json({ error: 'Enter valid dates' });
  }
  if (end < start) {
    return res.status(400).json({ error: 'End date cannot be before the start date' });
  }

  // one row per requirement, no duplicates
  const seen = new Set();
  const rows = [];
  for (const r of requirements) {
    const id = Number(r.requirement_id);
    if (!Number.isInteger(id) || seen.has(id)) continue;
    seen.add(id);
    rows.push({ id, mandatory: r.is_mandatory ? 1 : 0 });
  }
  if (rows.length === 0) {
    return res.status(400).json({ error: 'Choose at least one requirement' });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [dupe] = await conn.query(
      'SELECT 1 FROM scholarships WHERE LOWER(scholarship_name) = LOWER(?)',
      [name]
    );
    if (dupe.length > 0) {
      await conn.rollback();
      return res.status(409).json({ error: 'A scholarship with that name already exists' });
    }

    const [valid] = await conn.query(
      'SELECT requirement_id FROM requirement_type WHERE requirement_id IN (?)',
      [rows.map((r) => r.id)]
    );
    if (valid.length !== rows.length) {
      await conn.rollback();
      return res.status(400).json({ error: 'One of the requirements does not exist' });
    }

    const [result] = await conn.query(
      `INSERT INTO scholarships
       (scholarship_name, description, eligibility_criteria, application_start_date, application_end_date)
       VALUES (?, ?, ?, ?, ?)`,
      [name, description, eligibility, start, end]
    );

    await conn.query(
      'INSERT INTO scholarship_requirement (scholarship_id, requirement_id, is_mandatory) VALUES ?',
      [rows.map((r) => [result.insertId, r.id, r.mandatory])]
    );

    await conn.commit();
    res.status(201).json({ scholarship_id: result.insertId });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  } finally {
    conn.release();
  }
});

// Replace an uploaded document (student for their own, admin for any)
function uploadOne(req, res, next) {
  upload.single('file')(req, res, (err) => {
    if (err) {
      const msg = err.code === 'LIMIT_FILE_SIZE' ? 'File is too large (max 5 MB)' : 'Upload failed';
      return res.status(400).json({ error: msg });
    }
    next();
  });
}

app.put('/api/documents/:id/replace', requireStudentOrAdmin, uploadOne, async (req, res) => {
  const discard = () => { if (req.file) fs.unlink(req.file.path, () => {}); };
  try {
    if (!req.file) return res.status(400).json({ error: 'Please choose a file' });

    const [rows] = await pool.query(
      `SELECT d.file_name, d.verification_status, a.student_id
       FROM submitted_document d
       JOIN applications a ON a.application_id = d.application_id
       WHERE d.document_id = ?`,
      [req.params.id]
    );
    if (rows.length === 0 || (isStudent(req) && rows[0].student_id !== req.user.student_id)) {
      discard();
      return res.status(404).json({ error: 'Document not found' });
    }
    if (rows[0].verification_status === 'Verified') {
      discard();
      return res.status(400).json({ error: 'This document is already verified and cannot be replaced' });
    }

    await pool.query(
      `UPDATE submitted_document
       SET file_name = ?, submission_date = NOW(),
           verification_status = 'Pending', verified_by = NULL
       WHERE document_id = ?`,
      [req.file.filename, req.params.id]
    );

    // remove the old file from disk
    fs.unlink(path.join(uploadDir, path.basename(rows[0].file_name)), () => {});
    res.json({ message: 'Document replaced' });
  } catch (err) {
    discard();
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

app.listen(process.env.PORT, () => {
  console.log(`API running at http://localhost:${process.env.PORT}`);
});