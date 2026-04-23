import { useState, useRef } from 'react'
import { api } from '../utils/api'

const DOC_TYPES = ['CLINICAL_NOTE', 'LAB_RESULT', 'IMAGING', 'GENERAL']
const STEPS = ['upload', 'extracting', 'analyzing', 'done']

export default function QuickAnalysis({ onViewPatient }) {
  const [step, setStep] = useState('idle')   // idle | upload | extracting | analyzing | done | error
  const [form, setForm] = useState({ name: '', age: '', gender: 'Unknown', docType: 'GENERAL' })
  const [file, setFile] = useState(null)
  const [result, setResult] = useState(null)  // { patientId, documentId, insight }
  const [error, setError] = useState(null)
  const [pollCount, setPollCount] = useState(0)
  const fileRef = useRef()

  function reset() {
    setStep('idle'); setFile(null); setResult(null); setError(null); setPollCount(0)
    if (fileRef.current) fileRef.current.value = ''
  }

  async function handleRun() {
    if (!file) return
    setError(null)
    setStep('upload')

    try {
      // 1. Get presigned URL + create temp patient
      const { uploadUrl, patientId, documentId } = await api.quickAnalysis(
        file.name,
        file.type || 'text/plain',
        form.docType,
        form.name || 'Quick Analysis',
        form.age ? parseInt(form.age) : null,
        form.gender,
      )

      // 2. Upload file to S3
      await api.uploadFile(uploadUrl, file)
      setStep('extracting')

      // 3. Poll until EXTRACTED (max 30 polls × 3s = 90s)
      let extracted = false
      for (let i = 0; i < 30; i++) {
        await sleep(3000)
        setPollCount(i + 1)
        const data = await api.getPatient(patientId)
        const doc = (data.documents || []).find(d => d.documentId === documentId)
        if (doc?.status === 'EXTRACTED') { extracted = true; break }
        if (doc?.status === 'FAILED') throw new Error('Extraction failed — check that the file contains readable text.')
      }
      if (!extracted) throw new Error('Extraction timed out. Try a smaller or simpler document.')

      // 4. Run Bedrock analysis
      setStep('analyzing')
      await api.triggerAnalysis(patientId)

      // 5. Fetch the insight
      const insightData = await api.getInsights(patientId)
      const insight = insightData.insights?.[0]?.insight || null

      setResult({ patientId, documentId, insight })
      setStep('done')

    } catch (e) {
      setError(e.message)
      setStep('error')
    }
  }

  function sleep(ms) { return new Promise(r => setTimeout(r, ms)) }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">⚡ Quick Analysis</h1>
          <p className="page-subtitle">Upload any document — get AI insights instantly, no patient record needed</p>
        </div>
        {step === 'done' && result && (
          <button className="btn btn--secondary" onClick={() => onViewPatient(result.patientId)}>
            View Full Patient Record →
          </button>
        )}
      </div>

      {/* ── Progress bar ── */}
      {['upload','extracting','analyzing','done'].includes(step) && (
        <div className="qa-progress">
          {[
            { key:'upload',    label:'Uploading' },
            { key:'extracting',label:'Extracting' },
            { key:'analyzing', label:'Analyzing' },
            { key:'done',      label:'Done' },
          ].map((s, i, arr) => {
            const idx = arr.findIndex(x => x.key === step)
            const done = i < idx || step === 'done'
            const active = s.key === step && step !== 'done'
            return (
              <div key={s.key} className="qa-step-wrap">
                <div className={`qa-step ${done ? 'qa-step--done' : active ? 'qa-step--active' : ''}`}>
                  {done ? '✓' : i + 1}
                </div>
                <span className={`qa-step-label ${active ? 'qa-step-label--active' : ''}`}>{s.label}</span>
                {i < arr.length - 1 && <div className={`qa-connector ${done ? 'qa-connector--done' : ''}`}/>}
              </div>
            )
          })}
          {step === 'extracting' && (
            <span className="qa-poll-hint">Extracting medical entities… ({pollCount * 3}s)</span>
          )}
        </div>
      )}

      {/* ── Error ── */}
      {step === 'error' && (
        <div className="alert alert--error">
          ⚠ {error}
          <button className="qa-retry-btn" onClick={reset}>Try again</button>
        </div>
      )}

      {/* ── Form (idle state) ── */}
      {step === 'idle' && (
        <div className="card qa-form-card">
          <h3 className="card-title">Document Details  <span className="qa-optional">(name/age optional)</span></h3>

          <div className="qa-fields">
            <div className="qa-field">
              <label className="qa-label">Patient name</label>
              <input className="qa-input" placeholder="e.g. John Doe  (optional)"
                value={form.name} onChange={e => setForm(f => ({...f, name: e.target.value}))}/>
            </div>
            <div className="qa-field qa-field--sm">
              <label className="qa-label">Age</label>
              <input className="qa-input" type="number" placeholder="—"
                value={form.age} onChange={e => setForm(f => ({...f, age: e.target.value}))}/>
            </div>
            <div className="qa-field qa-field--sm">
              <label className="qa-label">Gender</label>
              <select className="qa-input" value={form.gender} onChange={e => setForm(f => ({...f, gender: e.target.value}))}>
                {['Unknown','Male','Female','Other'].map(g => <option key={g}>{g}</option>)}
              </select>
            </div>
            <div className="qa-field">
              <label className="qa-label">Document type</label>
              <select className="qa-input" value={form.docType} onChange={e => setForm(f => ({...f, docType: e.target.value}))}>
                {DOC_TYPES.map(t => <option key={t}>{t}</option>)}
              </select>
            </div>
          </div>

          {/* Drop zone */}
          <div
            className={`qa-dropzone ${file ? 'qa-dropzone--selected' : ''}`}
            onClick={() => fileRef.current?.click()}
            onDragOver={e => e.preventDefault()}
            onDrop={e => { e.preventDefault(); setFile(e.dataTransfer.files[0]) }}
          >
            <input ref={fileRef} type="file" hidden
              accept=".pdf,.png,.jpg,.jpeg,.tiff,.txt,.text"
              onChange={e => setFile(e.target.files[0])}/>
            {file ? (
              <>
                <div className="qa-file-icon">📄</div>
                <div className="qa-file-name">{file.name}</div>
                <div className="qa-file-size">{(file.size/1024).toFixed(1)} KB</div>
                <button className="qa-remove-btn" onClick={e => { e.stopPropagation(); setFile(null) }}>✕ Remove</button>
              </>
            ) : (
              <>
                <div className="qa-drop-icon">⬆</div>
                <div className="qa-drop-text">Click or drag a file here</div>
                <div className="qa-drop-hint">PDF, PNG, JPG, TIFF, TXT — max 10MB</div>
              </>
            )}
          </div>

          <button
            className={`btn btn--primary qa-run-btn ${!file ? 'btn--loading' : ''}`}
            onClick={handleRun}
            disabled={!file}
          >
            ⚡ Run AI Analysis
          </button>
        </div>
      )}

      {/* ── Processing state ── */}
      {['upload','extracting','analyzing'].includes(step) && (
        <div className="card qa-processing-card">
          <div className="qa-spinner"/>
          <div className="qa-processing-label">
            {step === 'upload'     && 'Uploading document to S3…'}
            {step === 'extracting' && `Textract + Comprehend Medical running… (${pollCount * 3}s elapsed)`}
            {step === 'analyzing'  && 'Amazon Bedrock Nova Lite generating insights…'}
          </div>
          <div className="qa-processing-sub">
            {step === 'extracting' && 'Extracting medications, diagnoses, lab values…'}
            {step === 'analyzing'  && 'Building clinical summary and risk flags…'}
          </div>
        </div>
      )}

      {/* ── Results ── */}
      {step === 'done' && result?.insight && (
        <div className="qa-results">
          {result.insight.summary && (
            <div className="card insight-summary-card">
              <h3 className="card-title">Clinical Summary</h3>
              <p className="insight-summary-text">{result.insight.summary}</p>
              <span className="insight-meta">Generated by Amazon Bedrock Nova Lite</span>
            </div>
          )}

          <div className="two-col">
            {result.insight.riskFlags?.length > 0 && (
              <div className="card">
                <h3 className="card-title">Risk Flags</h3>
                {result.insight.riskFlags.map((r, i) => (
                  <div key={i} className={`risk-item risk-item--${r.severity?.toLowerCase()}`}>
                    <span className={`severity-badge severity--${r.severity?.toLowerCase()}`}>{r.severity}</span>
                    <div>
                      <div className="risk-flag">{r.flag}</div>
                      <div className="risk-rationale">{r.rationale}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {result.insight.recommendedActions?.length > 0 && (
              <div className="card">
                <h3 className="card-title">Recommended Actions</h3>
                {result.insight.recommendedActions.map((a, i) => (
                  <div key={i} className="action-item">
                    <span className={`priority-badge priority--${a.priority?.toLowerCase()}`}>{a.priority}</span>
                    <span>{a.action}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {result.insight.medicationReview?.concerns?.length > 0 && (
            <div className="card">
              <h3 className="card-title">Medication Review
                <span className="card-badge">{result.insight.medicationReview.totalMedications} medications</span>
              </h3>
              {result.insight.medicationReview.concerns.map((c, i) => (
                <div key={i} className="concern-item">⚠ {c}</div>
              ))}
            </div>
          )}

          <div className="qa-done-actions">
            <button className="btn btn--secondary" onClick={reset}>⚡ Analyse Another Document</button>
            <button className="btn btn--primary" onClick={() => onViewPatient(result.patientId)}>
              View Full Record →
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
