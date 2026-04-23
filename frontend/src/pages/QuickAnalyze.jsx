import { useState, useRef } from 'react'
import { api } from '../utils/api'

export default function QuickAnalyze({ onViewPatient }) {
  const [step, setStep] = useState('form')   // form | uploading | extracting | done | error
  const [label, setLabel] = useState('')
  const [file, setFile] = useState(null)
  const [result, setResult] = useState(null)
  const [errMsg, setErrMsg] = useState('')
  const [analyzing, setAnalyzing] = useState(false)
  const [insightDone, setInsightDone] = useState(false)
  const fileRef = useRef()
  const pollRef = useRef()

  function handleFileChange(e) {
    const f = e.target.files?.[0]
    if (f) {
      setFile(f)
      if (!label) setLabel(f.name.replace(/\.[^.]+$/, ''))
    }
  }

  async function handleSubmit() {
    if (!file) return
    setStep('uploading'); setErrMsg('')
    try {
      // 1. Get presigned URL + create temp patient
      const res = await api.quickAnalyzeUpload(file.name, file.type || 'text/plain', label || file.name)
      // 2. Upload file to S3
      await api.uploadFile(res.uploadUrl, file)
      setResult(res)
      setStep('extracting')
      // 3. Poll until EXTRACTED
      pollExtraction(res.patientId, res.documentId)
    } catch (err) {
      setErrMsg(err.message); setStep('error')
    }
  }

  function pollExtraction(patientId, documentId) {
    pollRef.current = setInterval(async () => {
      try {
        const data = await api.getPatient(patientId)
        const doc = (data.documents || []).find(d => d.documentId === documentId)
        if (doc?.status === 'EXTRACTED') {
          clearInterval(pollRef.current)
          setStep('done')
        } else if (doc?.status === 'FAILED') {
          clearInterval(pollRef.current)
          setErrMsg('Extraction failed — check the file format'); setStep('error')
        }
      } catch (e) { /* keep polling */ }
    }, 3000)
  }

  async function handleAnalyze() {
    if (!result?.patientId) return
    setAnalyzing(true)
    try {
      await api.triggerAnalysis(result.patientId)
      setInsightDone(true)
    } catch (err) {
      setErrMsg(err.message)
    } finally {
      setAnalyzing(false)
    }
  }

  function reset() {
    clearInterval(pollRef.current)
    setStep('form'); setFile(null); setLabel(''); setResult(null)
    setErrMsg(''); setAnalyzing(false); setInsightDone(false)
    if (fileRef.current) fileRef.current.value = ''
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">⚡ Quick Analyze</h1>
          <p className="page-subtitle">Upload any medical document and get AI insights instantly — no patient record needed</p>
        </div>
      </div>

      {step === 'form' && (
        <div className="card" style={{ maxWidth: 580 }}>
          <h3 className="card-title">Upload Document</h3>

          <div className="form-group" style={{ marginBottom: '1rem' }}>
            <label>Label <span className="form-hint">(optional — helps identify this analysis)</span></label>
            <input className="form-input" placeholder="e.g. Patient X Lab Results, Unnamed Report…" value={label} onChange={e => setLabel(e.target.value)} />
          </div>

          <div className="form-group">
            <label>Document *</label>
            <div className="file-drop" onClick={() => fileRef.current?.click()}>
              {file ? (
                <div className="file-selected">
                  <span className="file-icon">📄</span>
                  <div>
                    <div className="file-name">{file.name}</div>
                    <div className="file-size">{(file.size / 1024).toFixed(1)} KB</div>
                  </div>
                </div>
              ) : (
                <div className="file-placeholder">
                  <span style={{ fontSize: '2rem' }}>📂</span>
                  <p>Click to select a file</p>
                  <p className="form-hint">PDF, PNG, JPEG, TXT supported</p>
                </div>
              )}
              <input ref={fileRef} type="file" accept=".pdf,.jpg,.jpeg,.png,.tiff,.txt,.text" hidden onChange={handleFileChange} />
            </div>
          </div>

          <div className="form-actions" style={{ marginTop: '1.25rem' }}>
            <button className="btn btn--primary" onClick={handleSubmit} disabled={!file} style={{ width: '100%' }}>
              ⚡ Upload &amp; Analyze
            </button>
          </div>
        </div>
      )}

      {(step === 'uploading' || step === 'extracting') && (
        <div className="card" style={{ maxWidth: 580, textAlign: 'center', padding: '3rem 2rem' }}>
          <div className="spinner" />
          <h3 style={{ marginTop: '1.5rem', marginBottom: '0.5rem', color: 'var(--text)' }}>
            {step === 'uploading' ? 'Uploading document…' : 'Extracting medical entities…'}
          </h3>
          <p style={{ color: 'var(--text-3)', fontSize: '0.875rem' }}>
            {step === 'uploading' ? 'Sending to S3…' : 'Textract + Comprehend Medical running — this takes ~15 seconds'}
          </p>
          <div className="progress-bar"><div className={`progress-fill ${step === 'extracting' ? 'progress-fill--slow' : ''}`} /></div>
        </div>
      )}

      {step === 'error' && (
        <div className="card" style={{ maxWidth: 580 }}>
          <div className="alert alert--error">⚠ {errMsg}</div>
          <button className="btn btn--secondary" onClick={reset}>Try again</button>
        </div>
      )}

      {step === 'done' && (
        <div className="card" style={{ maxWidth: 580 }}>
          <div className="alert alert--success">✓ Document extracted successfully!</div>

          <div className="quick-result-info">
            <div className="quick-result-row"><span>Label</span><strong>{label || file?.name}</strong></div>
            <div className="quick-result-row"><span>File</span><strong>{file?.name}</strong></div>
            <div className="quick-result-row"><span>Status</span><span className="badge badge--green">EXTRACTED</span></div>
          </div>

          <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1.5rem', flexWrap: 'wrap' }}>
            {!insightDone ? (
              <button
                className={`btn btn--primary ${analyzing ? 'btn--loading' : ''}`}
                onClick={handleAnalyze}
                disabled={analyzing}
                style={{ flex: 1 }}
              >
                {analyzing ? '⟳ Generating insights…' : '⚡ Generate AI Insights'}
              </button>
            ) : (
              <button className="btn btn--primary" style={{ flex: 1 }} onClick={() => onViewPatient(result.patientId)}>
                View Full Insights →
              </button>
            )}
            <button className="btn btn--secondary" onClick={reset}>Analyze another</button>
          </div>

          {insightDone && (
            <div className="alert alert--success" style={{ marginTop: '1rem' }}>
              ✓ AI insights generated! Click "View Full Insights" to see the results.
            </div>
          )}
        </div>
      )}
    </div>
  )
}
