import { fetchAuthSession } from 'aws-amplify/auth'

const API_URL = import.meta.env.VITE_API_URL?.replace(/\/$/, '')

async function getAuthHeaders() {
  try {
    const session = await fetchAuthSession()
    const token = session?.tokens?.idToken?.toString()
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: token } : {}),
    }
  } catch (e) {
    console.warn('Auth token error:', e)
    return { 'Content-Type': 'application/json' }
  }
}

async function request(path, options = {}) {
  const headers = await getAuthHeaders()
  const url = `${API_URL}${path}`
  const res = await fetch(url, { ...options, headers })
  if (!res.ok) {
    let errMsg = `HTTP ${res.status}`
    try { const b = await res.json(); errMsg = b.error || b.message || errMsg } catch {}
    throw new Error(errMsg)
  }
  return res.json()
}

export const api = {
  // Patients
  getPatients: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return request(`/patients${qs ? '?' + qs : ''}`)
  },
  getPatient:    (patientId) => request(`/patients/${patientId}`),
  createPatient: (data)      => request('/patients', { method: 'POST', body: JSON.stringify(data) }),

  // Documents
  getDocuments:       (patientId) => request(`/documents/${patientId}`),
  getDocumentViewUrl: (patientId, documentId) => request(`/view/${patientId}/${documentId}`),
  requestUploadUrl:   (patientId, fileName, contentType, documentType) =>
    request('/documents', { method: 'POST', body: JSON.stringify({ patientId, fileName, contentType, documentType }) }),

  // Quick analyze (no existing patient needed)
  quickAnalyzeUpload: (fileName, contentType, label) =>
    request('/quick-analyze', { method: 'POST', body: JSON.stringify({ fileName, contentType, label }) }),

  // AI analysis
  triggerAnalysis: (patientId, reportType = 'comprehensive') =>
    request(`/analyze/${patientId}`, { method: 'POST', body: JSON.stringify({ reportType }) }),

  // Insights
  getInsights: (patientId) => request(`/insights/${patientId}`),

  deleteDocument: (patientId, documentId) =>
    request(`/documents/${patientId}/${documentId}`, { method: 'DELETE' }),

  // Direct S3 upload — no auth headers
  uploadFile: async (uploadUrl, file) => {
    const res = await fetch(uploadUrl, {
      method: 'PUT',
      body: file,
      headers: { 'Content-Type': file.type || 'application/octet-stream' },
    })
    if (!res.ok) throw new Error(`S3 upload failed: ${res.status} ${res.statusText}`)
  },
}
