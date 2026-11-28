import { useEffect, useState } from 'react';
import { API, authFetch, isAdmin } from '../api';

const emptyStaff = { email: '', password: '', first_name: '', last_name: '', position: '' };
const emptyStudent = {
  student_number: '', first_name: '', last_name: '', email: '',
  course: '', year_level: '', password: '',
};

export default function Admin() {
  const [staff, setStaff] = useState([]);
  const [students, setStudents] = useState([]);
  const [applications, setApplications] = useState([]);
  const [message, setMessage] = useState('');
  const [staffForm, setStaffForm] = useState(emptyStaff);
  const [studentForm, setStudentForm] = useState(emptyStudent);

  async function loadAll() {
    const [s, st, a] = await Promise.all([
      authFetch(`${API}/api/staff`).then((r) => r.json()),
      authFetch(`${API}/api/students`).then((r) => r.json()),
      authFetch(`${API}/api/applications`).then((r) => r.json()),
    ]);
    setStaff(s);
    setStudents(st);
    setApplications(a);
  }

  useEffect(() => {
    if (isAdmin()) loadAll();
  }, []);

  async function remove(path, label) {
    if (!window.confirm(`Delete ${label}? This cannot be undone.`)) return;
    const res = await authFetch(`${API}${path}`, { method: 'DELETE' });
    const data = await res.json();
    setMessage(res.ok ? data.message : data.error);
    loadAll();
  }

  async function create(path, body, reset) {
    const res = await authFetch(`${API}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    setMessage(res.ok ? data.message : data.error);
    if (res.ok) {
      reset();
      loadAll();
    }
  }

  const setS = (k) => (e) => setStaffForm({ ...staffForm, [k]: e.target.value });
  const setSt = (k) => (e) => setStudentForm({ ...studentForm, [k]: e.target.value });

  if (!isAdmin()) return <p className="error">Admins only.</p>;

  return (
    <div>
      <h1>Admin</h1>
      {message && <p><strong>{message}</strong></p>}

      <div className="card">
        <h2>Create staff account</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            create('/api/staff', staffForm, () => setStaffForm(emptyStaff));
          }}
        >
          <div className="toolbar">
            <input type="email" placeholder="Email (used to log in)" value={staffForm.email} onChange={setS('email')} required />
            <input type="password" placeholder="Password (min 8 characters)" value={staffForm.password} onChange={setS('password')} required />
          </div>
          <div className="toolbar">
            <input placeholder="First name" value={staffForm.first_name} onChange={setS('first_name')} required />
            <input placeholder="Last name" value={staffForm.last_name} onChange={setS('last_name')} required />
          </div>
          <div className="toolbar">
            <input placeholder="Position" value={staffForm.position} onChange={setS('position')} required />
          </div>
          <button type="submit">Create staff</button>
        </form>
      </div>

      <div className="card">
        <h2>Create student account</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            create('/api/students', studentForm, () => setStudentForm(emptyStudent));
          }}
        >
          <div className="toolbar">
            <input placeholder="Student ID" value={studentForm.student_number} onChange={setSt('student_number')} required />
            <input type="password" placeholder="Password (min 8 characters)" value={studentForm.password} onChange={setSt('password')} required />
          </div>
          <div className="toolbar">
            <input placeholder="First name" value={studentForm.first_name} onChange={setSt('first_name')} required />
            <input placeholder="Last name" value={studentForm.last_name} onChange={setSt('last_name')} required />
          </div>
          <div className="toolbar">
            <input type="email" placeholder="Email" value={studentForm.email} onChange={setSt('email')} required />
            <input placeholder="Course" value={studentForm.course} onChange={setSt('course')} required />
            <select value={studentForm.year_level} onChange={setSt('year_level')} required>
              <option value="">Year</option>
              {[1, 2, 3, 4].map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          <button type="submit">Create student</button>
        </form>
      </div>

      <h2>Staff</h2>
      <table>
        <thead>
          <tr><th>Name</th><th>Email</th><th>Position</th><th></th></tr>
        </thead>
        <tbody>
          {staff.map((s) => (
            <tr key={s.staff_id}>
              <td>{`${s.first_name} ${s.last_name}`.trim()}</td>
              <td>{s.email}</td>
              <td>{s.position}</td>
              <td>
                <button onClick={() => remove(`/api/staff/${s.staff_id}`, s.email)}>
                  Delete
                </button>
              </td>
            </tr>
          ))}
          {staff.length === 0 && (
            <tr><td colSpan="4" className="empty">No staff accounts.</td></tr>
          )}
        </tbody>
      </table>

      <h2>Students</h2>
      <table>
        <thead>
          <tr><th>Name</th><th>Student ID</th><th>Email</th><th></th></tr>
        </thead>
        <tbody>
          {students.map((s) => (
            <tr key={s.student_id}>
              <td>{s.first_name} {s.last_name}</td>
              <td>{s.student_number}</td>
              <td>{s.email}</td>
              <td>
                <button
                  onClick={() =>
                    remove(`/api/students/${s.student_id}`, `${s.first_name} ${s.last_name} and their applications`)
                  }
                >
                  Delete
                </button>
              </td>
            </tr>
          ))}
          {students.length === 0 && (
            <tr><td colSpan="4" className="empty">No students.</td></tr>
          )}
        </tbody>
      </table>

      <h2>Applications</h2>
      <table>
        <thead>
          <tr><th>ID</th><th>Student</th><th>Scholarship</th><th>Status</th><th></th></tr>
        </thead>
        <tbody>
          {applications.map((a) => (
            <tr key={a.application_id}>
              <td>{a.application_id}</td>
              <td>{a.student_name}</td>
              <td>{a.scholarship_name}</td>
              <td>{a.current_status}</td>
              <td>
                <button
                  onClick={() => remove(`/api/applications/${a.application_id}`, `application #${a.application_id}`)}
                >
                  Delete
                </button>
              </td>
            </tr>
          ))}
          {applications.length === 0 && (
            <tr><td colSpan="5" className="empty">No applications.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}