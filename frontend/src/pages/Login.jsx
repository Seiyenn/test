import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { API } from '../api';

export default function Login() {
  const location = useLocation();
  const [type, setType] = useState('student');
  const [id, setId] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [message, setMessage] = useState('');

  const isStudent = type === 'student';

  function switchTab(next) {
    setType(next);
    setId('');
    setPassword('');
    setMessage('');
  }

  async function submit(e) {
    e.preventDefault();
    setMessage('Logging in...');
    try {
      const res = await fetch(`${API}/api/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, password, type }),
      });
      const data = await res.json();
      if (res.ok) {
        localStorage.setItem('token', data.token);
        localStorage.setItem('name', data.name);
        localStorage.setItem('role', data.role);
        window.location.href = '/';
      } else {
        setMessage(data.error || 'Login failed');
      }
    } catch {
      setMessage('Cannot reach the backend. Is it running?');
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <h1>Login</h1>
        <p className="page-sub">Sign in to your account</p>

        {location.state?.registered && (
          <div className="notice">Account created. You can now log in.</div>
        )}

        <div className="tabs">
          <button
            type="button"
            className={isStudent ? 'active' : ''}
            onClick={() => switchTab('student')}
          >
            Student
          </button>
          <button
            type="button"
            className={!isStudent ? 'active' : ''}
            onClick={() => switchTab('staff')}
          >
            Staff
          </button>
        </div>

        <form onSubmit={submit}>
          <div className="field">
            <label>{isStudent ? 'Student ID' : 'Email'}</label>
            <input
              type="text"
              placeholder={isStudent ? 'Enter your student ID' : 'Enter your email'}
              value={id}
              onChange={(e) => setId(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label>Password</label>
            <input
              type={showPass ? 'text' : 'password'}
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <label className="show-pass">
            <input type="checkbox" checked={showPass} onChange={(e) => setShowPass(e.target.checked)} />
            Show password
          </label>
          <button type="submit">Sign In</button>
          {message && <p className="error">{message}</p>}
        </form>

        {isStudent && (
          <p className="auth-switch">
            Don't have an account? <Link to="/register">Register</Link>
          </p>
        )}
      </div>
    </div>
  );
}