import { useState, useRef } from 'react'
import { api } from '../utils/api'

export default function StandaloneAnalysis({ onViewPatient }) {
  const [step, setStep] = useState('upload') // upload, processing, results
  const [file, setFile] = useState(null)
  const [patientName, setPatientName] = useState('')
  const [patientAge, setPatientAge] = useState('')
  const [patientGender, setPatientGender] = useState('')
  const [reportType, setReportType] = useState('comprehensive')
  const [uploading, setUploading] = useState(false)
  const [analyzing, setAnalyzing] = useState(false)
  const [error, setError] = useState(null)
  const [results, setResults] = useState(null)
  const [createdPatientId, setCreatedPatientId] = useState(null)
  const fileRef = useRef()

  const handleFileSelect = (e) => {
    const f = e.target.files?.[0]
    if (!f) return
    
    // Validate file size (max 50MB)
    const maxSize = 50 * 1024 * 1024
    if (f.size > maxSize) {
      setError('File too large. Max 50MB allowed.')
      return
    }
    
    // Validate file type
    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/tiff', 'text/plain']
    if (!allowedTypes.includes(f.type) && !f.name.match(/\.(pdf|jpg|jpeg|png|tiff|txt)$/i)) {
      setError('File type not supported. Use PDF, JPG, PNG, TIFF, or TXT.')
      return
    }
    
    setFile(f)
    setError(null)
  }

  const handleRemoveFile = () => {
    setFile(null)
    if (fileRef.current) fileRef.current.value = ''
  }

  const handleAnalyze = async () => {
    if (!file) {
      setError('Please select a file')
      return
    }
    if (!patientName.trim()) {
      setError('Patient name is required')
      return
    }

    setUploading(true)
    setError(null)

    try {
      // Step 1: Create patient
      const patientRes = await api.createPatient({
        name: patientName.trim(),
        age: patientAge ? parseInt(patientAge) : undefined,
        gender: patientGender,
        mrn: `TEMP-${Date.now()}`,
        ward: 'General',
        primaryPhysician: 'AI Analysis',
        conditions: [],
      })
      const patientId = patientRes.patientId
      setCreatedPatientId(patientId)

      // Step 2: Upload document
      const { uploadUrl } = await api.requestUploadUrl(
        patientId,
        file.name,
        file.type || 'text/plain',
        'CLINICAL_NOTE'
      )
      await api.uploadFile(uploadUrl, file)

      // Wait for extraction
      await new Promise(resolve => setTimeout(resolve, 3000))

      // Step 3: Run analysis
      setUploading(false)
      setAnalyzing(true)
      await api.triggerAnalysis(patientId, reportType)

      // Step 4: Get results
      const patientData = await api.getPatient(patientId)
      setResults(patientData)
      setStep('results')
    } catch (err) {
      setError(err.message || 'Analysis failed')
    } finally {
      setUploading(false)
      setAnalyzing(false)
    }
  }

  const handleViewFullRecord = () => {
    if (createdPatientId) {
      onViewPatient(createdPatientId)
    }
  }

  const handleReset = () => {
    setStep('upload')
    setFile(null)
    setPatientName('')
    setPatientAge('')
    setPatientGender('')
    setReportType('comprehensive')
    setError(null)
    setResults(null)
    setCreatedPatientId(null)
    if (fileRef.current) fileRef.current.value = ''
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Quick Analysis</h1>
          <p className="page-subtitle">Upload a document and get instant AI analysis without creating a patient record</p>
        </div>
      </div>

      {error && <div className="alert alert--error">⚠ {error}</div>}

      {step === 'upload' && (
        <div className="card" style={{ maxWidth: 680 }}>
          <h3 className="card-title">Patient Information</h3>
          
          <div className="form-row">
            <div className="form-group form-group--required">
              <label>Patient Name *</label>
              <input
                className="form-input"
                placeholder="e.g. John Doe"
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label>Age</label>
              <input
                className="form-input"
                type="number"
                min="0"
                max="150"
                placeholder="e.g. 45"
                value={patientAge}
                onChange={(e) => setPatientAge(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label>Gender</label>
              <select
                className="form-input"
                value={patientGender}
                onChange={(e) => setPatientGender(e.target.value)}
              >
                <option value="">Select…</option>
                <option>Male</option>
                <option>Female</option>
                <option>Other</option>
              </select>
            </div>
          </div>

          <h3 className="card-title" style={{ marginTop: '1.5rem' }}>Upload Document</h3>
          
          <div className="file-drop">
            {file ? (
              <div className="file-selected">
                <div className="file-icon">📄</div>
                <div>
                  <div className="file-name">{file.name}</div>
                  <div className="file-size">{(file.size / 1024).toFixed(1)} KB</div>
                </div>
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={handleRemoveFile}
                  style={{ marginLeft: 'auto' }}
                >
                  Remove
                </button>
              </div>
            ) : (
              <label className="file-placeholder" style={{ cursor: 'pointer' }}>
                <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>📤</div>
                <p>Click to upload or drag and drop</p>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-3)' }}>PDF, JPG, PNG, TIFF, or TXT (max 50MB)</p>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,.tiff,.txt,.text"
                  hidden
                  onChange={handleFileSelect}
                />
              </label>
            )}
          </div>

          <h3 className="card-title" style={{ marginTop: '1.5rem' }}>Analysis Type</h3>
          
          <div className="form-group">
            <select
              className="form-input"
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
            >
              <option value="comprehensive">Comprehensive Analysis</option>
              <option value="risk">Risk Assessment</option>
              <option value="medication">Medication Review</option>
              <option value="diet">Diet & Lifestyle</option>
            </select>
          </div>

          <div className="form-actions">
            <button
              type="button"
              className={`btn btn--primary ${uploading || analyzing ? 'btn--loading' : ''}`}
              onClick={handleAnalyze}
              disabled={uploading || analyzing || !file || !patientName.trim()}
            >
              {uploading ? 'Uploading…' : analyzing ? 'Analyzing…' : '⚡ Analyze Document'}
            </button>
          </div>
        </div>
      )}

      {step === 'results' && results && (
        <div className="card" style={{ maxWidth: 680 }}>
          <div style={{ textAlign: 'center', paddingBottom: '1rem' }}>
            <div style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>✅</div>
            <h2 style={{ fontSize: '1.25rem', marginBottom: '0.5rem' }}>Analysis Complete</h2>
            <p style={{ color: 'var(--text-3)' }}>A patient record has been created with your analysis</p>
          </div>

          <div style={{ background: 'var(--gray-light)', padding: '1rem', borderRadius: '8px', marginBottom: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
              <span style={{ color: 'var(--text-3)' }}>Patient ID:</span>
              <span style={{ fontWeight: 500, fontFamily: 'var(--font-mono)' }}>{createdPatientId}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-3)' }}>Documents:</span>
              <span style={{ fontWeight: 500 }}>{results.documents?.length || 0}</span>
            </div>
          </div>

          {results.latestInsight?.insight?.summary && (
            <div style={{ background: 'var(--blue-light)', padding: '1rem', borderRadius: '8px', marginBottom: '1rem', borderLeft: '4px solid var(--blue)' }}>
              <div style={{ fontSize: '0.875rem', fontWeight: 500, marginBottom: '0.5rem', color: 'var(--blue-dark)' }}>Summary</div>
              <p style={{ fontSize: '0.9rem', lineHeight: 1.6 }}>{results.latestInsight.insight.summary}</p>
            </div>
          )}

          <div className="form-actions">
            <button type="button" className="btn btn--secondary" onClick={handleReset}>
              Analyze Another
            </button>
            <button type="button" className="btn btn--primary" onClick={handleViewFullRecord}>
              View Full Record
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
