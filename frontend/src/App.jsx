import { useState, useEffect } from 'react'
import './App.css'

const BACKEND_URL = 'http://localhost:5000'

// Commonly used university degree programs
const ACADEMIC_PROGRAMS = [
  'BS Computer Science',
  'BS Software Engineering',
  'BS Artificial Intelligence',
  'BS Information Technology',
  'BS Data Science',
  'BS Cyber Security',
  'BBA',
  'Accounting and Finance',
  'Psychology',
  'Economics',
  'Mathematics',
  'Electrical Engineering',
  'Other'
]

// Topic Assessment Options
const CONFIDENCE_OPTIONS = [
  { label: 'Not provided yet', value: '' },
  { label: 'Low', value: 'Low' },
  { label: 'Medium', value: 'Medium' },
  { label: 'High', value: 'High' }
]

const READINESS_OPTIONS = [
  { label: 'Not Yet Assessed', value: 'Not Yet Assessed' },
  { label: 'Needs Practice', value: 'Needs Practice' },
  { label: 'Improving', value: 'Improving' },
  { label: 'Currently Performing Well', value: 'Currently Performing Well' },
  { label: 'Needs Revision', value: 'Needs Revision' }
]

// Custom StudyWise Logo: Open Book + Graduation Cap
function StudyWiseLogo({ size = 44, className = "" }) {
  return (
    <svg 
      width={size} 
      height={size} 
      viewBox="0 0 64 64" 
      fill="none" 
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="StudyWise Logo"
    >
      <rect width="64" height="64" rx="16" fill="#172554" />
      <rect x="1" y="1" width="62" height="62" rx="15" stroke="#14B8A6" strokeOpacity="0.3" strokeWidth="1.5" />

      {/* Graduation Cap */}
      <path d="M32 13L51 21.5L32 30L13 21.5L32 13Z" fill="#14B8A6" />
      <path d="M22 25.5V30.5C22 34 26.5 36.5 32 36.5C37.5 36.5 42 34 42 30.5V25.5L32 29.8L22 25.5Z" fill="#0F766E" />
      <path d="M45.5 24V34C45.5 35 46.5 35.8 47.5 35.5" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="47.5" cy="36" r="1.5" fill="#FFFFFF" />

      {/* Open Book */}
      <path d="M32 39V51" stroke="#0F766E" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M32 41C26.5 37.5 19 37.5 14 40V49.5C19 47 26.5 47 32 50.5V41Z" fill="#FFFFFF" fillOpacity="0.96" />
      <path d="M32 41C37.5 37.5 45 37.5 50 40V49.5C45 47 37.5 47 32 50.5V41Z" fill="#FFFFFF" fillOpacity="0.96" />
      <line x1="18" y1="42.5" x2="28" y2="42.5" stroke="#172554" strokeWidth="1.2" strokeLinecap="round" strokeOpacity="0.45" />
      <line x1="18" y1="45.5" x2="27" y2="45.5" stroke="#172554" strokeWidth="1.2" strokeLinecap="round" strokeOpacity="0.45" />
      <line x1="36" y1="42.5" x2="46" y2="42.5" stroke="#172554" strokeWidth="1.2" strokeLinecap="round" strokeOpacity="0.45" />
      <line x1="36" y1="45.5" x2="45" y2="45.5" stroke="#172554" strokeWidth="1.2" strokeLinecap="round" strokeOpacity="0.45" />
    </svg>
  )
}

// Icon Components
function UserIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  )
}

function MailIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect width="20" height="16" x="2" y="4" rx="2" />
      <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
    </svg>
  )
}

function LockIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  )
}

function CapIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
      <path d="M6 12v5c3 3 9 3 12 0v-5" />
    </svg>
  )
}

function EyeIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
}

function EyeOffIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
      <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
      <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
      <line x1="2" x2="22" y1="2" y2="22" />
    </svg>
  )
}

function AlertIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <line x1="12" x2="12" y1="8" y2="12" />
      <line x1="12" x2="12.01" y1="16" y2="16" />
    </svg>
  )
}

function CheckIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
      <polyline points="22 4 12 14.01 9 11.01" />
    </svg>
  )
}

function PlusIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  )
}

function PencilIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
      <path d="m15 5 4 4" />
    </svg>
  )
}

function TrashIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 6h18" />
      <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
      <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
    </svg>
  )
}

function CloseIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  )
}

function BookIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1-2.5-2.5Z" />
      <path d="M6 6h10" />
      <path d="M6 10h10" />
    </svg>
  )
}

function TagIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2H2v10l9.29 9.29c.94.94 2.48.94 3.42 0l6.58-6.58c.94-.94.94-2.48 0-3.42L12 2Z" />
      <path d="M7 7h.01" />
    </svg>
  )
}

function SparklesIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z" />
    </svg>
  )
}

function AlertTriangleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  )
}

function CheckCircleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
      <polyline points="22 4 12 14.01 9 11.01" />
    </svg>
  )
}

function LayersIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="12 2 2 7 12 12 22 7 12 2" />
      <polyline points="2 17 12 22 22 17" />
      <polyline points="2 12 12 17 22 12" />
    </svg>
  )
}

function App() {
  // Navigation View: 'login' | 'register' | 'home'
  const [view, setView] = useState('login')
  const [currentUser, setCurrentUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)

  // Registration Form State
  const [regFullName, setRegFullName] = useState('')
  const [regEmail, setRegEmail] = useState('')
  const [regProgramSelect, setRegProgramSelect] = useState('BS Computer Science')
  const [regCustomProgram, setRegCustomProgram] = useState('')
  const [regPassword, setRegPassword] = useState('')
  const [regConfirmPassword, setRegConfirmPassword] = useState('')
  const [showRegPassword, setShowRegPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [regError, setRegError] = useState('')
  const [regSubmitting, setRegSubmitting] = useState(false)

  // Login Form State
  const [loginEmail, setLoginEmail] = useState('')
  const [loginPassword, setLoginPassword] = useState('')
  const [showLoginPassword, setShowLoginPassword] = useState(false)
  const [loginError, setLoginError] = useState('')
  const [loginSuccessMessage, setLoginSuccessMessage] = useState('')
  const [loginSubmitting, setLoginSubmitting] = useState(false)

  // Forgot Password State
  const [forgotEmail, setForgotEmail] = useState('')
  const [forgotSubmitting, setForgotSubmitting] = useState(false)
  const [forgotError, setForgotError] = useState('')
  const [forgotSuccess, setForgotSuccess] = useState('')

  // Reset Password State
  const [resetToken, setResetToken] = useState('')
  const [resetVerifying, setResetVerifying] = useState(false)
  const [resetTokenValid, setResetTokenValid] = useState(false)
  const [resetTokenError, setResetTokenError] = useState('')
  const [resetMaskedEmail, setResetMaskedEmail] = useState('')
  const [resetPassword, setResetPassword] = useState('')
  const [resetConfirmPassword, setResetConfirmPassword] = useState('')
  const [showResetPassword, setShowResetPassword] = useState(false)
  const [showResetConfirmPassword, setShowResetConfirmPassword] = useState(false)
  const [resetSubmitting, setResetSubmitting] = useState(false)
  const [resetFormError, setResetFormError] = useState('')

  // System Diagnostics
  const [showSystemCheck, setShowSystemCheck] = useState(false)
  const [healthStatus, setHealthStatus] = useState(null)
  const [dbStatus, setDbStatus] = useState(null)

  // Courses Module State
  const [courses, setCourses] = useState([])
  const [coursesLoading, setCoursesLoading] = useState(false)
  const [courseModalOpen, setCourseModalOpen] = useState(false)
  const [editingCourse, setEditingCourse] = useState(null)
  const [courseFormName, setCourseFormName] = useState('')
  const [courseFormCode, setCourseFormCode] = useState('')
  const [courseFormError, setCourseFormError] = useState('')
  const [courseFormSubmitting, setCourseFormSubmitting] = useState(false)
  const [courseSuggestions, setCourseSuggestions] = useState([])

  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [courseToDelete, setCourseToDelete] = useState(null)
  const [deleteSubmitting, setDeleteSubmitting] = useState(false)
  const [alertBanner, setAlertBanner] = useState(null)

  // Topics Module State
  const [topicModalOpen, setTopicModalOpen] = useState(false)
  const [editingTopic, setEditingTopic] = useState(null)
  const [activeCourseForTopic, setActiveCourseForTopic] = useState(null)
  const [topicFormName, setTopicFormName] = useState('')
  const [topicFormConfidence, setTopicFormConfidence] = useState('')
  const [topicFormReadiness, setTopicFormReadiness] = useState('Not Yet Assessed')
  const [topicFormError, setTopicFormError] = useState('')
  const [topicFormSubmitting, setTopicFormSubmitting] = useState(false)
  const [topicSuggestions, setTopicSuggestions] = useState([])

  const [deleteTopicModalOpen, setDeleteTopicModalOpen] = useState(false)
  const [topicToDelete, setTopicToDelete] = useState(null)
  const [deleteTopicSubmitting, setDeleteTopicSubmitting] = useState(false)

  // Calculate Dashboard Metrics from loaded courses
  const totalCoursesCount = courses.length
  const totalTopicsCount = courses.reduce((acc, c) => acc + (c.topics ? c.topics.length : 0), 0)
  
  const topicsNeedingAttention = courses.reduce((acc, c) => {
    if (!c.topics) return acc
    return acc + c.topics.filter(t => 
      t.confidence === 'Low' || 
      t.readinessStatus === 'Needs Practice' || 
      t.readinessStatus === 'Needs Revision'
    ).length
  }, 0)

  const confidentTopicsCount = courses.reduce((acc, c) => {
    if (!c.topics) return acc
    return acc + c.topics.filter(t => 
      t.confidence === 'High' || 
      t.readinessStatus === 'Currently Performing Well'
    ).length
  }, 0)

  // Auto-dismiss logout and login success messages after 5 seconds
  useEffect(() => {
    if (loginSuccessMessage) {
      const timer = setTimeout(() => {
        setLoginSuccessMessage('')
      }, 5000)
      return () => clearTimeout(timer)
    }
  }, [loginSuccessMessage])

  // Fetch Student Courses & Embedded Topics from API
  const fetchCourses = async () => {
    const token = localStorage.getItem('studywise_token')
    if (!token) return

    setCoursesLoading(true)
    try {
      const response = await fetch(`${BACKEND_URL}/api/courses`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      })
      if (response.ok) {
        const data = await response.json()
        setCourses(data.courses || [])
      } else if (response.status === 401) {
        handleLogout()
      }
    } catch (err) {
      console.error('Failed to load courses:', err)
    } finally {
      setCoursesLoading(false)
    }
  }

  // Fetch Program-based Course Suggestions
  const fetchCourseSuggestions = async (program) => {
    try {
      const res = await fetch(`${BACKEND_URL}/api/suggestions/courses?program=${encodeURIComponent(program || '')}`)
      if (res.ok) {
        const data = await res.json()
        setCourseSuggestions(data.suggestions || [])
      }
    } catch (err) {
      setCourseSuggestions([])
    }
  }

  // Fetch Course-based Topic Suggestions
  const fetchTopicSuggestions = async (courseName) => {
    try {
      const res = await fetch(`${BACKEND_URL}/api/suggestions/topics?course=${encodeURIComponent(courseName || '')}`)
      if (res.ok) {
        const data = await res.json()
        setTopicSuggestions(data.suggestions || [])
      }
    } catch (err) {
      setTopicSuggestions([])
    }
  }

  // Verify reset token with backend API
  const verifyToken = async (tokenToVerify) => {
    setResetVerifying(true)
    setResetTokenError('')
    setResetFormError('')
    try {
      const res = await fetch(`${BACKEND_URL}/api/auth/verify-reset-token?token=${encodeURIComponent(tokenToVerify)}`)
      const data = await res.json()
      if (res.ok && data.valid) {
        setResetTokenValid(true)
        setResetMaskedEmail(data.maskedEmail || '')
      } else {
        setResetTokenValid(false)
        setResetTokenError(data.error || 'This password reset link is invalid or has expired.')
      }
    } catch (err) {
      setResetTokenValid(false)
      setResetTokenError('Unable to connect to the server to verify reset token.')
    } finally {
      setResetVerifying(false)
    }
  }

  // Verify existing session or reset token on initial load
  useEffect(() => {
    const initApp = async () => {
      // 1. Check URL query parameters for password reset token
      const params = new URLSearchParams(window.location.search)
      const tokenFromUrl = params.get('reset_token') || params.get('token')

      if (tokenFromUrl) {
        setResetToken(tokenFromUrl)
        setView('reset-password')
        setAuthLoading(false)
        verifyToken(tokenFromUrl)
        return
      }

      // 2. Otherwise verify existing authenticated session
      const token = localStorage.getItem('studywise_token')
      if (!token) {
        setAuthLoading(false)
        return
      }

      try {
        const response = await fetch(`${BACKEND_URL}/api/auth/me`, {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        })

        if (response.ok) {
          const data = await response.json()
          setCurrentUser(data.student)
          setView('home')
        } else {
          localStorage.removeItem('studywise_token')
          setCurrentUser(null)
          setView('login')
        }
      } catch (err) {
        localStorage.removeItem('studywise_token')
        setCurrentUser(null)
        setView('login')
      } finally {
        setAuthLoading(false)
      }
    }

    initApp()
  }, [])

  // Auto-fetch courses and suggestions whenever authenticated user is active
  useEffect(() => {
    if (currentUser && view === 'home') {
      fetchCourses()
      fetchCourseSuggestions(currentUser.academicProgram)
    }
  }, [currentUser, view])

  // Handle Student Registration
  const handleRegister = async (e) => {
    e.preventDefault()
    setRegError('')

    if (!regFullName.trim()) {
      setRegError('Please enter your full name.')
      return
    }
    if (!regEmail.trim()) {
      setRegError('Please enter your university or personal email.')
      return
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(regEmail.trim())) {
      setRegError('Please provide a valid email address (e.g., student@university.edu).')
      return
    }

    const finalProgram = regProgramSelect === 'Other' ? regCustomProgram.trim() : regProgramSelect
    if (!finalProgram) {
      setRegError('Please specify your academic program.')
      return
    }

    if (!regPassword) {
      setRegError('Please enter a password.')
      return
    }
    if (regPassword.length < 8) {
      setRegError('Password must be at least 8 characters long.')
      return
    }
    if (regPassword !== regConfirmPassword) {
      setRegError('Passwords do not match. Please re-enter.')
      return
    }

    setRegSubmitting(true)

    try {
      const response = await fetch(`${BACKEND_URL}/api/auth/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          fullName: regFullName.trim(),
          email: regEmail.trim(),
          password: regPassword,
          confirmPassword: regConfirmPassword,
          academicProgram: finalProgram
        })
      })

      const data = await response.json()

      if (!response.ok) {
        setRegError(data.error || 'Registration failed. Please check your inputs.')
      } else {
        setLoginEmail(regEmail.trim())
        setLoginPassword('')
        setLoginError('')
        setLoginSuccessMessage('Registration successful! Please sign in with your password.')
        setRegFullName('')
        setRegEmail('')
        setRegPassword('')
        setRegConfirmPassword('')
        setRegCustomProgram('')
        setView('login')
      }
    } catch (err) {
      setRegError('Unable to connect to the backend server. Please check if Flask is running.')
    } finally {
      setRegSubmitting(false)
    }
  }

  // Handle Student Login
  const handleLogin = async (e) => {
    e.preventDefault()
    setLoginError('')
    setLoginSuccessMessage('')

    if (!loginEmail.trim() || !loginPassword) {
      setLoginError('Please enter both email and password.')
      return
    }

    setLoginSubmitting(true)

    try {
      const response = await fetch(`${BACKEND_URL}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          email: loginEmail.trim(),
          password: loginPassword
        })
      })

      const data = await response.json()

      if (!response.ok) {
        setLoginError(data.error || 'Invalid credentials.')
      } else {
        localStorage.setItem('studywise_token', data.token)
        setCurrentUser(data.student)
        setLoginPassword('')
        setView('home')
      }
    } catch (err) {
      setLoginError('Unable to reach the authentication service. Is the backend running?')
    } finally {
      setLoginSubmitting(false)
    }
  }

  // Handle Logout
  const handleLogout = async () => {
    const token = localStorage.getItem('studywise_token')
    if (token) {
      try {
        await fetch(`${BACKEND_URL}/api/auth/logout`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`
          }
        })
      } catch (err) {
        // Cleanup continues
      }
    }

    localStorage.removeItem('studywise_token')
    setCurrentUser(null)
    setCourses([])
    setLoginSuccessMessage('You have logged out successfully.')
    setLoginError('')
    setView('login')
  }

  // Handle Forgot Password Request
  const handleForgotPassword = async (e) => {
    e.preventDefault()
    setForgotError('')
    setForgotSuccess('')

    const trimmedEmail = forgotEmail.trim()
    if (!trimmedEmail) {
      setForgotError('Please enter your email address.')
      return
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(trimmedEmail)) {
      setForgotError('Please provide a valid email address (e.g., student@university.edu).')
      return
    }

    setForgotSubmitting(true)
    try {
      const response = await fetch(`${BACKEND_URL}/api/auth/forgot-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ email: trimmedEmail })
      })

      const data = await response.json()

      if (!response.ok) {
        setForgotError(data.error || 'Failed to submit password reset request.')
      } else {
        setForgotSuccess(data.message || 'If an account is registered with this email, a password reset link has been sent. Please check your inbox.')
      }
    } catch (err) {
      setForgotError('Unable to connect to the backend server. Please verify the backend is running.')
    } finally {
      setForgotSubmitting(false)
    }
  }

  // Handle Reset Password Submission
  const handleResetPasswordSubmit = async (e) => {
    e.preventDefault()
    setResetFormError('')

    if (!resetPassword) {
      setResetFormError('Please enter a new password.')
      return
    }
    if (resetPassword.length < 8) {
      setResetFormError('Password must be at least 8 characters long.')
      return
    }
    if (resetPassword !== resetConfirmPassword) {
      setResetFormError('Passwords do not match. Please re-enter.')
      return
    }

    setResetSubmitting(true)
    try {
      const response = await fetch(`${BACKEND_URL}/api/auth/reset-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          token: resetToken,
          password: resetPassword,
          confirmPassword: resetConfirmPassword
        })
      })

      const data = await response.json()

      if (!response.ok) {
        setResetFormError(data.error || 'Failed to reset password.')
      } else {
        // Clean URL query parameters
        window.history.replaceState({}, document.title, window.location.pathname)
        setLoginEmail('')
        setLoginPassword('')
        setLoginError('')
        setLoginSuccessMessage('Your password has been successfully reset! Please sign in with your new password.')
        setView('login')
        setResetPassword('')
        setResetConfirmPassword('')
        setResetToken('')
      }
    } catch (err) {
      setResetFormError('Network error while resetting password. Please try again.')
    } finally {
      setResetSubmitting(false)
    }
  }

  // Course Modal Openers
  const handleOpenAddCourseModal = () => {
    setEditingCourse(null)
    setCourseFormName('')
    setCourseFormCode('')
    setCourseFormError('')
    if (currentUser?.academicProgram) {
      fetchCourseSuggestions(currentUser.academicProgram)
    }
    setCourseModalOpen(true)
  }

  const handleOpenEditCourseModal = (course) => {
    setEditingCourse(course)
    setCourseFormName(course.courseName)
    setCourseFormCode(course.courseCode || '')
    setCourseFormError('')
    setCourseModalOpen(true)
  }

  const handleOpenDeleteCourseModal = (course) => {
    setCourseToDelete(course)
    setDeleteModalOpen(true)
  }

  // Save (Create / Update) Course
  const handleSaveCourse = async (e) => {
    e.preventDefault()
    setCourseFormError('')

    const trimmedName = courseFormName.trim()
    const trimmedCode = courseFormCode.trim()

    if (!trimmedName) {
      setCourseFormError('Course Name is required.')
      return
    }

    const token = localStorage.getItem('studywise_token')
    if (!token) return

    setCourseFormSubmitting(true)

    try {
      const isEdit = Boolean(editingCourse)
      const url = isEdit ? `${BACKEND_URL}/api/courses/${editingCourse.id}` : `${BACKEND_URL}/api/courses`
      const method = isEdit ? 'PUT' : 'POST'

      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          courseName: trimmedName,
          courseCode: trimmedCode || null
        })
      })

      const data = await response.json()

      if (!response.ok) {
        setCourseFormError(data.error || 'Failed to save course.')
      } else {
        if (isEdit) {
          setCourses(courses.map(c => c.id === data.course.id ? { ...data.course, topics: c.topics || [] } : c))
          setAlertBanner({ type: 'success', message: `Course "${data.course.courseName}" updated successfully.` })
        } else {
          setCourses([data.course, ...courses])
          setAlertBanner({ type: 'success', message: `Course "${data.course.courseName}" added to your curriculum.` })
        }
        setCourseModalOpen(false)
        setTimeout(() => setAlertBanner(null), 4000)
      }
    } catch (err) {
      setCourseFormError('Network error while saving course. Please try again.')
    } finally {
      setCourseFormSubmitting(false)
    }
  }

  // Confirm Delete Course
  const handleConfirmDeleteCourse = async () => {
    if (!courseToDelete) return
    const token = localStorage.getItem('studywise_token')
    if (!token) return

    setDeleteSubmitting(true)

    try {
      const response = await fetch(`${BACKEND_URL}/api/courses/${courseToDelete.id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      })

      const data = await response.json()

      if (!response.ok) {
        setAlertBanner({ type: 'error', message: data.error || 'Failed to delete course.' })
      } else {
        setCourses(courses.filter(c => c.id !== courseToDelete.id))
        setAlertBanner({ type: 'success', message: `Course "${courseToDelete.courseName}" deleted successfully.` })
        setTimeout(() => setAlertBanner(null), 4000)
      }
    } catch (err) {
      setAlertBanner({ type: 'error', message: 'Network error deleting course.' })
    } finally {
      setDeleteSubmitting(false)
      setDeleteModalOpen(false)
      setCourseToDelete(null)
    }
  }

  // --- Topic Modal Openers ---
  const handleOpenAddTopicModal = (course) => {
    setActiveCourseForTopic(course)
    setEditingTopic(null)
    setTopicFormName('')
    setTopicFormConfidence('')
    setTopicFormReadiness('Not Yet Assessed')
    setTopicFormError('')
    fetchTopicSuggestions(course.courseName)
    setTopicModalOpen(true)
  }

  const handleOpenEditTopicModal = (course, topic) => {
    setActiveCourseForTopic(course)
    setEditingTopic(topic)
    setTopicFormName(topic.topicName)
    setTopicFormConfidence(topic.confidence || '')
    setTopicFormReadiness(topic.readinessStatus || 'Not Yet Assessed')
    setTopicFormError('')
    setTopicSuggestions([])
    setTopicModalOpen(true)
  }

  const handleOpenDeleteTopicModal = (course, topic) => {
    setActiveCourseForTopic(course)
    setTopicToDelete(topic)
    setDeleteTopicModalOpen(true)
  }

  // Save (Create / Update) Topic
  const handleSaveTopic = async (e) => {
    e.preventDefault()
    setTopicFormError('')

    const trimmedTopic = topicFormName.trim()
    if (!trimmedTopic) {
      setTopicFormError('Topic Name is required.')
      return
    }

    const token = localStorage.getItem('studywise_token')
    if (!token || !activeCourseForTopic) return

    setTopicFormSubmitting(true)

    try {
      const isEdit = Boolean(editingTopic)
      const url = isEdit
        ? `${BACKEND_URL}/api/topics/${editingTopic.id}`
        : `${BACKEND_URL}/api/courses/${activeCourseForTopic.id}/topics`
      const method = isEdit ? 'PUT' : 'POST'

      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          topicName: trimmedTopic,
          confidence: topicFormConfidence || null,
          readinessStatus: topicFormReadiness
        })
      })

      const data = await response.json()

      if (!response.ok) {
        setTopicFormError(data.error || 'Failed to save topic.')
      } else {
        const savedTopic = data.topic
        setCourses(courses.map(course => {
          if (course.id !== activeCourseForTopic.id) return course
          const currentTopics = course.topics || []
          if (isEdit) {
            return {
              ...course,
              topics: currentTopics.map(t => t.id === savedTopic.id ? savedTopic : t)
            }
          } else {
            return {
              ...course,
              topics: [...currentTopics, savedTopic]
            }
          }
        }))

        setAlertBanner({
          type: 'success',
          message: isEdit
            ? `Topic "${savedTopic.topicName}" updated successfully.`
            : `Topic "${savedTopic.topicName}" added to ${activeCourseForTopic.courseName}.`
        })
        setTopicModalOpen(false)
        setTimeout(() => setAlertBanner(null), 4000)
      }
    } catch (err) {
      setTopicFormError('Network error while saving topic. Please try again.')
    } finally {
      setTopicFormSubmitting(false)
    }
  }

  // Confirm Delete Topic
  const handleConfirmDeleteTopic = async () => {
    if (!topicToDelete || !activeCourseForTopic) return
    const token = localStorage.getItem('studywise_token')
    if (!token) return

    setDeleteTopicSubmitting(true)

    try {
      const response = await fetch(`${BACKEND_URL}/api/topics/${topicToDelete.id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      })

      const data = await response.json()

      if (!response.ok) {
        setAlertBanner({ type: 'error', message: data.error || 'Failed to delete topic.' })
      } else {
        setCourses(courses.map(course => {
          if (course.id !== activeCourseForTopic.id) return course
          return {
            ...course,
            topics: (course.topics || []).filter(t => t.id !== topicToDelete.id)
          }
        }))
        setAlertBanner({ type: 'success', message: `Topic "${topicToDelete.topicName}" deleted successfully.` })
        setTimeout(() => setAlertBanner(null), 4000)
      }
    } catch (err) {
      setAlertBanner({ type: 'error', message: 'Network error deleting topic.' })
    } finally {
      setDeleteTopicSubmitting(false)
      setDeleteTopicModalOpen(false)
      setTopicToDelete(null)
    }
  }

  // Diagnostic Test Handlers
  const testHealth = async () => {
    try {
      const res = await fetch(`${BACKEND_URL}/api/health`)
      const data = await res.json()
      setHealthStatus(data)
    } catch (err) {
      setHealthStatus({ error: 'Backend unreachable.' })
    }
  }

  const testDb = async () => {
    try {
      const res = await fetch(`${BACKEND_URL}/api/db-check`)
      const data = await res.json()
      setDbStatus(data)
    } catch (err) {
      setDbStatus({ error: 'Database check failed.' })
    }
  }

  // Helper Badge Renderers
  const renderConfidenceBadge = (confidence) => {
    if (confidence === 'High') {
      return <span className="badge-conf badge-conf-high">● High Confidence</span>
    } else if (confidence === 'Medium') {
      return <span className="badge-conf badge-conf-medium">● Medium Confidence</span>
    } else if (confidence === 'Low') {
      return <span className="badge-conf badge-conf-low">● Low Confidence</span>
    } else {
      return <span className="badge-conf badge-conf-none">○ Unassessed Confidence</span>
    }
  }

  const renderReadinessBadge = (status) => {
    switch (status) {
      case 'Currently Performing Well':
        return <span className="badge-status badge-status-performing">Performing Well</span>
      case 'Improving':
        return <span className="badge-status badge-status-improving">Improving</span>
      case 'Needs Practice':
        return <span className="badge-status badge-status-practice">Needs Practice</span>
      case 'Needs Revision':
        return <span className="badge-status badge-status-revision">Needs Revision</span>
      default:
        return <span className="badge-status badge-status-unassessed">Not Yet Assessed</span>
    }
  }

  if (authLoading) {
    return (
      <div className="auth-page">
        <div style={{ textAlign: 'center' }}>
          <StudyWiseLogo size={56} />
          <p style={{ marginTop: '1rem', color: 'var(--text-muted)', fontSize: '0.95rem' }}>
            Initializing StudyWise...
          </p>
        </div>
      </div>
    )
  }

  // =========================================================================
  // VIEW 1: Authenticated Student Home & Academic Dashboard
  // =========================================================================
  if (view === 'home' && currentUser) {
    return (
      <div className="home-page">
        {/* Navigation Bar */}
        <header className="home-nav">
          <div className="home-nav-brand">
            <StudyWiseLogo size={44} />
            <div className="nav-brand-text">
              <span className="home-nav-title">StudyWise</span>
              <span className="nav-tagline">Learning Platform</span>
            </div>
          </div>

          <div className="home-nav-actions">
            <div className="home-user-meta">
              <span className="home-user-name">{currentUser.fullName}</span>
              <span className="program-badge">{currentUser.academicProgram}</span>
            </div>
            <button onClick={handleLogout} className="btn-signout">
              Sign Out
            </button>
          </div>
        </header>

        {/* Main Content Area */}
        <main className="home-main-canvas">
          {/* Welcome Profile Summary */}
          <div className="welcome-hero-card">
            <div className="welcome-header">
              <div>
                <div className="welcome-badge-row">
                  <span className="program-badge-hero">{currentUser.academicProgram}</span>
                  <div className="active-indicator">
                    <span className="active-dot"></span>
                    <span>Active Session</span>
                  </div>
                </div>
                <h1 className="welcome-title">Welcome back, {currentUser.fullName}</h1>
                <p className="welcome-subtitle">
                  Manage your courses, track topic confidence, and monitor your learning readiness.
                </p>
              </div>
            </div>

            {/* Academic Dashboard Statistics Grid: 4 Metric Cards */}
            <div className="dashboard-stats-grid">
              <div className="stat-card">
                <div className="stat-icon-wrapper navy">
                  <BookIcon />
                </div>
                <div className="stat-content">
                  <span className="stat-label">Total Courses</span>
                  <span className="stat-value">{totalCoursesCount}</span>
                  <span className="stat-subtext">Active curriculum</span>
                </div>
              </div>

              <div className="stat-card">
                <div className="stat-icon-wrapper teal">
                  <LayersIcon />
                </div>
                <div className="stat-content">
                  <span className="stat-label">Total Topics</span>
                  <span className="stat-value">{totalTopicsCount}</span>
                  <span className="stat-subtext">Across all courses</span>
                </div>
              </div>

              <div className="stat-card stat-card-warning">
                <div className="stat-icon-wrapper amber">
                  <AlertTriangleIcon />
                </div>
                <div className="stat-content">
                  <span className="stat-label">Topics Needing Attention</span>
                  <span className="stat-value amber">{topicsNeedingAttention}</span>
                  <span className="stat-subtext">Needs practice or review</span>
                </div>
              </div>

              <div className="stat-card stat-card-success">
                <div className="stat-icon-wrapper green">
                  <CheckCircleIcon />
                </div>
                <div className="stat-content">
                  <span className="stat-label">Confident Topics</span>
                  <span className="stat-value green">{confidentTopicsCount}</span>
                  <span className="stat-subtext">High confidence & mastered</span>
                </div>
              </div>
            </div>
          </div>

          {/* Notification Banner */}
          {alertBanner && (
            <div className={`alert-banner ${alertBanner.type === 'error' ? 'alert-error' : 'alert-success'}`}>
              <span className="alert-icon">
                {alertBanner.type === 'error' ? <AlertIcon /> : <CheckIcon />}
              </span>
              <span>{alertBanner.message}</span>
            </div>
          )}

          {/* Courses & Topics Section */}
          <section className="courses-section">
            <div className="courses-header-row">
              <div className="courses-title-group">
                <h2 className="courses-title">Courses & Topics</h2>
                <span className="courses-count-pill">
                  {courses.length} {courses.length === 1 ? 'Course' : 'Courses'}
                </span>
              </div>
              <button onClick={handleOpenAddCourseModal} className="btn-add-course">
                <PlusIcon />
                <span>Add Course</span>
              </button>
            </div>

            {/* Courses State: Loading / Empty / Grid */}
            {coursesLoading && courses.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '3rem 0', color: 'var(--text-muted)' }}>
                <div className="spinner" style={{ margin: '0 auto 0.75rem auto', borderColor: 'rgba(15, 118, 110, 0.3)', borderTopColor: 'var(--teal-accent)', width: '28px', height: '28px' }}></div>
                <p style={{ fontSize: '0.92rem', margin: 0 }}>Synchronizing courses & topics...</p>
              </div>
            ) : courses.length === 0 ? (
              /* Empty State */
              <div className="courses-empty-state">
                <div className="empty-state-icon-wrap">
                  <BookIcon />
                </div>
                <h3 className="empty-state-title">No courses added yet</h3>
                <p className="empty-state-desc">
                  Select recommended courses curated for <strong>{currentUser.academicProgram}</strong> or enter your custom subjects to start tracking topic confidence and assessment readiness.
                </p>
                <button onClick={handleOpenAddCourseModal} className="btn-add-course">
                  <PlusIcon />
                  <span>Add Your First Course</span>
                </button>
              </div>
            ) : (
              /* Enhanced Courses & Topics Grid */
              <div className="courses-grid" style={{ gridTemplateColumns: '1fr' }}>
                {courses.map((course) => (
                  <div key={course.id} className="course-card-enhanced">
                    {/* Top Row: Course Code, Title & Actions */}
                    <div className="course-header-row">
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                          <span className="course-code-tag">
                            {course.courseCode || 'COURSE'}
                          </span>
                          <span className="course-date">
                            {course.createdAt ? new Date(course.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : ''}
                          </span>
                        </div>
                        <h3 className="course-title-enhanced">{course.courseName}</h3>
                      </div>

                      <div className="course-actions-toolbar">
                        <button
                          onClick={() => handleOpenAddTopicModal(course)}
                          className="btn-action-edit"
                          style={{ backgroundColor: 'var(--teal-subtle)', color: 'var(--teal-accent)', borderColor: 'rgba(20, 184, 166, 0.3)' }}
                          title="Add Topic to this course"
                        >
                          <PlusIcon />
                          <span>Add Topic</span>
                        </button>
                        <button
                          onClick={() => handleOpenEditCourseModal(course)}
                          className="btn-action-edit"
                          title="Edit course"
                        >
                          <PencilIcon />
                          <span>Edit</span>
                        </button>
                        <button
                          onClick={() => handleOpenDeleteCourseModal(course)}
                          className="btn-action-delete"
                          title="Delete course"
                        >
                          <TrashIcon />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>

                    {/* Topics Sub-section */}
                    <div className="topics-section">
                      <div className="topics-section-header">
                        <h4 className="topics-section-title">
                          Topics ({course.topics ? course.topics.length : 0})
                        </h4>
                        <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                          Confidence & Assessment Readiness
                        </span>
                      </div>

                      {!course.topics || course.topics.length === 0 ? (
                        <div className="topics-empty-notice">
                          <span>No topics added to this course yet. </span>
                          <button
                            onClick={() => handleOpenAddTopicModal(course)}
                            className="link-button-highlight"
                            style={{ fontSize: '0.85rem' }}
                          >
                            Add a topic
                          </button>
                        </div>
                      ) : (
                        <div className="topics-list">
                          {course.topics.map((topic) => (
                            <div key={topic.id} className="topic-item">
                              <div className="topic-main-info">
                                <h5 className="topic-title-text">{topic.topicName}</h5>
                                <div className="topic-badges-group">
                                  {renderConfidenceBadge(topic.confidence)}
                                  {renderReadinessBadge(topic.readinessStatus)}
                                </div>
                              </div>

                              <div className="topic-actions">
                                <button
                                  onClick={() => handleOpenEditTopicModal(course, topic)}
                                  className="btn-icon-sm"
                                  title="Edit Topic & Assessment"
                                >
                                  <PencilIcon />
                                </button>
                                <button
                                  onClick={() => handleOpenDeleteTopicModal(course, topic)}
                                  className="btn-icon-sm delete"
                                  title="Delete Topic"
                                >
                                  <TrashIcon />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* System Diagnostics Accordion */}
          <div className="diagnostic-panel">
            <div 
              className="diagnostic-header"
              onClick={() => setShowSystemCheck(!showSystemCheck)}
            >
              <h3 className="diagnostic-title">
                <LayersIcon /> System Status & Connectivity {showSystemCheck ? '▲' : '▼'}
              </h3>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                {showSystemCheck ? 'Click to hide' : 'Click to inspect backend & database'}
              </span>
            </div>

            {showSystemCheck && (
              <div className="diagnostic-body">
                <div className="diagnostic-card">
                  <div className="diagnostic-card-header">
                    <strong>Flask API Service</strong>
                    <button onClick={testHealth} className="btn-test">Test /api/health</button>
                  </div>
                  {healthStatus && <pre className="diagnostic-output">{JSON.stringify(healthStatus, null, 2)}</pre>}
                </div>

                <div className="diagnostic-card">
                  <div className="diagnostic-card-header">
                    <strong>Neon PostgreSQL</strong>
                    <button onClick={testDb} className="btn-test">Test /api/db-check</button>
                  </div>
                  {dbStatus && <pre className="diagnostic-output">{JSON.stringify(dbStatus, null, 2)}</pre>}
                </div>
              </div>
            )}
          </div>
        </main>

        {/* Modal 1: Add / Edit Course with Program Suggestions */}
        {courseModalOpen && (
          <div className="modal-backdrop" onClick={() => !courseFormSubmitting && setCourseModalOpen(false)}>
            <div className="modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <h3 className="modal-title">
                  {editingCourse ? 'Edit Course' : 'Add Course'}
                </h3>
                <button
                  onClick={() => setCourseModalOpen(false)}
                  disabled={courseFormSubmitting}
                  className="btn-close-modal"
                >
                  <CloseIcon />
                </button>
              </div>

              <form onSubmit={handleSaveCourse}>
                <div className="modal-body">
                  {courseFormError && (
                    <div className="alert-banner alert-error" style={{ marginBottom: '1.25rem' }}>
                      <span className="alert-icon"><AlertIcon /></span>
                      <span>{courseFormError}</span>
                    </div>
                  )}

                  {/* Program-based course suggestions (shown when adding) */}
                  {!editingCourse && courseSuggestions.length > 0 && (
                    <div className="suggestions-box">
                      <div className="suggestions-header">
                        <SparklesIcon />
                        <span>Recommended for {currentUser.academicProgram}</span>
                      </div>
                      <div className="suggestions-chips-grid">
                        {courseSuggestions.map((sug, idx) => (
                          <button
                            key={idx}
                            type="button"
                            className={`suggestion-chip ${courseFormName === sug.name ? 'active' : ''}`}
                            onClick={() => {
                              setCourseFormName(sug.name)
                              if (sug.code) setCourseFormCode(sug.code)
                            }}
                          >
                            {sug.name} {sug.code ? `(${sug.code})` : ''}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="form-group" style={{ marginBottom: '1.15rem' }}>
                    <label className="form-label" htmlFor="courseName">
                      Course Name <span style={{ color: '#dc2626' }}>*</span>
                    </label>
                    <div className="input-container">
                      <span className="input-icon"><BookIcon /></span>
                      <input
                        id="courseName"
                        type="text"
                        className="form-input"
                        placeholder="e.g., Data Structures & Algorithms"
                        value={courseFormName}
                        onChange={(e) => setCourseFormName(e.target.value)}
                        autoFocus
                        required
                      />
                    </div>
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="courseCode">
                      Course Code <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(Optional)</span>
                    </label>
                    <div className="input-container">
                      <span className="input-icon"><TagIcon /></span>
                      <input
                        id="courseCode"
                        type="text"
                        className="form-input"
                        placeholder="e.g., CS201"
                        value={courseFormCode}
                        onChange={(e) => setCourseFormCode(e.target.value)}
                      />
                    </div>
                  </div>
                </div>

                <div className="modal-footer">
                  <button
                    type="button"
                    onClick={() => setCourseModalOpen(false)}
                    disabled={courseFormSubmitting}
                    className="btn-modal-cancel"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={courseFormSubmitting}
                    className="btn-modal-submit"
                  >
                    {courseFormSubmitting ? (
                      <>
                        <span className="spinner"></span>
                        <span>Saving...</span>
                      </>
                    ) : (
                      editingCourse ? 'Save Changes' : 'Add Course'
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal 2: Add / Edit Topic with Course Suggestions & Assessment */}
        {topicModalOpen && activeCourseForTopic && (
          <div className="modal-backdrop" onClick={() => !topicFormSubmitting && setTopicModalOpen(false)}>
            <div className="modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <div>
                  <h3 className="modal-title">
                    {editingTopic ? 'Edit Topic Assessment' : 'Add Topic'}
                  </h3>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    Course: {activeCourseForTopic.courseName}
                  </span>
                </div>
                <button
                  onClick={() => setTopicModalOpen(false)}
                  disabled={topicFormSubmitting}
                  className="btn-close-modal"
                >
                  <CloseIcon />
                </button>
              </div>

              <form onSubmit={handleSaveTopic}>
                <div className="modal-body">
                  {topicFormError && (
                    <div className="alert-banner alert-error" style={{ marginBottom: '1.25rem' }}>
                      <span className="alert-icon"><AlertIcon /></span>
                      <span>{topicFormError}</span>
                    </div>
                  )}

                  {/* Course-based topic suggestions (shown when adding) */}
                  {!editingTopic && topicSuggestions.length > 0 && (
                    <div className="suggestions-box">
                      <div className="suggestions-header">
                        <SparklesIcon />
                        <span>Curated Topics for {activeCourseForTopic.courseName}</span>
                      </div>
                      <div className="suggestions-chips-grid">
                        {topicSuggestions.map((sug, idx) => (
                          <button
                            key={idx}
                            type="button"
                            className={`suggestion-chip ${topicFormName === sug ? 'active' : ''}`}
                            onClick={() => setTopicFormName(sug)}
                          >
                            {sug}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Topic Name */}
                  <div className="form-group" style={{ marginBottom: '1.15rem' }}>
                    <label className="form-label" htmlFor="topicName">
                      Topic Name <span style={{ color: '#dc2626' }}>*</span>
                    </label>
                    <div className="input-container">
                      <span className="input-icon"><SparklesIcon /></span>
                      <input
                        id="topicName"
                        type="text"
                        className="form-input"
                        placeholder="e.g., Binary Search Trees & AVL Trees"
                        value={topicFormName}
                        onChange={(e) => setTopicFormName(e.target.value)}
                        autoFocus
                        required
                      />
                    </div>
                  </div>

                  {/* Topic Assessment Row */}
                  <div className="form-row-2col">
                    <div className="form-group">
                      <label className="form-label" htmlFor="topicConfidence">
                        Confidence
                      </label>
                      <select
                        id="topicConfidence"
                        className="form-select"
                        style={{ paddingLeft: '0.85rem' }}
                        value={topicFormConfidence}
                        onChange={(e) => setTopicFormConfidence(e.target.value)}
                      >
                        {CONFIDENCE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="form-group">
                      <label className="form-label" htmlFor="topicReadiness">
                        Readiness Status
                      </label>
                      <select
                        id="topicReadiness"
                        className="form-select"
                        style={{ paddingLeft: '0.85rem' }}
                        value={topicFormReadiness}
                        onChange={(e) => setTopicFormReadiness(e.target.value)}
                      >
                        {READINESS_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                <div className="modal-footer">
                  <button
                    type="button"
                    onClick={() => setTopicModalOpen(false)}
                    disabled={topicFormSubmitting}
                    className="btn-modal-cancel"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={topicFormSubmitting}
                    className="btn-modal-submit"
                  >
                    {topicFormSubmitting ? (
                      <>
                        <span className="spinner"></span>
                        <span>Saving...</span>
                      </>
                    ) : (
                      editingTopic ? 'Save Assessment' : 'Add Topic'
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal 3: Delete Course Confirmation */}
        {deleteModalOpen && courseToDelete && (
          <div className="modal-backdrop" onClick={() => !deleteSubmitting && setDeleteModalOpen(false)}>
            <div className="modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <h3 className="modal-title" style={{ color: '#b91c1c' }}>
                  Delete Course
                </h3>
                <button
                  onClick={() => setDeleteModalOpen(false)}
                  disabled={deleteSubmitting}
                  className="btn-close-modal"
                >
                  <CloseIcon />
                </button>
              </div>

              <div className="modal-body">
                <p className="delete-warning-text">
                  Are you sure you want to delete <span className="delete-target-name">{courseToDelete.courseName}</span>?
                  {courseToDelete.courseCode && ` (${courseToDelete.courseCode})`}
                </p>
                <p style={{ fontSize: '0.82rem', color: '#dc2626', marginTop: '0.65rem' }}>
                  This action is permanent and will cascade-delete all associated topics under this course.
                </p>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  onClick={() => setDeleteModalOpen(false)}
                  disabled={deleteSubmitting}
                  className="btn-modal-cancel"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteCourse}
                  disabled={deleteSubmitting}
                  className="btn-modal-delete"
                >
                  {deleteSubmitting ? (
                    <>
                      <span className="spinner"></span>
                      <span>Deleting...</span>
                    </>
                  ) : (
                    'Delete Course'
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal 4: Delete Topic Confirmation */}
        {deleteTopicModalOpen && topicToDelete && (
          <div className="modal-backdrop" onClick={() => !deleteTopicSubmitting && setDeleteTopicModalOpen(false)}>
            <div className="modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <h3 className="modal-title" style={{ color: '#b91c1c' }}>
                  Delete Topic
                </h3>
                <button
                  onClick={() => setDeleteTopicModalOpen(false)}
                  disabled={deleteTopicSubmitting}
                  className="btn-close-modal"
                >
                  <CloseIcon />
                </button>
              </div>

              <div className="modal-body">
                <p className="delete-warning-text">
                  Are you sure you want to remove the topic <span className="delete-target-name">{topicToDelete.topicName}</span> from {activeCourseForTopic?.courseName}?
                </p>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  onClick={() => setDeleteTopicModalOpen(false)}
                  disabled={deleteTopicSubmitting}
                  className="btn-modal-cancel"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteTopic}
                  disabled={deleteTopicSubmitting}
                  className="btn-modal-delete"
                >
                  {deleteTopicSubmitting ? (
                    <>
                      <span className="spinner"></span>
                      <span>Deleting...</span>
                    </>
                  ) : (
                    'Delete Topic'
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    )
  }

  // =========================================================================
  // VIEW 2: Registration & Login with Shared Brand Showcase
  // =========================================================================
  return (
    <div className="auth-page">
      <div className="auth-split-wrapper">
        {/* Left Side: Brand Showcase */}
        <section className="auth-showcase">
          <div className="showcase-content">
            <div className="showcase-brand">
              <StudyWiseLogo size={52} />
              <div className="brand-text-block">
                <h2 className="brand-name">StudyWise</h2>
                <span className="brand-tag">Your Learning. Better Organized.</span>
              </div>
            </div>

            <h3 className="showcase-heading">
              Your Learning. <span>Better Organized.</span>
            </h3>

            <p className="showcase-desc">
              A personalized learning platform that helps university students organize courses, understand topics, assess their knowledge, and stay on track with their learning goals.
            </p>

            <div className="showcase-features">
              <div className="feature-pill">
                <div className="feature-icon-wrapper">
                  <CapIcon />
                </div>
                <div className="feature-text">
                  <h4>Personalized Learning Paths</h4>
                  <p>Organize your learning around your degree program and selected courses.</p>
                </div>
              </div>

              <div className="feature-pill">
                <div className="feature-icon-wrapper">
                  <SparklesIcon />
                </div>
                <div className="feature-text">
                  <h4>Topic Confidence & Readiness</h4>
                  <p>Understand your strengths and identify topics that need more practice.</p>
                </div>
              </div>

              <div className="feature-pill">
                <div className="feature-icon-wrapper">
                  <LayersIcon />
                </div>
                <div className="feature-text">
                  <h4>Your Learning, All in One Place</h4>
                  <p>Keep your courses, topics, and learning progress organized in one workspace.</p>
                </div>
              </div>
            </div>
          </div>

          <div className="showcase-footer">
            <p className="showcase-footer-text">StudyWise • Personalized Learning Platform</p>
            <span className="platform-status-pill">
              <span className="active-dot"></span> Active Platform
            </span>
          </div>
        </section>

        {/* Right Side: Interactive Authentication Panel */}
        <section className="auth-panel">
          {/* Mobile-only brand header */}
          <div className="mobile-brand-row">
            <StudyWiseLogo size={40} />
            <div>
              <h2 className="mobile-brand-title">StudyWise</h2>
              <span className="mobile-brand-tagline">Your Learning. Better Organized.</span>
            </div>
          </div>

          {view === 'register' ? (
            /* --- CREATE ACCOUNT FORM --- */
            <div>
              <div className="panel-header">
                <h1 className="panel-title">Create Your Account</h1>
                <p className="panel-subtitle">Join StudyWise and organize your university learning in one place.</p>
              </div>

              {regError && (
                <div className="alert-banner alert-error">
                  <span className="alert-icon"><AlertIcon /></span>
                  <span>{regError}</span>
                </div>
              )}

              <form onSubmit={handleRegister} className="auth-form" noValidate>
                {/* Full Name */}
                <div className="form-group">
                  <label className="form-label" htmlFor="fullName">Full Name</label>
                  <div className="input-container">
                    <span className="input-icon"><UserIcon /></span>
                    <input
                      id="fullName"
                      type="text"
                      className="form-input"
                      placeholder="e.g., Ayesha Khan"
                      value={regFullName}
                      onChange={(e) => setRegFullName(e.target.value)}
                      required
                    />
                  </div>
                </div>

                {/* Email Address */}
                <div className="form-group">
                  <label className="form-label" htmlFor="regEmail">Email Address</label>
                  <div className="input-container">
                    <span className="input-icon"><MailIcon /></span>
                    <input
                      id="regEmail"
                      type="email"
                      className="form-input"
                      placeholder="e.g., student@university.edu"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      required
                    />
                  </div>
                </div>

                {/* Academic Program */}
                <div className="form-group">
                  <label className="form-label" htmlFor="academicProgram">Academic Program</label>
                  <div className="input-container">
                    <span className="input-icon"><CapIcon /></span>
                    <select
                      id="academicProgram"
                      className="form-select"
                      value={regProgramSelect}
                      onChange={(e) => setRegProgramSelect(e.target.value)}
                    >
                      {ACADEMIC_PROGRAMS.map((prog) => (
                        <option key={prog} value={prog}>
                          {prog === 'Other' ? 'Other / Enter Manually' : prog}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Custom Program Input if 'Other' */}
                {regProgramSelect === 'Other' && (
                  <div className="form-group">
                    <label className="form-label" htmlFor="customProgram">Specify Degree Program Name</label>
                    <div className="input-container">
                      <span className="input-icon"><CapIcon /></span>
                      <input
                        id="customProgram"
                        type="text"
                        className="form-input"
                        placeholder="e.g., BS Biomedical Sciences"
                        value={regCustomProgram}
                        onChange={(e) => setRegCustomProgram(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                )}

                {/* Password */}
                <div className="form-group">
                  <label className="form-label" htmlFor="regPassword">Password</label>
                  <div className="input-container">
                    <span className="input-icon"><LockIcon /></span>
                    <input
                      id="regPassword"
                      type={showRegPassword ? 'text' : 'password'}
                      className="form-input"
                      placeholder="At least 8 characters"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      required
                    />
                    <button
                      type="button"
                      className="input-toggle-btn"
                      onClick={() => setShowRegPassword(!showRegPassword)}
                      aria-label="Toggle password visibility"
                    >
                      {showRegPassword ? <EyeOffIcon /> : <EyeIcon />}
                    </button>
                  </div>
                  <div className="input-hint-row">
                    <span>Must be 8+ characters</span>
                  </div>
                </div>

                {/* Confirm Password */}
                <div className="form-group">
                  <label className="form-label" htmlFor="confirmPassword">Confirm Password</label>
                  <div className="input-container">
                    <span className="input-icon"><LockIcon /></span>
                    <input
                      id="confirmPassword"
                      type={showConfirmPassword ? 'text' : 'password'}
                      className="form-input"
                      placeholder="Re-enter your password"
                      value={regConfirmPassword}
                      onChange={(e) => setRegConfirmPassword(e.target.value)}
                      required
                    />
                    <button
                      type="button"
                      className="input-toggle-btn"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      aria-label="Toggle confirm password visibility"
                    >
                      {showConfirmPassword ? <EyeOffIcon /> : <EyeIcon />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={regSubmitting}
                  className="btn-submit"
                >
                  {regSubmitting ? (
                    <>
                      <span className="spinner"></span>
                      <span>Creating Account...</span>
                    </>
                  ) : (
                    'Create Account'
                  )}
                </button>
              </form>

              <div className="auth-footer">
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setRegError('')
                    setLoginSuccessMessage('')
                    setView('login')
                  }}
                  className="link-button-highlight"
                >
                  Sign In
                </button>
              </div>
            </div>
          ) : view === 'forgot-password' ? (
            /* --- FORGOT PASSWORD FORM --- */
            <div>
              <div className="panel-header">
                <h1 className="panel-title">Forgot Password</h1>
                <p className="panel-subtitle">Enter your registered email address to receive a secure password reset link.</p>
              </div>

              {forgotSuccess && (
                <div className="alert-banner alert-success">
                  <span className="alert-icon"><CheckIcon /></span>
                  <span>{forgotSuccess}</span>
                </div>
              )}

              {forgotError && (
                <div className="alert-banner alert-error">
                  <span className="alert-icon"><AlertIcon /></span>
                  <span>{forgotError}</span>
                </div>
              )}

              <form onSubmit={handleForgotPassword} className="auth-form" noValidate>
                <div className="form-group">
                  <label className="form-label" htmlFor="forgotEmail">Email Address</label>
                  <div className="input-container">
                    <span className="input-icon"><MailIcon /></span>
                    <input
                      id="forgotEmail"
                      type="email"
                      className="form-input"
                      placeholder="e.g., student@university.edu"
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      required
                      autoFocus
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={forgotSubmitting}
                  className="btn-submit"
                >
                  {forgotSubmitting ? (
                    <>
                      <span className="spinner"></span>
                      <span>Sending Reset Link...</span>
                    </>
                  ) : (
                    'Send Reset Link'
                  )}
                </button>
              </form>

              <div className="auth-footer">
                Remember your password?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setForgotError('')
                    setForgotSuccess('')
                    setView('login')
                  }}
                  className="link-button-highlight"
                >
                  Back to Sign In
                </button>
              </div>
            </div>
          ) : view === 'reset-password' ? (
            /* --- RESET PASSWORD FORM --- */
            <div>
              <div className="panel-header">
                <h1 className="panel-title">Reset Your Password</h1>
                <p className="panel-subtitle">Choose a new secure password for your StudyWise account.</p>
              </div>

              {resetVerifying ? (
                <div style={{ textAlign: 'center', padding: '2.5rem 0', color: 'var(--text-muted)' }}>
                  <div className="spinner" style={{ margin: '0 auto 0.75rem auto', borderColor: 'rgba(15, 118, 110, 0.3)', borderTopColor: 'var(--teal-accent)', width: '28px', height: '28px' }}></div>
                  <p style={{ fontSize: '0.92rem', margin: 0 }}>Verifying your reset link...</p>
                </div>
              ) : !resetTokenValid ? (
                <div>
                  <div className="alert-banner alert-error" style={{ marginBottom: '1.25rem' }}>
                    <span className="alert-icon"><AlertIcon /></span>
                    <span>{resetTokenError || 'This password reset link is invalid or has expired.'}</span>
                  </div>
                  <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginBottom: '1.5rem', lineHeight: 1.5 }}>
                    Password reset links are single-use and expire after 15 minutes. Please request a new link below.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotEmail('')
                      setForgotError('')
                      setForgotSuccess('')
                      setView('forgot-password')
                    }}
                    className="btn-submit"
                  >
                    Request New Reset Link
                  </button>
                  <div className="auth-footer" style={{ marginTop: '1.5rem' }}>
                    <button
                      type="button"
                      onClick={() => setView('login')}
                      className="link-button-highlight"
                    >
                      ← Back to Sign In
                    </button>
                  </div>
                </div>
              ) : (
                <div>
                  {resetMaskedEmail && (
                    <div className="reset-account-pill">
                      <span>Account: <strong>{resetMaskedEmail}</strong></span>
                    </div>
                  )}

                  {resetFormError && (
                    <div className="alert-banner alert-error">
                      <span className="alert-icon"><AlertIcon /></span>
                      <span>{resetFormError}</span>
                    </div>
                  )}

                  <form onSubmit={handleResetPasswordSubmit} className="auth-form" noValidate>
                    {/* New Password */}
                    <div className="form-group">
                      <label className="form-label" htmlFor="resetPassword">New Password</label>
                      <div className="input-container">
                        <span className="input-icon"><LockIcon /></span>
                        <input
                          id="resetPassword"
                          type={showResetPassword ? 'text' : 'password'}
                          className="form-input"
                          placeholder="At least 8 characters"
                          value={resetPassword}
                          onChange={(e) => setResetPassword(e.target.value)}
                          required
                          autoFocus
                        />
                        <button
                          type="button"
                          className="input-toggle-btn"
                          onClick={() => setShowResetPassword(!showResetPassword)}
                          aria-label="Toggle password visibility"
                        >
                          {showResetPassword ? <EyeOffIcon /> : <EyeIcon />}
                        </button>
                      </div>
                      <div className="input-hint-row">
                        <span>Must be 8+ characters</span>
                      </div>
                    </div>

                    {/* Confirm Password */}
                    <div className="form-group">
                      <label className="form-label" htmlFor="resetConfirmPassword">Confirm New Password</label>
                      <div className="input-container">
                        <span className="input-icon"><LockIcon /></span>
                        <input
                          id="resetConfirmPassword"
                          type={showResetConfirmPassword ? 'text' : 'password'}
                          className="form-input"
                          placeholder="Re-enter your new password"
                          value={resetConfirmPassword}
                          onChange={(e) => setResetConfirmPassword(e.target.value)}
                          required
                        />
                        <button
                          type="button"
                          className="input-toggle-btn"
                          onClick={() => setShowResetConfirmPassword(!showResetConfirmPassword)}
                          aria-label="Toggle confirm password visibility"
                        >
                          {showResetConfirmPassword ? <EyeOffIcon /> : <EyeIcon />}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={resetSubmitting}
                      className="btn-submit"
                    >
                      {resetSubmitting ? (
                        <>
                          <span className="spinner"></span>
                          <span>Updating Password...</span>
                        </>
                      ) : (
                        'Reset Password'
                      )}
                    </button>
                  </form>

                  <div className="auth-footer">
                    <button
                      type="button"
                      onClick={() => setView('login')}
                      className="link-button-highlight"
                    >
                      ← Back to Sign In
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* --- SIGN IN FORM --- */
            <div>
              <div className="panel-header">
                <h1 className="panel-title">Welcome Back</h1>
                <p className="panel-subtitle">Sign in to continue your learning journey.</p>
              </div>

              {loginSuccessMessage && (
                <div className="alert-banner alert-success" style={{ justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <span className="alert-icon"><CheckIcon /></span>
                    <span>{loginSuccessMessage}</span>
                  </div>
                  <button 
                    type="button" 
                    onClick={() => setLoginSuccessMessage('')}
                    style={{ background: 'none', border: 'none', color: '#166534', cursor: 'pointer', padding: '0 4px', fontSize: '1.1rem', lineHeight: 1 }}
                    title="Dismiss"
                  >
                    ×
                  </button>
                </div>
              )}

              {loginError && (
                <div className="alert-banner alert-error">
                  <span className="alert-icon"><AlertIcon /></span>
                  <span>{loginError}</span>
                </div>
              )}

              <form onSubmit={handleLogin} className="auth-form" noValidate>
                {/* Email Address */}
                <div className="form-group">
                  <label className="form-label" htmlFor="loginEmail">Email Address</label>
                  <div className="input-container">
                    <span className="input-icon"><MailIcon /></span>
                    <input
                      id="loginEmail"
                      type="email"
                      className="form-input"
                      placeholder="e.g., student@university.edu"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      required
                    />
                  </div>
                </div>

                {/* Password */}
                <div className="form-group">
                  <div className="form-label-row">
                    <label className="form-label" htmlFor="loginPassword">Password</label>
                    <button
                      type="button"
                      onClick={() => {
                        setForgotEmail(loginEmail)
                        setForgotError('')
                        setForgotSuccess('')
                        setView('forgot-password')
                      }}
                      className="link-button-forgot"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="input-container">
                    <span className="input-icon"><LockIcon /></span>
                    <input
                      id="loginPassword"
                      type={showLoginPassword ? 'text' : 'password'}
                      className="form-input"
                      placeholder="Enter your password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      required
                    />
                    <button
                      type="button"
                      className="input-toggle-btn"
                      onClick={() => setShowLoginPassword(!showLoginPassword)}
                      aria-label="Toggle password visibility"
                    >
                      {showLoginPassword ? <EyeOffIcon /> : <EyeIcon />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loginSubmitting}
                  className="btn-submit"
                >
                  {loginSubmitting ? (
                    <>
                      <span className="spinner"></span>
                      <span>Authenticating...</span>
                    </>
                  ) : (
                    'Sign In'
                  )}
                </button>
              </form>

              <div className="auth-footer">
                Don't have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setLoginError('')
                    setLoginSuccessMessage('')
                    setView('register')
                  }}
                  className="link-button-highlight"
                >
                  Register
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

export default App
