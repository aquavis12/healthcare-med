import { useEffect, useState } from 'react'
import { api } from '../utils/api'

export default function Dashboard({ onSelectPatient, onAddPatient, onQuickAnalyze }) {
  const [patients, setPatients] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')
  const [showQuickAdd, setShowQuickAdd] = useState(false)
  const [quickAddName, setQuickAddName] = useState('')
  const [quickAdding, setQuickAdding] = useState(false)

  useEffect(() => {
    api.getPatients()
      .then(data => setPatients(data.patients || []))
      .catch(e => setError(e.message))
      .finally(() => setLoading(false))
  }, [])

  const handleQuickAdd = async () => {
    if (!quickAddName.trim()) return
    setQuickAdding(true)
    try {
      const res = await api.createPatient({
        name: quickAddName.trim(),
        mrn: `QUICK-${Date.now()}`,
        ward: 'General',
        primaryPhysician: 'AI Analysis',
        conditions: [],
      })
      onSelectPatient(res.patientId)
      setShowQuickAdd(false)
      setQuickAddName('')
    } catch (err) {
      alert(`Error: ${err.message}`)
    } finally {
      setQuickAdding(false)
    }
  }

  const filtered = patients.filter(p =>
    p.name?.toLowerCase().includes(search.toLowerCase()) ||
    p.mrn?.toLowerCase().includes(search.toLowerCase()) ||
    p.ward?.toLowerCase().includes(search.toLowerCase())
  )

  const stats = {
    total: patients.length,
    active: patients.filter(p => p.status === 'ACTIVE').length,
    withDocuments: patients.filter(p => (p.documentCount || 0) > 0).length,
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Patient Overview</h1>
          <p className="page-subtitle">Manage and analyze patient records</p>
        </div>
        <div className="page-actions">
          <button className="btn btn--secondary" onClick={onQuickAnalyze}>⚡ Quick Analyze</button>
          <button className="btn btn--secondary" onClick={() => setShowQuickAdd(true)}>⚡ Quick Add</button>
          <button className="btn btn--primary" onClick={onAddPatient}>+ Add Patient</button>
        </div>
      </div>

      <div className="stats-row">
        <StatCard label="Total Patients" value={stats.total} color="blue" icon="👥"/>
        <StatCard label="Active" value={stats.active} color="green" icon="✓"/>
        <StatCard label="With Documents" value={stats.withDocuments} color="amber" icon="📄"/>
      </div>

      <div className="card">
        <div className="card-toolbar">
          <input
            className="search-input"
            placeholder="Search by name, MRN, or ward…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          <span className="result-count">{filtered.length} patients</span>
        </div>

        {loading && <div className="loading-state">Loading patients…</div>}
        {error && <div className="error-state">⚠ {error}</div>}

        {!loading && !error && (
          <table className="data-table">
            <thead>
              <tr>
                <th>Patient</th>
                <th>MRN</th>
                <th>Age / Gender</th>
                <th>Ward</th>
                <th>Conditions</th>
                <th>Docs</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={8} className="empty-row">No patients found</td></tr>
              ) : filtered.map(p => (
                <tr key={p.patientId} className="data-row" onClick={() => onSelectPatient(p.patientId)}>
                  <td className="patient-name-cell">
                    <div className="patient-avatar">{p.name?.[0] || '?'}</div>
                    <span>{p.name}</span>
                  </td>
                  <td className="mono">{p.mrn || '—'}</td>
                  <td>{p.age} / {p.gender?.[0] || '?'}</td>
                  <td>{p.ward || '—'}</td>
                  <td>
                    <div className="tag-list">
                      {(p.conditions || []).slice(0, 2).map(c => (
                        <span key={c} className="tag">{c}</span>
                      ))}
                      {(p.conditions || []).length > 2 && (
                        <span className="tag tag-more">+{p.conditions.length - 2}</span>
                      )}
                    </div>
                  </td>
                  <td className="mono">{p.documentCount || 0}</td>
                  <td><StatusBadge status={p.status} /></td>
                  <td><button className="row-action">View →</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showQuickAdd && (
        <div className="modal-overlay" onClick={() => setShowQuickAdd(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h3 className="card-title">Quick Add Patient</h3>
            <input
              className="form-input"
              placeholder="Patient name"
              value={quickAddName}
              onChange={(e) => setQuickAddName(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && handleQuickAdd()}
              autoFocus
            />
            <div className="form-actions" style={{ marginTop: '1rem' }}>
              <button className="btn btn--secondary" onClick={() => setShowQuickAdd(false)}>Cancel</button>
              <button
                className={`btn btn--primary ${quickAdding ? 'btn--loading' : ''}`}
                onClick={handleQuickAdd}
                disabled={quickAdding || !quickAddName.trim()}
              >
                {quickAdding ? 'Creating…' : 'Create & Open'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function StatCard({ label, value, color, icon }) {
  return (
    <div className={`stat-card stat-card--${color}`}>
      <div className="stat-icon">{icon}</div>
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  )
}

function StatusBadge({ status }) {
  const map = {
    ACTIVE: { label: 'Active', cls: 'badge--green' },
    INACTIVE: { label: 'Inactive', cls: 'badge--gray' },
    CRITICAL: { label: 'Critical', cls: 'badge--red' },
  }
  const { label, cls } = map[status] || { label: status, cls: 'badge--gray' }
  return <span className={`badge ${cls}`}>{label}</span>
}
