import { useState } from 'react'
import { api } from '../utils/api'

const WARDS = ['Cardiology', 'Nephrology', 'Pulmonology', 'Neurology', 'Oncology', 'General Medicine', 'Orthopedics', 'Pediatrics', 'Emergency']

export default function AddPatient({ onBack, onCreated }) {
  const [form, setForm] = useState({ name: '', age: '', gender: '', dob: '', mrn: '', ward: '', primaryPhysician: '', conditions: '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  async function handleSubmit(e) {
    e.preventDefault()
    if (!form.name.trim()) { setError('Patient name is required'); return }
    setSaving(true); setError(null)
    try {
      const payload = {
        name:             form.name.trim(),
        age:              form.age ? parseInt(form.age) : undefined,
        gender:           form.gender,
        dob:              form.dob,
        mrn:              form.mrn.trim(),
        ward:             form.ward,
        primaryPhysician: form.primaryPhysician.trim(),
        conditions:       form.conditions ? form.conditions.split(',').map(s => s.trim()).filter(Boolean) : [],
      }
      const res = await api.createPatient(payload)
      onCreated(res.patientId)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="page">
      <div className="page-header">
        <button className="back-btn" onClick={onBack}>← Back</button>
        <div>
          <h1 className="page-title">Add New Patient</h1>
          <p className="page-subtitle">Create a patient record to upload documents and run AI analysis</p>
        </div>
      </div>

      {error && <div className="alert alert--error">⚠ {error}</div>}

      <div className="card" style={{ maxWidth: 680 }}>
        <h3 className="card-title">Patient Information</h3>
        <form onSubmit={handleSubmit} className="patient-form">

          <div className="form-row">
            <div className="form-group form-group--required">
              <label>Full Name *</label>
              <input className="form-input" placeholder="e.g. Arjun Sharma" value={form.name} onChange={e => set('name', e.target.value)} />
            </div>
            <div className="form-group">
              <label>MRN</label>
              <input className="form-input" placeholder="Auto-generated if blank" value={form.mrn} onChange={e => set('mrn', e.target.value)} />
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label>Age</label>
              <input className="form-input" type="number" min="0" max="150" placeholder="e.g. 45" value={form.age} onChange={e => set('age', e.target.value)} />
            </div>
            <div className="form-group">
              <label>Gender</label>
              <select className="form-input" value={form.gender} onChange={e => set('gender', e.target.value)}>
                <option value="">Select…</option>
                <option>Male</option>
                <option>Female</option>
                <option>Other</option>
              </select>
            </div>
            <div className="form-group">
              <label>Date of Birth</label>
              <input className="form-input" type="date" value={form.dob} onChange={e => set('dob', e.target.value)} />
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label>Ward</label>
              <select className="form-input" value={form.ward} onChange={e => set('ward', e.target.value)}>
                <option value="">Select ward…</option>
                {WARDS.map(w => <option key={w}>{w}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>Primary Physician</label>
              <input className="form-input" placeholder="e.g. Dr. Priya Nair" value={form.primaryPhysician} onChange={e => set('primaryPhysician', e.target.value)} />
            </div>
          </div>

          <div className="form-group" style={{ marginTop: '0.5rem' }}>
            <label>Known Conditions <span className="form-hint">(comma-separated)</span></label>
            <input className="form-input" placeholder="e.g. Type 2 Diabetes, Hypertension" value={form.conditions} onChange={e => set('conditions', e.target.value)} />
          </div>

          <div className="form-actions">
            <button type="button" className="btn btn--secondary" onClick={onBack}>Cancel</button>
            <button type="submit" className={`btn btn--primary ${saving ? 'btn--loading' : ''}`} disabled={saving}>
              {saving ? 'Creating…' : '+ Create Patient'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
