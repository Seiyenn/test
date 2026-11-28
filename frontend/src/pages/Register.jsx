import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { API } from '../api';

const empty = {
  student_number: '', first_name: '', middle_name: '', last_name: '',
  email: '', contact_number: '', course: '', year_level: '',
  password: '', confirm: '',
};

export default function Register() {
  const navigate = useNavigate();
  const [form, setForm] = useState(empty);
  const [showPass, setShowPass] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setMessage('');

    if (form.password.length < 8) {
      return setMessage('Password must be at least 8 characters');
    }
    if (form.password !== form.confirm) {
      return setMessage('Passwords do not match');
    }

    setBusy(true);
    try {
      const { confirm, ...payload } = form;
      const res = await fetch(`${API}/api/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok) {
        navigate('/login', { state: { registered: true } });
      } else {
        setMessage(data.error);
      }
    } catch {
      setMessage('Cannot reach the backend. Is it running?');
    }
    setBusy(false);
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card wide">
        <h1>Create an account</h1>
        <p className="page-sub">Student registration for ParSU-SMART</p>

        <form onSubmit={submit}>
          <div className="form-grid">
            <div className="field full">
              <label>Student ID *</label>
              <input value={form.student_number} onChange={set('student_number')} required />
            </div>

            <div className="field">
              <label>First name *</label>
              <input value={form.first_name} onChange={set('first_name')} required />
            </div>
            <div className="field">
              <label>Middle name</label>
              <input value={form.middle_name} onChange={set('middle_name')} />
            </div>
            <div className="field full">
              <label>Last name *</label>
              <input value={form.last_name} onChange={set('last_name')} required />
            </div>

            <div className="field">
              <label>Email *</label>
              <input type="email" value={form.email} onChange={set('email')} required />
            </div>
            <div className="field">
              <label>Contact number</label>
              <input value={form.contact_number} onChange={set('contact_number')} />
            </div>

            <div className="field">
              <label>Course *</label>
              <input value={form.course} onChange={set('course')} required />
            </div>
            <div className="field">
              <label>Year level *</label>
              <select value={form.year_level} onChange={set('year_level')} required>
                <option value="">Select year</option>
                {[1, 2, 3, 4].map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </div>

            <div className="field">
              <label>Password *</label>
              <input
                type={showPass ? 'text' : 'password'}
                value={form.password}
                onChange={set('password')}
                required
              />
              <div className="hint">At least 8 characters</div>
            </div>
            <div className="field">
              <label>Confirm password *</label>
              <input
                type={showPass ? 'text' : 'password'}
                value={form.confirm}
                onChange={set('confirm')}
                required
              />
            </div>
          </div>

          <label className="show-pass">
            <input type="checkbox" checked={showPass} onChange={(e) => setShowPass(e.target.checked)} />
            Show passwords
          </label>

          <button type="submit" disabled={busy}>
            {busy ? 'Creating account...' : 'Create account'}
          </button>
          {message && <p className="error">{message}</p>}
        </form>

        <p className="auth-switch">
          Already have an account? <Link to="/login">Log in</Link>
        </p>
      </div>
    </div>
  );
}