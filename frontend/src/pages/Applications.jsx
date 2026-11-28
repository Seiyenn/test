import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { API, authFetch, getRole } from '../api';

export default function Applications() {
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  useEffect(() => {
    authFetch(`${API}/api/applications`)
      .then((r) => {
        if (!r.ok) throw new Error();
        return r.json();
      })
      .then(setItems)
      .catch(() => setError('Please log in to see applications'));
  }, []);

  const shown = items.filter((a) => {
    const text = `${a.student_name} ${a.student_number} ${a.scholarship_name}`.toLowerCase();
    return (
      text.includes(search.toLowerCase()) &&
      (statusFilter === '' || a.current_status === statusFilter)
    );
  });

  return (
    <div>
      <h1>{getRole() === 'Student' ? 'My Applications' : 'Applications'}</h1>
      <p className="page-sub">Track scholarship applications and their status.</p>
      {error && <p className="error">{error}</p>}

      <div className="card">
        <div className="toolbar">
          <input
            placeholder="Search student or scholarship..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All Status</option>
            <option>Pending</option>
            <option>Under Review</option>
            <option>Approved</option>
            <option>Rejected</option>
          </select>
        </div>

        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Student Name</th>
              <th>Scholarship</th>
              <th>Term</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((a) => (
              <tr key={a.application_id}>
                <td>{a.application_id}</td>
                <td>{a.student_name}</td>
                <td>{a.scholarship_name}</td>
                <td>{a.academic_year} {a.semester}</td>
                <td>
                  <span className={`badge ${a.current_status.replace(' ', '-')}`}>
                    {a.current_status}
                  </span>
                </td>
                <td><Link className="btn btn-sm" to={`/applications/${a.application_id}`}>View</Link></td>
              </tr>
            ))}
            {shown.length === 0 && (
              <tr><td colSpan="6" className="empty">No applications found.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}