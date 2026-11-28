import { useEffect, useState } from 'react';
import { Routes, Route, NavLink, Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import Dashboard from './pages/Dashboard';
import Scholarships from './pages/Scholarships';
import CreateScholarship from './pages/CreateScholarship';
import Applications from './pages/Applications';
import ApplicationDetail from './pages/ApplicationDetail';
import Apply from './pages/Apply';
import Login from './pages/Login';
import Register from './pages/Register';
import Admin from './pages/Admin';
import Profile from './pages/Profile';
import { getToken, isAdmin, canApply } from './api';

function logout() {
  localStorage.clear();
  window.location.href = '/login';
}

export default function App() {
  const [name, setName] = useState(localStorage.getItem('name') || '');
  const location = useLocation();
  const navigate = useNavigate();
  const loggedIn = !!getToken();
  const isAuthPage = ['/login', '/register'].includes(location.pathname);

  // pages that sit one level below another page get a back arrow
  let backTo = null;
  if (location.pathname.startsWith('/applications/')) backTo = '/applications';
  else if (location.pathname === '/scholarships/new') backTo = '/scholarships';

  // keep the top bar name in sync after a profile edit
  useEffect(() => {
    const update = () => setName(localStorage.getItem('name') || '');
    window.addEventListener('profile-updated', update);
    return () => window.removeEventListener('profile-updated', update);
  }, []);

  // Login and Register: no sidebar, no top bar
  if (isAuthPage) {
    if (loggedIn) return <Navigate to="/" replace />;
    return (
      <div className="auth-page">
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
        </Routes>
      </div>
    );
  }

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">
          <img src="/logo.png" alt="" onError={(e) => (e.target.style.display = 'none')} />
          <h2>ParSU-SMART</h2>
          <p>Scholarship Management and Application Records Tracking System</p>
        </div>

        <nav className="side-nav">
          {loggedIn && <NavLink to="/" end>Dashboard</NavLink>}
          <NavLink to="/scholarships">Scholarships</NavLink>
          {loggedIn && <NavLink to="/applications">Applications</NavLink>}
          {canApply() && <NavLink to="/apply">Apply</NavLink>}
          {loggedIn && <NavLink to="/profile">Profile</NavLink>}
          {isAdmin() && <NavLink to="/admin">Admin</NavLink>}
          {!loggedIn && <NavLink to="/login">Login</NavLink>}
        </nav>

        {loggedIn && (
          <div className="side-bottom">
            <button className="side-logout" onClick={logout}>Logout</button>
          </div>
        )}
      </aside>

      <div className="main">
        <header className="topbar">
          {backTo && (
            <button className="back-btn" onClick={() => navigate(backTo)} aria-label="Back">
              &larr;
            </button>
          )}
          <span className="spacer" />
          {loggedIn && (
            <Link to="/profile" className="user-chip">
              <div className="avatar">{name.charAt(0).toUpperCase()}</div>
              {name}
            </Link>
          )}
        </header>

        <main className="content">
          <Routes>
            <Route path="/" element={loggedIn ? <Dashboard /> : <Navigate to="/scholarships" replace />} />
            <Route path="/scholarships" element={<Scholarships />} />
            <Route path="/scholarships/new" element={<CreateScholarship />} />
            <Route path="/applications" element={<Applications />} />
            <Route path="/applications/:id" element={<ApplicationDetail />} />
            <Route path="/apply" element={<Apply />} />
            <Route path="/profile" element={loggedIn ? <Profile /> : <Navigate to="/login" replace />} />
            <Route path="/admin" element={<Admin />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}