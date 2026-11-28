import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { API, authFetch, canReview, canApply } from '../api';

const STATUSES = ['Pending', 'Under Review', 'Approved', 'Rejected'];

// uploaded names start with a timestamp, so hide it when displaying
const shortName = (n) => n.replace(/^\d{10,}-/, '');

export default function ApplicationDetail() {
  const { id } = useParams();
  const reviewer = canReview(); // staff + admin: verify, change status
  const uploader = canApply();  // student + admin: upload, replace
  const [app, setApp] = useState(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('Under Review');
  const [remarks, setRemarks] = useState('');
  const [requirements, setRequirements] = useState([]);
  const [requirementId, setRequirementId] = useState('');
  const [file, setFile] = useState(null);

  function load() {
    authFetch(`${API}/api/applications/${id}`)
      .then((r) => {
        if (!r.ok) throw new Error();
        return r.json();
      })
      .then(setApp)
      .catch(() => setError('Application not found'));
  }

  useEffect(() => {
    load();
    authFetch(`${API}/api/applications/${id}/requirements`)
      .then((r) => r.json())
      .then(setRequirements);
  }, [id]);

  async function verifyDocument(docId) {
    const res = await authFetch(`${API}/api/documents/${docId}/verify`, { method: 'PUT' });
    if (!res.ok) alert('Please log in again');
    load();
  }

  async function changeStatus(e) {
    e.preventDefault();
    const res = await authFetch(`${API}/api/applications/${id}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, remarks }),
    });
    if (res.ok) {
      setRemarks('');
      load();
    } else {
      alert('Could not update status. Please log in again.');
    }
  }

  async function uploadDocument(e) {
    e.preventDefault();
    const formEl = e.target;
    const form = new FormData();
    form.append('requirement_id', requirementId);
    form.append('file', file);
    const res = await authFetch(`${API}/api/applications/${id}/documents`, {
      method: 'POST',
      body: form,
    });
    if (res.ok) {
      setFile(null);
      setRequirementId('');
      formEl.reset();
      load();
    } else {
      const data = await res.json().catch(() => ({}));
      alert(data.error || 'Upload failed');
    }
  }

  async function replaceDocument(docId, chosen, input) {
    if (!chosen) return;
    if (!window.confirm(`Replace this document with "${chosen.name}"? It will go back to Pending.`)) {
      input.value = '';
      return;
    }
    const form = new FormData();
    form.append('file', chosen);
    const res = await authFetch(`${API}/api/documents/${docId}/replace`, {
      method: 'PUT',
      body: form,
    });
    input.value = '';
    if (res.ok) {
      load();
    } else {
      const data = await res.json().catch(() => ({}));
      alert(data.error || 'Could not replace the file');
    }
  }

  if (error) return <p className="error">{error}</p>;
  if (!app) return <p>Loading...</p>;

  // requirements that have no uploaded document yet
  const missing = requirements.filter(
    (r) => !app.documents.some((d) => d.requirement_name === r.requirement_name)
  );

  return (
    <div>
      <h1>Application #{app.application_id}</h1>
      <p>
        {app.student_name} ({app.student_number}) applied for{' '}
        <strong>{app.scholarship_name}</strong>, {app.academic_year} {app.semester}
      </p>
      <p>
        Current status:{' '}
        <span className={`badge ${app.current_status.replace(' ', '-')}`}>
          {app.current_status}
        </span>
      </p>
      {app.notes && <p><strong>Notes:</strong> {app.notes}</p>}

      <div className="card">
        <h2>Documents</h2>
        <table>
          <thead>
            <tr>
              <th>Requirement</th>
              <th>File</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {app.documents.map((d) => {
              const verified = d.verification_status === 'Verified';
              return (
                <tr key={d.document_id}>
                  <td>{d.requirement_name}</td>
                  <td>
                    <a href={`${API}/uploads/${d.file_name}`} target="_blank" rel="noreferrer">
                      {shortName(d.file_name)}
                    </a>
                  </td>
                  <td>
                    <span className={`badge ${d.verification_status}`}>
                      {d.verification_status}
                    </span>
                  </td>
                  <td>
                    <div className="cell-actions">
                      {reviewer && !verified && (
                        <button className="btn-sm" onClick={() => verifyDocument(d.document_id)}>
                          Verify
                        </button>
                      )}
                      {uploader && !verified && (
                        <label className="btn btn-sm btn-outline file-btn">
                          Replace file
                          <input
                            type="file"
                            accept=".pdf,.jpg,.jpeg,.png"
                            hidden
                            onChange={(e) =>
                              replaceDocument(d.document_id, e.target.files[0], e.target)
                            }
                          />
                        </label>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {app.documents.length === 0 && (
              <tr><td colSpan="4" className="empty">No documents uploaded.</td></tr>
            )}
          </tbody>
        </table>
        {uploader && <p className="hint">Uploaded the wrong file? Use Replace file. Verified documents cannot be replaced.</p>}
      </div>

      {uploader && missing.length > 0 && (
        <div className="card">
          <h2>Upload a missing document</h2>
          <form onSubmit={uploadDocument}>
            <div className="toolbar">
              <select value={requirementId} onChange={(e) => setRequirementId(e.target.value)} required>
                <option value="">Select requirement</option>
                {missing.map((r) => (
                  <option key={r.requirement_id} value={r.requirement_id}>
                    {r.requirement_name}
                  </option>
                ))}
              </select>
              <input type="file" onChange={(e) => setFile(e.target.files[0])} required />
              <button type="submit">Upload</button>
            </div>
          </form>
        </div>
      )}

      {reviewer && (
        <div className="card">
          <h2>Change status</h2>
          <form onSubmit={changeStatus}>
            <div className="toolbar">
              <select value={status} onChange={(e) => setStatus(e.target.value)}>
                {STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
              <input
                placeholder="Remarks"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
              />
              <button type="submit">Update</button>
            </div>
          </form>
        </div>
      )}

      <div className="card">
        <h2>Status history</h2>
        <ol>
          {app.history.map((h) => (
            <li key={h.history_no}>
              {h.status}: {h.remarks} (by {h.updated_by},{' '}
              {new Date(h.status_date).toLocaleString()})
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}