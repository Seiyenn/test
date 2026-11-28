import { useEffect, useState } from 'react';
import { API, authFetch, getRole } from '../api';

const json = { 'Content-Type': 'application/json' };

export default function Profile() {
  const role = getRole();
  const student = role === 'Student';

  const [form, setForm] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [pwMessage, setPwMessage] = useState('');
  const [pwError, setPwError] = useState('');

  useEffect(() => {
    authFetch(`${API}/api/profile`)
      .then((r) => {
        if (!r.ok) throw new Error();
        return r.json();
      })
      .then(setForm)
      .catch(() => setError('Could not load your profile'));
  }, []);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function save(e) {
    e.preventDefault();
    setMessage('');
    setError('');
    const res = await authFetch(`${API}/api/profile`, {
      method: 'PUT',
      headers: json,
      body: JSON.stringify(form),
    });
    const data = await res.json();
    if (res.ok) {
      const newName = `${form.first_name} ${form.last_name}`.trim();
      localStorage.setItem('name', newName);
      window.dispatchEvent(new Event('profile-updated'));
      setMessage('Profile updated');
    } else {
      setError(data.error);
    }
  }

  async function changePassword(e) {
    e.preventDefault();
    setPwMessage('');
    setPwError('');
    if (pw.next.length < 8) return setPwError('New password must be at least 8 characters');
    if (pw.next !== pw.confirm) return setPwError('New passwords do not match');

    const res = await authFetch(`${API}/api/profile/password`, {
      method: 'PUT',
      headers: json,
      body: JSON.stringify({ current_password: pw.current, new_password: pw.next }),
    });
    const data = await res.json();
    if (res.ok) {
      setPw({ current: '', next: '', confirm: '' });
      setPwMessage('Password changed');
    } else {
      setPwError(data.error);
    }
  }

  if (!form) return error ? <p className="error">{error}</p> : <p>Loading...</p>;

  return (
    <div>
      <div className="page-banner">
        <h1>My Profile</h1>
        <p>View and update your account information.</p>
      </div>

      <form className="card apply-form" onSubmit={save}>
        <h2>{student ? 'Student Information' : 'Account Information'}</h2>

        <div className="form-grid">
          {student ? (
            <>
              <div>
                <label>Student ID</label>
                <input value={form.student_number} readOnly />
              </div>
              <div>
                <label>Registered</label>
                <input
                  value={
                    form.registration_date
                      ? new Date(form.registration_date).toLocaleDateString('en-PH', {
                          month: 'short', day: 'numeric', year: 'numeric',
                        })
                      : ''
                  }
                  readOnly
                />
              </div>

              <div>
                <label>First name *</label>
                <input value={form.first_name} onChange={set('first_name')} required />
              </div>
              <div>
                <label>Middle name</label>
                <input value={form.middle_name || ''} onChange={set('middle_name')} />
              </div>
              <div className="full">
                <label>Last name *</label>
                <input value={form.last_name} onChange={set('last_name')} required />
              </div>

              <div>
                <label>Email *</label>
                <input type="email" value={form.email} onChange={set('email')} required />
              </div>
              <div>
                <label>Contact number</label>
                <input
                  placeholder="Enter contact number"
                  value={form.contact_number || ''}
                  onChange={set('contact_number')}
                />
              </div>

              <div>
                <label>Course *</label>
                <input value={form.course} onChange={set('course')} required />
              </div>
              <div>
                <label>Year level *</label>
                <select value={form.year_level} onChange={set('year_level')} required>
                  {[1, 2, 3, 4].map((y) => <option key={y} value={y}>{y}</option>)}
                </select>
              </div>
            </>
          ) : (
            <>
              <div>
                <label>Role</label>
                <input value={role} readOnly />
              </div>
              <div>
                <label>{role === 'Admin' ? 'Username' : 'Position'}</label>
                <input value={role === 'Admin' ? form.username : form.position} readOnly />
              </div>

              <div>
                <label>First name *</label>
                <input value={form.first_name} onChange={set('first_name')} required />
              </div>
              <div>
                <label>Last name{role === 'Admin' ? '' : ' *'}</label>
                <input
                  value={form.last_name || ''}
                  onChange={set('last_name')}
                  required={role !== 'Admin'}
                />
              </div>

              <div className="full">
                <label>Email *</label>
                <input type="email" value={form.email} onChange={set('email')} required />
                {role !== 'Admin' && (
                  <div className="hint">This is also what you use to log in.</div>
                )}
              </div>
            </>
          )}
        </div>

        {message && <div className="notice" style={{ marginTop: 16 }}>{message}</div>}
        {error && <p className="error">{error}</p>}

        <div className="actions">
          <button type="submit">Save changes</button>
        </div>
      </form>

      <form className="card apply-form" onSubmit={changePassword}>
        <h2>Change Password</h2>
        <div className="form-grid">
          <div className="full">
            <label>Current password</label>
            <input
              type="password"
              placeholder="Enter your current password"
              value={pw.current}
              onChange={(e) => setPw({ ...pw, current: e.target.value })}
              required
            />
          </div>
          <div>
            <label>New password</label>
            <input
              type="password"
              placeholder="At least 8 characters"
              value={pw.next}
              onChange={(e) => setPw({ ...pw, next: e.target.value })}
              required
            />
          </div>
          <div>
            <label>Confirm new password</label>
            <input
              type="password"
              placeholder="Confirm new password"
              value={pw.confirm}
              onChange={(e) => setPw({ ...pw, confirm: e.target.value })}
              required
            />
          </div>
        </div>

        {pwMessage && <div className="notice" style={{ marginTop: 16 }}>{pwMessage}</div>}
        {pwError && <p className="error">{pwError}</p>}

        <div className="actions">
          <button type="submit">Change password</button>
        </div>
      </form>
    </div>
  );
}