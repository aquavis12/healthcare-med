import { useEffect, useState, useRef } from 'react'
import { api } from '../utils/api'

export default function PatientDetail({ patientId, onBack }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [tab, setTab] = useState('overview')
  const [analyzing, setAnalyzing] = useState(false)
  const [analyzeMsg, setAnalyzeMsg] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [uploadMsg, setUploadMsg] = useState(null)
  const [reportType, setReportType] = useState('comprehensive')
  const fileRef = useRef()
  const pollRef = useRef()

  const load = async () => {
    try {
      const d = await api.getPatient(patientId)
      setData(d)
      setError(null)
      // Keep polling if any doc is still PENDING or EXTRACTING
      const pending = (d.documents || []).some(
        doc => doc.status === 'PENDING' || doc.status === 'EXTRACTING'
      )
      if (pending) {
        pollRef.current = setTimeout(load, 4000)
      }
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    return () => clearTimeout(pollRef.current)
  }, [patientId])

  async function handleUpload(e) {
    const file = e.target.files?.[0]
    if (!file) return
    
    // Validate file size (max 50MB)
    const maxSize = 50 * 1024 * 1024
    if (file.size > maxSize) {
      setUploadMsg({ type: 'error', text: `File too large. Max 50MB allowed.` })
      if (fileRef.current) fileRef.current.value = ''
      return
    }
    
    // Validate file type
    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/tiff', 'text/plain']
    if (!allowedTypes.includes(file.type) && !file.name.match(/\.(pdf|jpg|jpeg|png|tiff|txt)$/i)) {
      setUploadMsg({ type: 'error', text: `File type not supported. Use PDF, JPG, PNG, TIFF, or TXT.` })
      if (fileRef.current) fileRef.current.value = ''
      return
    }
    
    setUploading(true)
    setUploadMsg(null)
    try {
      const { uploadUrl } = await api.requestUploadUrl(
        patientId, file.name, file.type || 'text/plain', 'CLINICAL_NOTE'
      )
      await api.uploadFile(uploadUrl, file)
      setUploadMsg({ type: 'success', text: `"${file.name}" uploaded. Extracting…` })
      setTimeout(load, 2000)
    } catch (err) {
      const errMsg = err.message || 'Unknown error'
      if (errMsg.includes('403')) {
        setUploadMsg({ type: 'error', text: `Access denied. Check your permissions.` })
      } else if (errMsg.includes('413')) {
        setUploadMsg({ type: 'error', text: `File too large for upload.` })
      } else if (errMsg.includes('timeout') || errMsg.includes('network')) {
        setUploadMsg({ type: 'error', text: `Network error. Check your connection and try again.` })
      } else {
        setUploadMsg({ type: 'error', text: `Upload failed: ${errMsg}` })
      }
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function handleAnalyze() {
    setAnalyzing(true)
    setAnalyzeMsg(null)
    try {
      await api.triggerAnalysis(patientId)
      setAnalyzeMsg({ type: 'success', text: 'Analysis complete.' })
      await load()
      setTab('insights')
    } catch (err) {
      setAnalyzeMsg({ type: 'error', text: `Analysis failed: ${err.message}` })
    } finally {
      setAnalyzing(false)
    }
  }

  async function handleAnalyzeReport(reportType) {
    setAnalyzing(true)
    setAnalyzeMsg(null)
    try {
      // Send analysis request with report type
      await api.triggerAnalysis(patientId, reportType)
      setAnalyzeMsg({ type: 'success', text: `${reportType} analysis complete.` })
      await load()
      setTab('insights')
    } catch (err) {
      setAnalyzeMsg({ type: 'error', text: `Analysis failed: ${err.message}` })
    } finally {
      setAnalyzing(false)
    }
  }

  async function handleView(doc) {
    try {
      const { viewUrl } = await api.getDocumentViewUrl(patientId, doc.documentId)
      window.open(viewUrl, '_blank')
    } catch (err) {
      alert(`Could not open document: ${err.message}`)
    }
  }

  async function handleDelete(doc) {
    if (!window.confirm(`Delete "${doc.fileName}"?\n\nThe file will be hidden from the dashboard. The underlying data is retained for audit purposes.`)) return
    try {
      await api.deleteDocument(patientId, doc.documentId)
      await load()
    } catch (err) {
      alert(`Delete failed: ${err.message}`)
    }
  }

  if (loading) return <div className="page"><div className="loading-state">Loading…</div></div>
  if (error) return <div className="page"><div className="error-state">⚠ {error}</div></div>

  const { patient, documents, latestInsight } = data || {}
  const hasPending = (documents || []).some(d => d.status === 'PENDING' || d.status === 'EXTRACTING')
  const hasExtracted = (documents || []).some(d => d.status === 'EXTRACTED')

  return (
    <div className="page">
      <div className="page-header">
        <button className="back-btn" onClick={onBack}>← Back</button>
        <div>
          <h1 className="page-title">{patient?.name}</h1>
          <p className="page-subtitle">{patient?.mrn} · {patient?.ward} · Age {patient?.age}</p>
        </div>
        <div className="page-actions">
          <label className={`btn btn--secondary ${uploading ? 'btn--loading' : ''}`}>
            {uploading ? 'Uploading…' : '↑ Upload Document'}
            <input ref={fileRef} type="file" accept=".pdf,.jpg,.jpeg,.png,.tiff,.txt,.text" hidden onChange={handleUpload}/>
          </label>
          <select 
            className="report-selector"
            value={reportType}
            onChange={(e) => setReportType(e.target.value)}
            disabled={analyzing}
          >
            <option value="comprehensive">Comprehensive Analysis</option>
            <option value="risk">Risk Assessment</option>
            <option value="medication">Medication Review</option>
            <option value="diet">Diet & Lifestyle</option>
          </select>
          <button
            className={`btn btn--primary ${analyzing ? 'btn--loading' : ''}`}
            onClick={() => handleAnalyzeReport(reportType)}
            disabled={analyzing || !hasExtracted}
            title={!hasExtracted ? 'Upload and wait for extraction to complete first' : ''}
          >
            {analyzing ? '⟳ Analyzing…' : '⚡ Run AI Analysis'}
          </button>
        </div>
      </div>

      {(uploadMsg || analyzeMsg) && (
        <div className={`alert alert--${(uploadMsg || analyzeMsg).type}`}>
          {(uploadMsg || analyzeMsg).text}
        </div>
      )}

      {hasPending && (
        <div className="alert alert--info">
          ⟳ Extracting document… refreshing automatically
        </div>
      )}

      <div className="tabs">
        {['overview', 'documents', 'insights'].map(t => (
          <button key={t} className={`tab ${tab === t ? 'tab--active' : ''}`} onClick={() => setTab(t)}>
            {t.charAt(0).toUpperCase() + t.slice(1)}
            {t === 'documents' && <span className="tab-count">{documents?.length || 0}</span>}
          </button>
        ))}
      </div>

      {tab === 'overview' && <OverviewTab patient={patient} insight={latestInsight} />}
      {tab === 'documents' && <DocumentsTab documents={documents || []} onView={handleView} onDelete={handleDelete} />}
      {tab === 'insights' && <InsightsTab insight={latestInsight} />}
    </div>
  )
}

function OverviewTab({ patient, insight }) {
  const summary = insight?.insight?.summary
  const riskFlags = insight?.insight?.riskFlags || []
  const highRisks = riskFlags.filter(r => r.severity === 'HIGH')
  return (
    <div className="tab-content">
      <div className="two-col">
        <div className="card">
          <h3 className="card-title">Demographics</h3>
          <dl className="detail-list">
            {[['Full name', patient?.name], ['Date of birth', patient?.dob],
              ['Gender', patient?.gender], ['MRN', patient?.mrn],
              ['Ward', patient?.ward], ['Physician', patient?.primaryPhysician],
            ].map(([k, v]) => (
              <div key={k} className="detail-row"><dt>{k}</dt><dd>{v || '—'}</dd></div>
            ))}
          </dl>
        </div>
        <div className="card">
          <h3 className="card-title">Known Conditions</h3>
          <div className="condition-list">
            {(patient?.conditions || []).map(c => (
              <div key={c} className="condition-item">{c}</div>
            ))}
            {!patient?.conditions?.length && <p className="empty-text">None recorded</p>}
          </div>
          {highRisks.length > 0 && (
            <>
              <h3 className="card-title" style={{marginTop:'1.5rem'}}>Risk Flags</h3>
              {highRisks.map((r, i) => (
                <div key={i} className="risk-item risk-item--high">
                  <span className="risk-dot"/>
                  <div>
                    <div className="risk-flag">{r.flag}</div>
                    <div className="risk-rationale">{r.rationale}</div>
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      </div>
      {summary && (
        <div className="card insight-summary-card">
          <h3 className="card-title">AI Clinical Summary</h3>
          <p className="insight-summary-text">{summary}</p>
          <span className="insight-meta">Generated by Amazon Bedrock (Nova Lite)</span>
        </div>
      )}
    </div>
  )
}

function DocumentsTab({ documents, onView, onDelete }) {
  const statusColor = { PENDING: 'gray', EXTRACTING: 'amber', EXTRACTED: 'green', FAILED: 'red' }
  return (
    <div className="tab-content">
      <div className="card">
        {documents.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">📄</div>
            <p>No documents uploaded yet</p>
            <p className="empty-sub">Upload PDFs, images, or text files using the button above.</p>
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>File</th>
                <th>Type</th>
                <th>Uploaded</th>
                <th>Status</th>
                <th>Entities</th>
                <th>View</th>
              </tr>
            </thead>
            <tbody>
              {documents.map(doc => (
                <tr key={doc.documentId} className="data-row">
                  <td>{doc.fileName}</td>
                  <td><span className="tag">{doc.documentType}</span></td>
                  <td className="date-cell">{new Date(doc.uploadedAt).toLocaleString()}</td>
                  <td>
                    <span className={`badge badge--${statusColor[doc.status] || 'gray'}`}>
                      {doc.status === 'EXTRACTING' ? '⟳ ' : ''}{doc.status}
                    </span>
                  </td>
                  <td>
                    {doc.entitySummary ? (
                      <span className="entity-mini">
                        {doc.entitySummary.medications}💊 {doc.entitySummary.diagnoses}🔍 {doc.entitySummary.labValues}🧪
                      </span>
                    ) : '—'}
                  </td>
                  <td>
                    <div style={{display:'flex',gap:'6px',alignItems:'center'}}>
                      <button className="view-doc-btn" onClick={() => onView(doc)} title="View original document">
                        👁 View
                      </button>
                      <button className="delete-doc-btn" onClick={() => onDelete(doc)} title="Delete document">
                        🗑
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

function InsightsTab({ insight }) {
  if (!insight) {
    return (
      <div className="tab-content">
        <div className="card">
          <div className="empty-state">
            <div className="empty-icon">⚡</div>
            <p>No analysis yet</p>
            <p className="empty-sub">Upload documents, wait for extraction, then click "Run AI Analysis".</p>
          </div>
        </div>
      </div>
    )
  }
  const data = insight.insight || {}
  const { summary, riskFlags=[], medicationReview, recommendedActions=[], differentialConsiderations=[], dietRecommendations=[] } = data
  
  // Convert medical diet terms to layman's terms
  const simplifyDiet = (rec) => {
    const simplifications = {
      'DASH': 'Low salt, heart-healthy diet',
      'ADA': 'Balanced diet for blood sugar control',
      'Renal': 'Low salt and protein diet',
      'Cardiac': 'Low fat, low salt diet',
      'Diabetic': 'Low sugar, balanced meals',
      'Gluten-free': 'No wheat or gluten products',
      'Low-sodium': 'Low salt diet',
      'Low-fat': 'Reduced fat intake',
      'High-fiber': 'More vegetables, fruits, and whole grains',
      'Soft': 'Easy to chew and swallow foods',
    }
    for (const [medical, simple] of Object.entries(simplifications)) {
      if (rec.toLowerCase().includes(medical.toLowerCase())) {
        return simple
      }
    }
    return rec
  }
  
  return (
    <div className="tab-content">
      {summary && (
        <div className="card insight-summary-card">
          <h3 className="card-title">Clinical Summary</h3>
          <p className="insight-summary-text">{summary}</p>
        </div>
      )}
      <div className="two-col">
        {riskFlags.length > 0 && (
          <div className="card">
            <h3 className="card-title">Risk Flags</h3>
            {riskFlags.map((r, i) => (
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
        {recommendedActions.length > 0 && (
          <div className="card">
            <h3 className="card-title">Recommended Actions</h3>
            {recommendedActions.map((a, i) => (
              <div key={i} className="action-item">
                <span className={`priority-badge priority--${a.priority?.toLowerCase()}`}>{a.priority}</span>
                <span>{a.action}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="two-col">
        {medicationReview?.concerns?.length > 0 && (
          <div className="card">
            <h3 className="card-title">Medication Review
              <span className="card-badge">{medicationReview.totalMedications} medications</span>
            </h3>
            {medicationReview.concerns.map((c, i) => (
              <div key={i} className="concern-item">⚠ {c}</div>
            ))}
          </div>
        )}
        {differentialConsiderations.length > 0 && (
          <div className="card">
            <h3 className="card-title">Differential Considerations</h3>
            {differentialConsiderations.map((d, i) => (
              <div key={i} className="differential-item">• {d}</div>
            ))}
          </div>
        )}
      </div>
      {dietRecommendations.length > 0 && (
        <div className="card">
          <h3 className="card-title">🍽️ Diet Recommendations</h3>
          <div className="diet-list">
            {dietRecommendations.map((rec, i) => (
              <div key={i} className="diet-item">
                <div className="diet-label">{simplifyDiet(rec)}</div>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="insight-meta-bar">
        Analyzed {insight.documentsAnalyzed} document(s) · {new Date(insight.createdAt).toLocaleString()}
      </div>
    </div>
  )
}
