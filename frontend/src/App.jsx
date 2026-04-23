import { useEffect, useState } from 'react'
import { Amplify } from 'aws-amplify'
import { Authenticator } from '@aws-amplify/ui-react'
import '@aws-amplify/ui-react/styles.css'
import awsConfig from './aws-config'
import Dashboard from './pages/Dashboard'
import PatientDetail from './pages/PatientDetail'
import AddPatient from './pages/AddPatient'
import QuickAnalyze from './pages/QuickAnalyze'
import StandaloneAnalysis from './pages/StandaloneAnalysis'
import './app.css'

Amplify.configure(awsConfig)

export default function App() {
  const [page, setPage] = useState({ name: 'dashboard', params: {} })
  const [darkMode, setDarkMode] = useState(() => {
    const saved = localStorage.getItem('darkMode')
    return saved ? JSON.parse(saved) : window.matchMedia('(prefers-color-scheme: dark)').matches
  })
  
  useEffect(() => {
    localStorage.setItem('darkMode', JSON.stringify(darkMode))
    document.documentElement.setAttribute('data-theme', darkMode ? 'dark' : 'light')
  }, [darkMode])
  
  const nav = (name, params = {}) => setPage({ name, params })

  return (
    <Authenticator
      components={{
        Header: () => (
          <div className="auth-header">
            <div className="auth-logo">
              <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
                <rect width="28" height="28" rx="8" fill="#0ea5e9"/>
                <path d="M7 14c0-3.866 3.134-7 7-7s7 3.134 7 7-3.134 7-7 7" stroke="#fff" strokeWidth="2" strokeLinecap="round"/>
                <circle cx="14" cy="14" r="2.5" fill="#fff"/>
              </svg>
              <span>MediAnalytics</span>
            </div>
            <p className="auth-subtitle">Healthcare Analytics Platform</p>
          </div>
        ),
      }}
    >
      {({ signOut, user }) => (
        <div className="app">
          <nav className="sidebar">
            <div className="sidebar-logo">
              <svg width="24" height="24" viewBox="0 0 28 28" fill="none">
                <rect width="28" height="28" rx="8" fill="#0ea5e9"/>
                <path d="M7 14c0-3.866 3.134-7 7-7s7 3.134 7 7-3.134 7-7 7" stroke="#fff" strokeWidth="2" strokeLinecap="round"/>
                <circle cx="14" cy="14" r="2.5" fill="#fff"/>
              </svg>
              <span>MediAnalytics</span>
            </div>

            <div className="nav-links">
              <button className={`nav-item ${page.name === 'dashboard' ? 'active' : ''}`} onClick={() => nav('dashboard')}>
                <IconGrid /> Patients
              </button>
              <button className={`nav-item ${page.name === 'quick' ? 'active' : ''}`} onClick={() => nav('quick')}>
                <IconBolt /> Quick Analyze
              </button>
              <button className={`nav-item ${page.name === 'standalone' ? 'active' : ''}`} onClick={() => nav('standalone')}>
                <IconUpload /> Quick Upload
              </button>
              <button className={`nav-item ${page.name === 'add' ? 'active' : ''}`} onClick={() => nav('add')}>
                <IconPlus /> Add Patient
              </button>
            </div>

            <div className="sidebar-footer">
              <div className="user-info">
                <div className="user-avatar">{user?.signInDetails?.loginId?.[0]?.toUpperCase() || 'U'}</div>
                <div className="user-details">
                  <div className="user-email">{user?.signInDetails?.loginId}</div>
                  <div className="user-role">Clinician</div>
                </div>
              </div>
              <button className="theme-toggle" onClick={() => setDarkMode(!darkMode)} title={`Switch to ${darkMode ? 'light' : 'dark'} mode`}>
                {darkMode ? '☀️' : '🌙'}
              </button>
              <button className="sign-out-btn" onClick={signOut}>Sign out</button>
            </div>
          </nav>

          <main className="main-content">
            {page.name === 'dashboard' && (
              <Dashboard onSelectPatient={(id) => nav('patient', { patientId: id })} onAddPatient={() => nav('add')} onQuickAnalyze={() => nav('quick')} />
            )}
            {page.name === 'patient' && (
              <PatientDetail patientId={page.params.patientId} onBack={() => nav('dashboard')} />
            )}
            {page.name === 'add' && (
              <AddPatient onBack={() => nav('dashboard')} onCreated={(id) => nav('patient', { patientId: id })} />
            )}
            {page.name === 'quick' && (
              <QuickAnalyze onViewPatient={(id) => nav('patient', { patientId: id })} />
            )}
            {page.name === 'standalone' && (
              <StandaloneAnalysis onViewPatient={(id) => nav('patient', { patientId: id })} />
            )}
          </main>
        </div>
      )}
    </Authenticator>
  )
}

function IconGrid() {
  return <svg width="15" height="15" viewBox="0 0 16 16" fill="none"><rect x="1" y="1" width="6" height="6" rx="1.5" fill="currentColor" opacity=".8"/><rect x="9" y="1" width="6" height="6" rx="1.5" fill="currentColor" opacity=".8"/><rect x="1" y="9" width="6" height="6" rx="1.5" fill="currentColor" opacity=".8"/><rect x="9" y="9" width="6" height="6" rx="1.5" fill="currentColor" opacity=".8"/></svg>
}
function IconPlus() {
  return <svg width="15" height="15" viewBox="0 0 16 16" fill="none"><path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>
}
function IconBolt() {
  return <svg width="15" height="15" viewBox="0 0 16 16" fill="none"><path d="M9 2L3 9h5l-1 5 6-7H8l1-5z" fill="currentColor"/></svg>
}
function IconUpload() {
  return <svg width="15" height="15" viewBox="0 0 16 16" fill="none"><path d="M8 2v8M4 6l4-4 4 4M2 14h12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
}
