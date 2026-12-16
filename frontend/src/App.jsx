import { useState, useEffect, useRef } from 'react'
import './App.css'
import {
  LIMITS,
  validateNewPassword,
  validateFullName,
  validateEmail,
  validateAcademicProgram,
  validateCourseName,
  validateCourseCode,
  validateTopicName,
  validateExamDate,
  validateEmailCode,
  validateStudyHours,
  WEEKDAYS,
  validateLoginInput
} from './validation'
import {
  Icon,
  Wordmark,
  ThemeToggle,
  Readiness,
  ConfidenceTicks,
  ReadinessBar,
  PriorityBadge,
  Notice,
  Spinner,
  PasswordChecklist,
  Avatar
} from './ui'
import Modal from './components/Modal'
import FocusSession from './components/FocusSession'
import QuickCheck from './components/QuickCheck'
import Aurora from './components/reactbits/Aurora'
import Magnet from './components/reactbits/Magnet'
import BlurText from './components/reactbits/BlurText'
import CountUp from './components/reactbits/CountUp'
import SpotlightCard from './components/reactbits/SpotlightCard'
import { readinessCounts } from './readiness'
import { addDaysIso, daysUntil, describeCountdown, formatIsoDate, formatTimestamp, parseIsoDate, todayIso } from './dates'

const BACKEND_URL = 'http://localhost:5000'

// Link to a YouTube video by its (already validated) ID
const youtubeUrl = (videoId) => `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`

// Authorization header for the signed-in student's session
const authHeaders = () => ({ Authorization: `Bearer ${localStorage.getItem('studywise_token')}` })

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

// Confidence and importance share one Low / Medium / High scale
const LEVEL_OPTIONS = [
  { label: 'Not set', value: '' },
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

function App() {
  // Navigation View: 'landing' | 'login' | 'register' | 'forgot-password' | 'verify-email' | 'reset-code' | 'reset-password' | 'home'
  const [view, setView] = useState('landing')

  // Theme: 'light' | 'dark', remembered per browser (index.html applies it before paint)
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')

  // Dashboard navigation: 'overview' | 'priorities' | 'plan' | 'courses' | 'course' | 'resources' | 'attention' | 'profile' | 'system' (admins only)
  const [page, setPage] = useState('overview')
  const [activeCourseId, setActiveCourseId] = useState(null)
  const [accountMenuOpen, setAccountMenuOpen] = useState(false)
  const [quickActionsOpen, setQuickActionsOpen] = useState(false)
  const accountMenuRef = useRef(null)
  const quickActionsRef = useRef(null)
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

  // Emailed 6-digit code step, shared by sign-up and password reset
  const [codeEmail, setCodeEmail] = useState('')
  const [codeInput, setCodeInput] = useState('')
  const [codeError, setCodeError] = useState('')
  const [codeNotice, setCodeNotice] = useState('')
  const [codeSubmitting, setCodeSubmitting] = useState(false)
  const [resending, setResending] = useState(false)
  const [resendAt, setResendAt] = useState(0)
  const [now, setNow] = useState(() => Date.now())

  // Reset Password State
  const [resetToken, setResetToken] = useState('')
  const [resetPassword, setResetPassword] = useState('')
  const [resetConfirmPassword, setResetConfirmPassword] = useState('')
  const [showResetPassword, setShowResetPassword] = useState(false)
  const [showResetConfirmPassword, setShowResetConfirmPassword] = useState(false)
  const [resetSubmitting, setResetSubmitting] = useState(false)
  const [resetFormError, setResetFormError] = useState('')

  // System Diagnostics
  const [healthStatus, setHealthStatus] = useState(null)
  const [dbStatus, setDbStatus] = useState(null)
  const [adminTotals, setAdminTotals] = useState(null)
  const [adminTotalsError, setAdminTotalsError] = useState('')

  // Profile page: details form and weekly study hours (kept as text while typing)
  const [profileName, setProfileName] = useState('')
  const [profileProgramSelect, setProfileProgramSelect] = useState('')
  const [profileCustomProgram, setProfileCustomProgram] = useState('')
  const [profileError, setProfileError] = useState('')
  const [profileNotice, setProfileNotice] = useState('')
  const [profileSaving, setProfileSaving] = useState(false)
  const [studyHours, setStudyHours] = useState(null)
  const [hoursError, setHoursError] = useState('')
  const [hoursNotice, setHoursNotice] = useState('')
  const [hoursSaving, setHoursSaving] = useState(false)

  // Courses Module State
  const [courses, setCourses] = useState([])
  // True until the signed-in student's courses arrive
  const [coursesLoading, setCoursesLoading] = useState(true)
  const [courseModalOpen, setCourseModalOpen] = useState(false)
  const [editingCourse, setEditingCourse] = useState(null)
  const [courseFormName, setCourseFormName] = useState('')
  const [courseFormCode, setCourseFormCode] = useState('')
  const [courseFormExamDate, setCourseFormExamDate] = useState('')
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
  const [topicFormImportance, setTopicFormImportance] = useState('')
  const [topicFormReadiness, setTopicFormReadiness] = useState('Not Yet Assessed')
  const [topicFormError, setTopicFormError] = useState('')
  const [topicFormSubmitting, setTopicFormSubmitting] = useState(false)
  const [topicSuggestions, setTopicSuggestions] = useState([])

  // Server-ranked topics: null until the first response arrives
  const [priorities, setPriorities] = useState(null)
  const [prioritiesFailed, setPrioritiesFailed] = useState(false)
  const [priorityCourseFilter, setPriorityCourseFilter] = useState('all')

  // Study plan from the server: null until loaded; rebuilt when courses or study hours change
  const [plan, setPlan] = useState(null)
  const [planFailed, setPlanFailed] = useState(false)
  const [planRevision, setPlanRevision] = useState(0)

  // Videos modal: the topic shown, its suggestions and saved videos (null while loading)
  const [videoTopic, setVideoTopic] = useState(null)
  const [videoData, setVideoData] = useState(null)
  const [videoError, setVideoError] = useState('')
  const [videoBusyId, setVideoBusyId] = useState(null)

  // Readiness history modal: the topic shown, and its records (null while loading)
  const [historyTopic, setHistoryTopic] = useState(null)
  const [history, setHistory] = useState(null)
  const [historyError, setHistoryError] = useState('')

  // Study plan: the day picked in the week strip (null = first planned day)
  const [planDay, setPlanDay] = useState(null)

  // Resources page filters
  const [resourceQuery, setResourceQuery] = useState('')
  const [resourceCourse, setResourceCourse] = useState('all')

  // Quick check (self-assessment) and focus timer
  const [checkTopic, setCheckTopic] = useState(null)
  const [focusSession, setFocusSession] = useState(null)

  // Sessions ticked off, per date, kept in this browser: { 'YYYY-MM-DD': [topicId, ...] }
  const [doneSessions, setDoneSessions] = useState({})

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

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem('studywise_theme', theme)
    } catch {
      // Storage unavailable (private mode); the theme still applies for this visit
    }
  }, [theme])

  // Auto-dismiss logout and login success messages after 5 seconds
  useEffect(() => {
    if (loginSuccessMessage) {
      const timer = setTimeout(() => {
        setLoginSuccessMessage('')
      }, 5000)
      return () => clearTimeout(timer)
    }
  }, [loginSuccessMessage])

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
      } catch {
        // Cleanup continues
      }
    }

    localStorage.removeItem('studywise_token')
    setCurrentUser(null)
    setCourses([])
    setCoursesLoading(true)
    setPriorities(null)
    setPlan(null)
    setPage('overview')
    setActiveCourseId(null)
    setAccountMenuOpen(false)
    setQuickActionsOpen(false)
    setCheckTopic(null)
    setFocusSession(null)
    setDoneSessions({})
    setLoginSuccessMessage('You have signed out.')
    setLoginError('')
    setView('login')
  }

  // Load courses with their topics once a student is signed in
  const userId = currentUser?.id

  // Ticked-off sessions are per student and per browser; entries older than two weeks are dropped
  const doneKey = userId ? `studywise_done_${userId}` : null
  useEffect(() => {
    if (!doneKey) return
    try {
      const stored = JSON.parse(localStorage.getItem(doneKey) || '{}')
      const cutoff = addDaysIso(todayIso(), -14)
      setDoneSessions(Object.fromEntries(Object.entries(stored).filter(([date]) => date >= cutoff)))
    } catch {
      setDoneSessions({})
    }
  }, [doneKey])

  const toggleSessionDone = (date, topicId) => {
    setDoneSessions((current) => {
      const list = current[date] || []
      const nextList = list.includes(topicId) ? list.filter((id) => id !== topicId) : [...list, topicId]
      const next = { ...current, [date]: nextList }
      try {
        if (doneKey) localStorage.setItem(doneKey, JSON.stringify(next))
      } catch {
        // Storage unavailable; the tick still shows for this visit
      }
      return next
    })
  }
  const isSessionDone = (date, topicId) => (doneSessions[date] || []).includes(topicId)

  // Close the account menu and quick actions on an outside click or Escape
  useEffect(() => {
    if (!accountMenuOpen && !quickActionsOpen) return undefined
    const onDown = (e) => {
      if (accountMenuOpen && accountMenuRef.current && !accountMenuRef.current.contains(e.target)) setAccountMenuOpen(false)
      if (quickActionsOpen && quickActionsRef.current && !quickActionsRef.current.contains(e.target)) setQuickActionsOpen(false)
    }
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      if (accountMenuOpen) {
        setAccountMenuOpen(false)
        accountMenuRef.current?.querySelector('button')?.focus()
      }
      if (quickActionsOpen) {
        setQuickActionsOpen(false)
        quickActionsRef.current?.querySelector('button')?.focus()
      }
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [accountMenuOpen, quickActionsOpen])
  useEffect(() => {
    const token = localStorage.getItem('studywise_token')
    if (!userId || view !== 'home' || !token) return
    const controller = new AbortController()
    fetch(`${BACKEND_URL}/api/courses`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal
    })
      .then(async (response) => {
        if (response.status === 401) return handleLogout()
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        const data = await response.json()
        setCourses(data.courses || [])
        setCoursesLoading(false)
      })
      .catch((err) => {
        if (err.name === 'AbortError') return
        console.error('Failed to load courses:', err)
        setCoursesLoading(false)
      })
    return () => controller.abort()
  }, [userId, view])

  // Priorities are recalculated by the server on every change to courses or topics (FR-41)
  useEffect(() => {
    const token = localStorage.getItem('studywise_token')
    if (!userId || !token) return
    const controller = new AbortController()
    fetch(`${BACKEND_URL}/api/priorities`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal
    })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data) => {
        setPriorities(data.topics || [])
        setPrioritiesFailed(false)
      })
      .catch((err) => {
        if (err.name !== 'AbortError') setPrioritiesFailed(true)
      })
    // A newer change supersedes an in-flight request
    return () => controller.abort()
  }, [courses, userId])

  // The plan depends on courses, topics and study hours, so it reloads after any of them change
  useEffect(() => {
    const token = localStorage.getItem('studywise_token')
    if (!userId || !token) return
    const controller = new AbortController()
    fetch(`${BACKEND_URL}/api/plan`, { headers: authHeaders(), signal: controller.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data) => {
        setPlan(data)
        setPlanFailed(false)
      })
      .catch((err) => {
        if (err.name !== 'AbortError') setPlanFailed(true)
      })
    return () => controller.abort()
  }, [courses, userId, planRevision])

  // Fetch Program-based Course Suggestions
  const fetchCourseSuggestions = async (program) => {
    try {
      const res = await fetch(`${BACKEND_URL}/api/suggestions/courses?program=${encodeURIComponent(program || '')}`)
      if (res.ok) {
        const data = await res.json()
        setCourseSuggestions(data.suggestions || [])
      }
    } catch {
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
    } catch {
      setTopicSuggestions([])
    }
  }

  // Restore an existing session on first load
  useEffect(() => {
    const initApp = async () => {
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
      } catch {
        localStorage.removeItem('studywise_token')
        setCurrentUser(null)
        setView('login')
      } finally {
        setAuthLoading(false)
      }
    }

    initApp()
  }, [])

  // Course suggestions follow the student's degree program
  const userProgram = currentUser?.academicProgram
  useEffect(() => {
    if (!userProgram) return
    const controller = new AbortController()
    fetch(`${BACKEND_URL}/api/suggestions/courses?program=${encodeURIComponent(userProgram)}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => { if (data) setCourseSuggestions(data.suggestions || []) })
      .catch((err) => { if (err.name !== 'AbortError') setCourseSuggestions([]) })
    return () => controller.abort()
  }, [userProgram])

  // Tick once a second while the resend button is on cooldown
  useEffect(() => {
    if (resendAt <= now) return
    const timer = setTimeout(() => setNow(Date.now()), 1000)
    return () => clearTimeout(timer)
  }, [resendAt, now])

  const scheduleResend = (seconds) => {
    const start = Date.now()
    setNow(start)
    setResendAt(start + (seconds || 60) * 1000)
  }

  // Move to the code step after a code was emailed
  const startCodeStep = (email, nextView, data) => {
    setCodeEmail(email)
    setCodeInput('')
    setCodeError('')
    setCodeNotice('')
    scheduleResend(data.resendAfterSeconds)
    setView(nextView)
  }

  // Handle Student Registration
  const handleRegister = async (e) => {
    e.preventDefault()
    setRegError('')

    const nameResult = validateFullName(regFullName)
    if (nameResult.error) {
      setRegError(nameResult.error)
      return
    }
    const emailResult = validateEmail(regEmail)
    if (emailResult.error) {
      setRegError(emailResult.error)
      return
    }

    const rawProgram = regProgramSelect === 'Other' ? regCustomProgram : regProgramSelect
    if (!rawProgram.trim()) {
      setRegError('Please specify your academic program.')
      return
    }
    const programResult = validateAcademicProgram(rawProgram)
    if (programResult.error) {
      setRegError(programResult.error)
      return
    }
    const finalProgram = programResult.value

    const passwordResult = validateNewPassword(regPassword, regConfirmPassword, {
      email: emailResult.value,
      fullName: nameResult.value
    })
    if (passwordResult.error) {
      setRegError(passwordResult.error)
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
          fullName: nameResult.value,
          email: emailResult.value,
          password: regPassword,
          confirmPassword: regConfirmPassword,
          academicProgram: finalProgram
        })
      })

      const data = await response.json()

      if (!response.ok) {
        setRegError(data.error || 'Registration failed. Please check your inputs.')
      } else {
        // The account is created once the emailed code is confirmed
        startCodeStep(emailResult.value, 'verify-email', data)
      }
    } catch {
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

    const loginResult = validateLoginInput(loginEmail, loginPassword)
    if (loginResult.error) {
      setLoginError(loginResult.error)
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
          email: loginResult.value,
          password: loginPassword
        })
      })

      const data = await response.json()

      if (!response.ok) {
        setLoginError(data.error || 'Invalid credentials.')
      } else {
        localStorage.setItem('studywise_token', data.token)
        setCurrentUser(data.student)
        setPage('overview')
        setLoginPassword('')
        setView('home')
      }
    } catch {
      setLoginError('Unable to reach the authentication service. Is the backend running?')
    } finally {
      setLoginSubmitting(false)
    }
  }

  // Confirm the emailed code: creates the account, or unlocks choosing a new password
  const handleVerifyCode = async (e) => {
    e.preventDefault()
    const isSignup = view === 'verify-email'
    const codeResult = validateEmailCode(codeInput)
    if (codeResult.error) {
      setCodeError(codeResult.error)
      return
    }
    setCodeError('')
    setCodeNotice('')
    setCodeSubmitting(true)
    try {
      const response = await fetch(`${BACKEND_URL}/api/auth/${isSignup ? 'register/verify' : 'verify-reset-code'}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: codeEmail, code: codeResult.value })
      })
      const data = await response.json()
      if (!response.ok) {
        setCodeError(data.error || 'That code could not be checked. Please try again.')
        setCodeInput('')
      } else if (isSignup) {
        setRegFullName('')
        setRegEmail('')
        setRegPassword('')
        setRegConfirmPassword('')
        setRegCustomProgram('')
        setLoginEmail(codeEmail)
        setLoginPassword('')
        setLoginError('')
        setLoginSuccessMessage(data.message)
        setView('login')
      } else {
        setResetToken(data.resetToken)
        setResetPassword('')
        setResetConfirmPassword('')
        setResetFormError('')
        setView('reset-password')
      }
    } catch {
      setCodeError('Unable to connect to the server. Please try again.')
    } finally {
      setCodeSubmitting(false)
    }
  }

  const handleResendCode = async () => {
    const isSignup = view === 'verify-email'
    setCodeError('')
    setCodeNotice('')
    setResending(true)
    try {
      const response = await fetch(`${BACKEND_URL}/api/auth/${isSignup ? 'register/resend' : 'forgot-password'}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: codeEmail })
      })
      const data = await response.json()
      if (response.status === 429) {
        setCodeError(data.error)
        scheduleResend(data.retryAfterSeconds)
      } else if (!response.ok) {
        setCodeError(data.error || 'A new code could not be sent. Please try again.')
      } else {
        setCodeInput('')
        setCodeNotice('A new code is on its way. Earlier codes no longer work.')
        scheduleResend(data.resendAfterSeconds)
      }
    } catch {
      setCodeError('Unable to connect to the server. Please try again.')
    } finally {
      setResending(false)
    }
  }

  // Handle Forgot Password Request
  const handleForgotPassword = async (e) => {
    e.preventDefault()
    setForgotError('')

    const forgotResult = validateEmail(forgotEmail)
    if (forgotResult.error) {
      setForgotError(forgotResult.error)
      return
    }
    const trimmedEmail = forgotResult.value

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
        startCodeStep(trimmedEmail, 'reset-code', data)
      }
    } catch {
      setForgotError('Unable to connect to the backend server. Please verify the backend is running.')
    } finally {
      setForgotSubmitting(false)
    }
  }

  // Handle Reset Password Submission
  const handleResetPasswordSubmit = async (e) => {
    e.preventDefault()
    setResetFormError('')

    const resetResult = validateNewPassword(resetPassword, resetConfirmPassword, { email: codeEmail })
    if (resetResult.error) {
      setResetFormError(resetResult.error)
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
        setLoginEmail(codeEmail)
        setLoginPassword('')
        setLoginError('')
        setLoginSuccessMessage('Password updated. Sign in with your new password.')
        setView('login')
        setResetPassword('')
        setResetConfirmPassword('')
        setResetToken('')
      }
    } catch {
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
    setCourseFormExamDate('')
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
    setCourseFormExamDate(course.examDate || '')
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

    const courseNameResult = validateCourseName(courseFormName)
    if (courseNameResult.error) {
      setCourseFormError(courseNameResult.error)
      return
    }
    const courseCodeResult = validateCourseCode(courseFormCode)
    if (courseCodeResult.error) {
      setCourseFormError(courseCodeResult.error)
      return
    }
    const examDateResult = validateExamDate(courseFormExamDate, editingCourse?.examDate)
    if (examDateResult.error) {
      setCourseFormError(examDateResult.error)
      return
    }
    const trimmedName = courseNameResult.value
    const trimmedCode = courseCodeResult.value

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
          courseCode: trimmedCode || null,
          examDate: examDateResult.value
        })
      })

      const data = await response.json()

      if (!response.ok) {
        setCourseFormError(data.error || 'Failed to save course.')
      } else {
        if (isEdit) {
          setCourses(courses.map(c => c.id === data.course.id ? { ...data.course, topics: c.topics || [] } : c))
          setAlertBanner({ type: 'success', message: `Saved ${data.course.courseName}` })
        } else {
          setCourses([data.course, ...courses])
          setAlertBanner({ type: 'success', message: `Added ${data.course.courseName}` })
        }
        setCourseModalOpen(false)
        setTimeout(() => setAlertBanner(null), 4000)
      }
    } catch {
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
        if (activeCourseId === courseToDelete.id) setPage('courses')
        setAlertBanner({ type: 'success', message: `Deleted ${courseToDelete.courseName}` })
        setTimeout(() => setAlertBanner(null), 4000)
      }
    } catch {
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
    setTopicFormImportance('')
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
    setTopicFormImportance(topic.importance || '')
    setTopicFormReadiness(topic.readinessStatus || 'Not Yet Assessed')
    setTopicFormError('')
    setTopicSuggestions([])
    setTopicModalOpen(true)
  }

  const handleOpenHistory = async (course, topic) => {
    setHistoryTopic({ ...topic, courseName: course.courseName })
    setHistory(null)
    setHistoryError('')
    try {
      const response = await fetch(`${BACKEND_URL}/api/topics/${topic.id}/history`, {
        headers: authHeaders()
      })
      const data = await response.json()
      if (response.ok) setHistory(data.history)
      else setHistoryError(data.error || 'History could not be loaded.')
    } catch {
      setHistoryError('Unable to connect to the server. Please try again.')
    }
  }

  const handleOpenVideos = async (course, topic) => {
    setVideoTopic({ ...topic, courseName: course.courseName })
    setVideoData(null)
    setVideoError('')
    try {
      const response = await fetch(`${BACKEND_URL}/api/topics/${topic.id}/videos`, { headers: authHeaders() })
      const data = await response.json()
      if (response.ok) setVideoData(data)
      else setVideoError(data.error || 'Videos could not be loaded.')
    } catch {
      setVideoError('Unable to connect to the server. Please try again.')
    }
  }

  // Save a suggested video to the topic, or remove a saved one
  const handleVideo = async (videoId, action) => {
    setVideoBusyId(videoId)
    setVideoError('')
    try {
      const base = `${BACKEND_URL}/api/topics/${videoTopic.id}/resources`
      const response = action === 'save'
        ? await fetch(base, {
          method: 'POST',
          headers: { ...authHeaders(), 'Content-Type': 'application/json' },
          body: JSON.stringify({ videoId })
        })
        : await fetch(`${base}/${encodeURIComponent(videoId)}`, { method: 'DELETE', headers: authHeaders() })
      const data = await response.json()
      if (!response.ok) setVideoError(data.error || 'That change could not be saved.')
      else setVideoData((current) => ({ ...current, saved: data.saved }))
    } catch {
      setVideoError('Unable to connect to the server. Please try again.')
    } finally {
      setVideoBusyId(null)
    }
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

    const topicResult = validateTopicName(topicFormName)
    if (topicResult.error) {
      setTopicFormError(topicResult.error)
      return
    }
    const trimmedTopic = topicResult.value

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
          importance: topicFormImportance || null,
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
            ? `Saved ${savedTopic.topicName}`
            : `Added ${savedTopic.topicName} to ${activeCourseForTopic.courseName}`
        })
        setTopicModalOpen(false)
        setTimeout(() => setAlertBanner(null), 4000)
      }
    } catch {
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
        setAlertBanner({ type: 'success', message: `Deleted ${topicToDelete.topicName}` })
        setTimeout(() => setAlertBanner(null), 4000)
      }
    } catch {
      setAlertBanner({ type: 'error', message: 'Network error deleting topic.' })
    } finally {
      setDeleteTopicSubmitting(false)
      setDeleteTopicModalOpen(false)
      setTopicToDelete(null)
    }
  }

  // Save a quick check result to its topic; returns an error message, or null on success
  const handleSaveCheck = async ({ confidence, readinessStatus }) => {
    const topic = checkTopic
    try {
      const response = await fetch(`${BACKEND_URL}/api/topics/${topic.id}`, {
        method: 'PUT',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topicName: topic.topicName,
          confidence,
          importance: topic.importance || null,
          readinessStatus
        })
      })
      const data = await response.json()
      if (response.status === 401) {
        handleLogout()
        return 'Your session has ended. Please sign in again.'
      }
      if (!response.ok) return data.error || 'The result could not be saved.'
      setCourses((current) => current.map((course) => (
        course.id !== data.topic.courseId ? course : {
          ...course,
          topics: (course.topics || []).map((t) => (t.id === data.topic.id ? data.topic : t))
        }
      )))
      return null
    } catch {
      return 'Unable to connect to the server. Please try again.'
    }
  }

  // Diagnostic Test Handlers
  const testHealth = async () => {
    try {
      const res = await fetch(`${BACKEND_URL}/api/health`)
      const data = await res.json()
      setHealthStatus(data)
    } catch {
      setHealthStatus({ error: 'Backend unreachable.' })
    }
  }

  const testDb = async () => {
    try {
      const res = await fetch(`${BACKEND_URL}/api/db-check`, { headers: authHeaders() })
      const data = await res.json()
      setDbStatus(data)
    } catch {
      setDbStatus({ error: 'Database check failed.' })
    }
  }

  // ---------------------------------------------------------------------------
  // Presentation helpers
  // ---------------------------------------------------------------------------
  // A passed exam date stays selectable while editing that course, as the backend allows
  const storedExamDate = editingCourse?.examDate
  const examDateMin = storedExamDate && storedExamDate < todayIso() ? storedExamDate : todayIso()

  const describeExam = (iso) =>
    iso ? `Exam ${formatIsoDate(iso)} · ${describeCountdown(daysUntil(iso)).toLowerCase()}` : 'No exam date'

  const needsAttention = (t) =>
    t.confidence === 'Low' || t.readinessStatus === 'Needs Practice' || t.readinessStatus === 'Needs Revision'

  const allTopics = courses.flatMap((c) => (c.topics || []).map((t) => ({ ...t, course: c })))
  const attentionTopics = allTopics.filter(needsAttention)
  const activeCourse = courses.find((c) => c.id === activeCourseId) || null
  const highPriorityCount = (priorities || []).filter((t) => t.priority === 'High').length
  const upcomingExams = courses
    .filter((c) => c.examDate && daysUntil(c.examDate) >= 0)
    .sort((x, y) => x.examDate.localeCompare(y.examDate))
  const isAdmin = currentUser?.role === 'admin'
  const todaySessions = plan?.days.find((d) => d.date === todayIso())?.sessions || []
  const firstName = (currentUser?.fullName || '').split(' ')[0]

  // Each course keeps one colour from a palette of six, chosen by its id
  const courseTone = (courseId) => `c${Math.abs(Number(courseId) || 0) % 6}`

  const countWord = (n) => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] || String(n)

  const findTopic = (courseId, topicId) => {
    const course = courses.find((c) => c.id === courseId)
    const topic = course?.topics?.find((t) => t.id === topicId)
    return course && topic ? { course, topic } : null
  }

  const go = (nextPage) => {
    setPage(nextPage)
    setAccountMenuOpen(false)
    setQuickActionsOpen(false)
    window.scrollTo(0, 0)
  }

  const openProfile = async () => {
    const program = currentUser.academicProgram
    const listed = ACADEMIC_PROGRAMS.includes(program) && program !== 'Other'
    setProfileName(currentUser.fullName)
    setProfileProgramSelect(listed ? program : 'Other')
    setProfileCustomProgram(listed ? '' : program)
    setProfileError('')
    setProfileNotice('')
    setHoursError('')
    setHoursNotice('')
    setStudyHours(null)
    go('profile')
    try {
      const response = await fetch(`${BACKEND_URL}/api/profile`, { headers: authHeaders() })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error)
      setStudyHours(data.studyHours.map((h) => (h === null ? '' : String(h))))
    } catch {
      setStudyHours(Array(7).fill(''))
      setHoursError('Saved study hours could not be loaded. Please refresh the page.')
    }
  }

  const openSystem = async () => {
    setAdminTotals(null)
    setAdminTotalsError('')
    go('system')
    try {
      const response = await fetch(`${BACKEND_URL}/api/admin/overview`, { headers: authHeaders() })
      const data = await response.json()
      if (response.ok) setAdminTotals(data)
      else setAdminTotalsError(data.error || 'System totals could not be loaded.')
    } catch {
      setAdminTotalsError('Unable to connect to the server. Please try again.')
    }
  }

  const handleSaveProfile = async (e) => {
    e.preventDefault()
    setProfileError('')
    setProfileNotice('')
    const nameResult = validateFullName(profileName)
    if (nameResult.error) return setProfileError(nameResult.error)
    const programResult = validateAcademicProgram(profileProgramSelect === 'Other' ? profileCustomProgram : profileProgramSelect)
    if (programResult.error) return setProfileError(programResult.error)

    setProfileSaving(true)
    try {
      const response = await fetch(`${BACKEND_URL}/api/profile`, {
        method: 'PUT',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName: nameResult.value, academicProgram: programResult.value })
      })
      const data = await response.json()
      if (!response.ok) {
        setProfileError(data.error || 'Your profile could not be saved.')
      } else {
        setCurrentUser(data.student)
        setProfileName(data.student.fullName)
        setProfileNotice('Profile saved.')
      }
    } catch {
      setProfileError('Unable to connect to the server. Please try again.')
    } finally {
      setProfileSaving(false)
    }
  }

  const handleSaveStudyHours = async (e) => {
    e.preventDefault()
    setHoursError('')
    setHoursNotice('')
    const result = validateStudyHours(studyHours)
    if (result.error) return setHoursError(result.error)

    setHoursSaving(true)
    try {
      const response = await fetch(`${BACKEND_URL}/api/profile/study-hours`, {
        method: 'PUT',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ hours: result.value })
      })
      const data = await response.json()
      if (!response.ok) {
        setHoursError(data.error || 'Study hours could not be saved.')
      } else {
        setStudyHours(data.studyHours.map(String))
        setHoursNotice('Study hours saved.')
        setPlanRevision((r) => r + 1)
      }
    } catch {
      setHoursError('Unable to connect to the server. Please try again.')
    } finally {
      setHoursSaving(false)
    }
  }

  const openCourse = (courseId) => {
    setActiveCourseId(courseId)
    go('course')
  }

  const startCheck = (course, topic) => {
    setQuickActionsOpen(false)
    setCheckTopic({ ...topic, courseName: course.courseName })
  }

  const startFocus = (session, date = todayIso()) => {
    setQuickActionsOpen(false)
    setFocusSession({ ...session, date })
  }

  const toggleTheme = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))

  const percent = (n, total) => (total ? Math.round((n / total) * 100) : 0)

  const describeDay = (iso) => {
    const days = daysUntil(iso)
    if (days === 0) return 'Today'
    if (days === 1) return 'Tomorrow'
    return parseIsoDate(iso).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' })
  }

  if (authLoading) {
    return (
      <div className="boot">
        <Wordmark />
        <Spinner />
      </div>
    )
  }

  // ---------------------------------------------------------------------------
  // Shared fragments
  // ---------------------------------------------------------------------------
  const renderTopicActions = (course, topic) => (
    <div className="row-actions">
      <button type="button" className="icon-btn" data-tip="Quick check" onClick={(e) => { e.stopPropagation(); startCheck(course, topic) }} aria-label={`Quick check on ${topic.topicName}`}>
        <Icon name="quiz" />
      </button>
      <button type="button" className="icon-btn" data-tip="Videos" onClick={(e) => { e.stopPropagation(); handleOpenVideos(course, topic) }} aria-label={`Videos for ${topic.topicName}`}>
        <Icon name="video" />
      </button>
      <button type="button" className="icon-btn" data-tip="History" onClick={(e) => { e.stopPropagation(); handleOpenHistory(course, topic) }} aria-label={`Readiness history of ${topic.topicName}`}>
        <Icon name="history" />
      </button>
      <button type="button" className="icon-btn" data-tip="Edit" onClick={(e) => { e.stopPropagation(); handleOpenEditTopicModal(course, topic) }} aria-label={`Edit ${topic.topicName}`}>
        <Icon name="pencil" />
      </button>
      <button type="button" className="icon-btn danger" data-tip="Delete" onClick={(e) => { e.stopPropagation(); handleOpenDeleteTopicModal(course, topic) }} aria-label={`Delete ${topic.topicName}`}>
        <Icon name="trash" />
      </button>
    </div>
  )

  const renderNoCourses = () => (
    <div className="empty">
      <span className="empty-icon" aria-hidden="true"><Icon name="book" size={22} /></span>
      <h3>No courses yet</h3>
      <p>
        Add the courses you are taking this semester. Suggestions are ready for {currentUser.academicProgram}, or you can enter your own.
      </p>
      <button type="button" className="btn btn-forest" onClick={handleOpenAddCourseModal}>
        <Icon name="plus" /> Add course
      </button>
    </div>
  )

  const renderLoading = (label) => (
    <div className="card loading-card"><Spinner /> {label}</div>
  )

  // Planned sessions as rows with a tick, used on the overview and the plan
  const renderSessionRows = (sessions, date, { variant = 'light', blocks = false } = {}) => (
    <ul className={variant === 'hero' ? 'session-list hero-list' : 'session-list'}>
      {sessions.map((s, i) => {
        const done = isSessionDone(date, s.topicId)
        return (
          <li key={s.topicId} className={`session${done ? ' done' : ''} prio-${s.priority.toLowerCase()}`}>
            {blocks && <span className="session-block">Block {i + 1}</span>}
            <div className="session-card">
              <button
                type="button"
                className="tick-btn"
                aria-pressed={done}
                aria-label={done ? `Mark ${s.topicName} not done` : `Mark ${s.topicName} done`}
                onClick={() => toggleSessionDone(date, s.topicId)}
              >
                {done && <Icon name="check" size={14} />}
              </button>
              <button type="button" className="session-main" onClick={() => startFocus(s, date)} aria-label={`Start a focus session on ${s.topicName}, ${s.hours} hours`}>
                <span className="session-title">{s.topicName}</span>
                <span className="session-sub">{s.courseName}</span>
              </button>
              <span className="session-hours num">{s.hours} h</span>
              {variant !== 'hero' && <PriorityBadge level={s.priority} />}
            </div>
          </li>
        )
      })}
    </ul>
  )

  const renderPageHead = ({ eyebrow, title, actions, animate = false }) => (
    <header className="page-head">
      <div className="page-head-text">
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        {animate ? <BlurText text={title} className="page-title" /> : <h1 className="page-title">{title}</h1>}
      </div>
      {actions && <div className="head-actions">{actions}</div>}
    </header>
  )

  // ---------------------------------------------------------------------------
  // Pages
  // ---------------------------------------------------------------------------
  const renderOverview = () => {
    const today = todayIso()
    const left = todaySessions.filter((s) => !isSessionDone(today, s.topicId))
    const next = left[0] || null
    const todayHours = todaySessions.reduce((sum, s) => sum + s.hours, 0)
    const distribution = readinessCounts(allTopics)
    const noHours = plan && plan.warnings.some((w) => w.includes('study hours'))

    // Suggest a check on the most urgent topic that has not been assessed, else the most urgent one
    const rankedRef = (priorities || []).map((p) => findTopic(p.courseId, p.id)).filter(Boolean)
    const checkTarget = rankedRef.find((r) => r.topic.readinessStatus === 'Not Yet Assessed') || rankedRef[0] || null

    let greeting = `Hi ${firstName}, welcome to StudyWise`
    if (courses.length > 0) {
      if (todaySessions.length === 0) greeting = `Hi ${firstName}, here is where you stand`
      else if (left.length === 0) greeting = `Nice work ${firstName}, today is done`
      else greeting = `Hi ${firstName}, ${countWord(left.length)} ${left.length === 1 ? 'thing' : 'things'} today`
    }

    let hero
    if (coursesLoading && courses.length === 0) {
      hero = <p className="hero-note"><Spinner /> Loading your courses</p>
    } else if (courses.length === 0) {
      hero = (
        <>
          <p className="hero-eyebrow">Getting started</p>
          <h2 className="hero-title" id="todayTitle">Add your first course</h2>
          <p className="hero-note">Add your courses, their exam dates and topics. StudyWise ranks what to study and plans it into your week.</p>
          <Magnet padding={40} magnetStrength={4}>
            <button type="button" className="btn btn-coral" onClick={handleOpenAddCourseModal}><Icon name="plus" /> Add course</button>
          </Magnet>
        </>
      )
    } else if (planFailed && !plan) {
      hero = <p className="hero-note">The plan could not be built. Refresh the page to try again.</p>
    } else if (!plan) {
      hero = <p className="hero-note"><Spinner /> Building your plan</p>
    } else if (todaySessions.length === 0) {
      hero = (
        <>
          <p className="hero-eyebrow">Today</p>
          <h2 className="hero-title" id="todayTitle">Nothing planned for today</h2>
          <p className="hero-note">
            {noHours ? 'Set your study hours so StudyWise can plan sessions for you.' : plan.warnings[0] || 'Your next sessions are on the study plan.'}
          </p>
          <div className="hero-actions">
            {noHours ? (
              <button type="button" className="btn btn-coral" onClick={openProfile}><Icon name="clock" /> Set study hours</button>
            ) : (
              <button type="button" className="btn btn-coral" onClick={() => go('plan')}><Icon name="calendar" /> Open study plan</button>
            )}
          </div>
        </>
      )
    } else {
      hero = (
        <>
          <p className="hero-eyebrow num">
            Today · {todaySessions.length} {todaySessions.length === 1 ? 'session' : 'sessions'} · {todayHours} h
            {left.length < todaySessions.length && ` · ${todaySessions.length - left.length} done`}
          </p>
          <h2 className="hero-title" id="todayTitle">{next ? `Start with ${next.topicName}` : 'All sessions done'}</h2>
          {renderSessionRows(todaySessions, today, { variant: 'hero' })}
          <div className="hero-actions">
            {next ? (
              <Magnet padding={40} magnetStrength={4}>
                <button type="button" className="btn btn-coral" onClick={() => startFocus(next)}><Icon name="play" /> Start session</button>
              </Magnet>
            ) : (
              <button type="button" className="btn btn-coral" onClick={() => go('plan')}>See tomorrow</button>
            )}
            <button type="button" className="btn btn-on-forest" onClick={() => go('plan')}>Open plan</button>
          </div>
        </>
      )
    }

    return (
      <>
        <header className="page-head">
          <div className="page-head-text">
            <p className="eyebrow">{parseIsoDate(today).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
            <BlurText text={greeting} className="page-title" key={greeting} />
          </div>
        </header>

        <div className="overview-grid">
          <div className="stack">
            <section className="hero-card" aria-labelledby="todayTitle">
              <span className="hero-rings" aria-hidden="true" />
              {hero}
            </section>

            {courses.length > 0 && (
              <section className="card">
                <div className="card-head">
                  <h2 className="card-title">What to study next</h2>
                  <button type="button" className="link" onClick={() => go('priorities')}>See all</button>
                </div>
                {prioritiesFailed && !priorities ? (
                  <p className="muted">Priorities could not be loaded. Refresh the page to try again.</p>
                ) : priorities === null ? (
                  <p className="muted"><Spinner /> Ranking topics</p>
                ) : priorities.length === 0 ? (
                  <div className="inline-empty">
                    <p className="muted">Add topics to your courses to see what to study first.</p>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => go('courses')}>Go to courses</button>
                  </div>
                ) : (
                  <ul className="list">
                    {priorities.slice(0, 5).map((t) => (
                      <li key={t.id}>
                        <button type="button" className="list-row" onClick={() => openCourse(t.courseId)}>
                          <span className={`course-dot ${courseTone(t.courseId)}`} aria-hidden="true" />
                          <span className="list-main">
                            <span className="list-title">{t.topicName}</span>
                            <span className="list-sub">{t.courseName} · {t.priorityReasons[0]}</span>
                          </span>
                          <PriorityBadge level={t.priority} score={t.priorityScore} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
          </div>

          <aside className="stack">
            <section className="card">
              <div className="card-head">
                <h2 className="card-title">Exams coming up</h2>
                <span className="muted small num">{upcomingExams.length}</span>
              </div>
              {upcomingExams.length === 0 ? (
                <p className="muted small">No upcoming exam dates. Add them to your courses so topics are ranked by urgency.</p>
              ) : (
                <ul className="list">
                  {upcomingExams.slice(0, 4).map((c) => {
                    const d = parseIsoDate(c.examDate)
                    const days = daysUntil(c.examDate)
                    return (
                      <li key={c.id}>
                        <button type="button" className="list-row" onClick={() => openCourse(c.id)}>
                          <span className={`date-tile ${courseTone(c.id)}`} aria-hidden="true">
                            <span className="date-day num">{d.getDate()}</span>
                            <span className="date-month">{d.toLocaleDateString(undefined, { month: 'short' })}</span>
                          </span>
                          <span className="list-main">
                            <span className="list-title">{c.courseName}</span>
                            <span className={days <= 14 ? 'list-sub urgent' : 'list-sub'}>{describeCountdown(days)}</span>
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>

            <section className="sun-card" aria-labelledby="checkCardTitle">
              <span className="sun-icon" aria-hidden="true"><Icon name="sparkles" size={18} /></span>
              <h2 className="card-title" id="checkCardTitle">Quick check</h2>
              {checkTarget ? (
                <>
                  <p>Not sure how ready you are for <strong>{checkTarget.topic.topicName}</strong>? Five questions, one minute.</p>
                  <button type="button" className="btn btn-ink btn-sm" onClick={() => startCheck(checkTarget.course, checkTarget.topic)}>Start check</button>
                </>
              ) : (
                <p>Add topics to a course, then check how ready you are for each in under a minute.</p>
              )}
            </section>

            <section className="card">
              <div className="card-head">
                <h2 className="card-title">Readiness</h2>
                <button type="button" className="link" onClick={() => go('attention')}>Needs attention</button>
              </div>
              <div className="glance">
                <div><span className="glance-value"><CountUp to={courses.length} /></span><span className="glance-label">Courses</span></div>
                <div><span className="glance-value"><CountUp to={allTopics.length} /></span><span className="glance-label">Topics</span></div>
                <div><span className="glance-value"><CountUp to={topicsNeedingAttention} /></span><span className="glance-label">Need attention</span></div>
                <div><span className="glance-value"><CountUp to={confidentTopicsCount} /></span><span className="glance-label">Confident</span></div>
              </div>
              <ReadinessBar topics={allTopics} size="md" />
              <ul className="legend">
                {distribution.map((d) => (
                  <li key={d.value} className="legend-row">
                    <span className="legend-name"><span className={`dot tone-${d.tone}`} aria-hidden="true" />{d.short}</span>
                    <span className="legend-count num">{d.count}</span>
                    <span className="legend-pct num muted">{percent(d.count, allTopics.length)}%</span>
                  </li>
                ))}
              </ul>
            </section>
          </aside>
        </div>
      </>
    )
  }

  const renderCourses = () => (
    <>
      {renderPageHead({
        eyebrow: `${totalCoursesCount} ${totalCoursesCount === 1 ? 'course' : 'courses'} · ${totalTopicsCount} topics`,
        title: 'Courses',
        actions: <button type="button" className="btn btn-forest" onClick={handleOpenAddCourseModal}><Icon name="plus" /> Add course</button>,
      })}
      {coursesLoading && courses.length === 0 ? renderLoading('Loading your courses') : courses.length === 0 ? renderNoCourses() : (
        <ul className="course-grid">
          {courses.map((course, i) => {
            const topics = course.topics || []
            const ready = topics.filter((t) => t.readinessStatus === 'Currently Performing Well').length
            const days = course.examDate ? daysUntil(course.examDate) : null
            return (
              <li key={course.id} className="rise" style={{ '--i': i }}>
                <SpotlightCard as="button" type="button" className={`course-card ${courseTone(course.id)}`} onClick={() => openCourse(course.id)}>
                  <span className="course-band" aria-hidden="true" />
                  <span className="course-code">{course.courseCode || 'No code'}</span>
                  <span className="course-name">{course.courseName}</span>
                  <span className={days !== null && days >= 0 && days <= 14 ? 'course-exam urgent' : 'course-exam'}>
                    <Icon name="calendar" size={14} />
                    {course.examDate ? `${formatIsoDate(course.examDate, { withYear: false })} · ${describeCountdown(days)}` : 'No exam date'}
                  </span>
                  <ReadinessBar topics={topics} />
                  <span className="course-foot">
                    <span className="num">{topics.length} {topics.length === 1 ? 'topic' : 'topics'}</span>
                    <span className="num">{percent(ready, topics.length)}% ready</span>
                  </span>
                </SpotlightCard>
              </li>
            )
          })}
          <li>
            <button type="button" className="course-card add-card" onClick={handleOpenAddCourseModal}>
              <span className="add-icon" aria-hidden="true"><Icon name="plus" size={20} /></span>
              Add course
            </button>
          </li>
        </ul>
      )}
    </>
  )

  const renderCourseDetail = () => {
    const course = activeCourse
    const topics = course.topics || []
    const distribution = readinessCounts(topics).filter((d) => d.count > 0)
    const days = course.examDate ? daysUntil(course.examDate) : null
    const ready = topics.filter((t) => t.readinessStatus === 'Currently Performing Well').length
    const flagged = topics.filter(needsAttention).length
    const planCourse = plan?.courses.find((c) => c.courseId === course.id)
    const upcoming = (plan?.days || [])
      .flatMap((d) => d.sessions.filter((s) => s.courseId === course.id).map((s) => ({ ...s, date: d.date })))
      .slice(0, 4)

    return (
      <>
        <button type="button" className="back" onClick={() => go('courses')}>
          <Icon name="chevronLeft" /> Courses
        </button>

        <section className={`course-hero ${courseTone(course.id)}`}>
          <span className="hero-rings" aria-hidden="true" />
          <div className="course-hero-top">
            <div>
              <p className="hero-eyebrow">{course.courseCode || 'No code'} · {describeExam(course.examDate)}</p>
              <h1 className="course-hero-title">{course.courseName}</h1>
            </div>
            <div className="head-actions">
              <button type="button" className="btn btn-on-forest" onClick={() => handleOpenEditCourseModal(course)}><Icon name="pencil" /> Edit</button>
              <button type="button" className="btn btn-on-forest" onClick={() => handleOpenDeleteCourseModal(course)}><Icon name="trash" /> Delete</button>
              <button type="button" className="btn btn-coral" onClick={() => handleOpenAddTopicModal(course)}><Icon name="plus" /> Add topic</button>
            </div>
          </div>
          <dl className="course-stats">
            <div><dt>Exam</dt><dd className="num">{days === null ? '—' : days < 0 ? 'Passed' : days === 0 ? 'Today' : `${days} days`}</dd></div>
            <div><dt>Topics</dt><dd className="num"><CountUp to={topics.length} /></dd></div>
            <div><dt>Ready</dt><dd className="num"><CountUp to={ready} />/{topics.length}</dd></div>
            <div><dt>Need attention</dt><dd className="num"><CountUp to={flagged} /></dd></div>
          </dl>
        </section>

        <div className="detail-grid">
          <section className="card">
            <div className="card-head">
              <h2 className="card-title">Topics</h2>
              <span className="muted small num">{topics.length}</span>
            </div>
            {topics.length === 0 ? (
              <div className="empty flat">
                <h3>No topics in this course yet</h3>
                <p>Add the topics this course covers, then rate your confidence and readiness for each.</p>
                <button type="button" className="btn btn-forest" onClick={() => handleOpenAddTopicModal(course)}>
                  <Icon name="plus" /> Add topic
                </button>
              </div>
            ) : (
              <ul className="topic-list">
                {topics.map((topic) => (
                  <li key={topic.id} className="topic-row">
                    <div className="topic-main">
                      <span className="topic-name">{topic.topicName}</span>
                      <span className="topic-meta">
                        <span>Importance {topic.importance ? topic.importance.toLowerCase() : 'not set'}</span>
                        <ConfidenceTicks level={topic.confidence} />
                      </span>
                    </div>
                    <Readiness status={topic.readinessStatus} />
                    {renderTopicActions(course, topic)}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <aside className="stack">
            <section className="card">
              <div className="card-head"><h2 className="card-title">Readiness</h2></div>
              <ReadinessBar topics={topics} size="md" />
              {distribution.length > 0 ? (
                <ul className="legend">
                  {distribution.map((d) => (
                    <li key={d.value} className="legend-row">
                      <span className="legend-name"><span className={`dot tone-${d.tone}`} aria-hidden="true" />{d.short}</span>
                      <span className="legend-count num">{d.count}</span>
                      <span className="legend-pct num muted">{percent(d.count, topics.length)}%</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="muted small">Add topics to see how ready you are.</p>}
            </section>

            <section className="card">
              <div className="card-head">
                <h2 className="card-title">In your plan</h2>
                <button type="button" className="link" onClick={() => go('plan')}>Open plan</button>
              </div>
              {!plan ? (
                <p className="muted small">{planFailed ? 'The plan could not be loaded.' : <><Spinner /> Loading</>}</p>
              ) : !planCourse ? (
                <p className="muted small">Nothing planned for this course. Add topics and an exam date to plan it.</p>
              ) : (
                <>
                  <div className="meter">
                    <div className="meter-head">
                      <span>Planned</span>
                      <span className="num">{planCourse.scheduledHours} of {planCourse.neededHours} h</span>
                    </div>
                    <span className="meter-track"><span className="meter-fill" style={{ width: `${percent(planCourse.scheduledHours, planCourse.neededHours)}%` }} /></span>
                  </div>
                  {upcoming.length > 0 && (
                    <ul className="list compact">
                      {upcoming.map((s) => (
                        <li key={`${s.date}-${s.topicId}`}>
                          <button type="button" className="list-row" onClick={() => { setPlanDay(s.date); go('plan') }}>
                            <span className="list-main">
                              <span className="list-title">{s.topicName}</span>
                              <span className="list-sub">{describeDay(s.date)} · {s.hours} h</span>
                            </span>
                            <Icon name="chevronRight" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </section>
          </aside>
        </div>
      </>
    )
  }

  const renderAttention = () => (
    <>
      {renderPageHead({ eyebrow: 'Low confidence, or marked for practice or revision', title: 'Needs attention' })}
      {attentionTopics.length === 0 ? (
        <div className="empty">
          <span className="empty-icon" aria-hidden="true"><Icon name="check" size={22} /></span>
          <h3>Nothing flagged</h3>
          <p>When you mark a topic as low confidence, or as needing practice or revision, it is listed here.</p>
          <button type="button" className="btn btn-secondary" onClick={() => go('courses')}>Go to courses</button>
        </div>
      ) : (
        <ul className="attention-list">
          {attentionTopics.map((t, i) => (
            <li key={t.id} className="card attention-row rise" style={{ '--i': i }}>
              <span className={`attention-icon ${courseTone(t.course.id)}`} aria-hidden="true"><Icon name="flag" /></span>
              <div className="topic-main">
                <span className="topic-name">{t.topicName}</span>
                <span className="topic-meta">
                  <button type="button" className="link link-quiet" onClick={() => openCourse(t.course.id)}>{t.course.courseName}</button>
                  <ConfidenceTicks level={t.confidence} />
                </span>
              </div>
              <Readiness status={t.readinessStatus} />
              <button type="button" className="btn btn-soft btn-sm" onClick={() => startCheck(t.course, t)}>Check now</button>
              {renderTopicActions(t.course, t)}
            </li>
          ))}
        </ul>
      )}
    </>
  )

  const renderPriorities = () => {
    const filterId = Number(priorityCourseFilter)
    const list = (priorities || []).filter((t) => priorityCourseFilter === 'all' || t.courseId === filterId)

    let body
    if (prioritiesFailed && !priorities) {
      body = <Notice>Priorities could not be calculated. Refresh the page and try again.</Notice>
    } else if (!priorities) {
      body = renderLoading('Ranking your topics')
    } else if (list.length === 0) {
      body = (
        <div className="empty">
          <span className="empty-icon" aria-hidden="true"><Icon name="listOrdered" size={22} /></span>
          <h3>No topics to rank yet</h3>
          <p>Add topics to your courses, then set exam dates, importance and readiness to rank them.</p>
          <button type="button" className="btn btn-forest" onClick={() => go('courses')}>Go to courses</button>
        </div>
      )
    } else {
      body = ['High', 'Medium', 'Low'].map((level) => {
        const group = list.filter((t) => t.priority === level)
        if (group.length === 0) return null
        return (
          <section key={level} className="prio-group" aria-labelledby={`prio-${level}`}>
            <h2 className="prio-group-head" id={`prio-${level}`}>
              <span className={`priority priority-${level.toLowerCase()}`}>{level}</span>
              <span className="muted small num">{group.length} {group.length === 1 ? 'topic' : 'topics'}</span>
            </h2>
            <ul className="prio-grid">
              {group.map((t, i) => {
                const ref = findTopic(t.courseId, t.id)
                return (
                  <li key={t.id} className="rise" style={{ '--i': i }}>
                    <SpotlightCard className="prio-card">
                      <div className="prio-top">
                        <button type="button" className="prio-course" onClick={() => openCourse(t.courseId)}>
                          <span className={`course-dot ${courseTone(t.courseId)}`} aria-hidden="true" />
                          {t.courseName}
                        </button>
                        <span className={`score score-${level.toLowerCase()} num`} title={`Priority score ${t.priorityScore} of 100`}>
                          <span className="sr-only">Score </span>{t.priorityScore}
                        </span>
                      </div>
                      <h3 className="prio-title">{t.topicName}</h3>
                      <ul className="reason-chips" aria-label="Why">
                        {t.priorityReasons.map((r) => <li key={r} className="chip-static">{r}</li>)}
                      </ul>
                      {ref && (
                        <div className="prio-foot">
                          <Readiness status={ref.topic.readinessStatus} />
                          {renderTopicActions(ref.course, ref.topic)}
                        </div>
                      )}
                    </SpotlightCard>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })
    }

    return (
      <>
        {renderPageHead({ eyebrow: 'Ranked by exam date, importance, readiness and confidence', title: 'Priorities' })}
        {courses.length > 1 && (
          <div className="segmented scroll" role="group" aria-label="Filter by course">
            <button type="button" aria-pressed={priorityCourseFilter === 'all'} onClick={() => setPriorityCourseFilter('all')}>All courses</button>
            {courses.map((c) => (
              <button key={c.id} type="button" aria-pressed={priorityCourseFilter === String(c.id)} onClick={() => setPriorityCourseFilter(String(c.id))}>
                {c.courseName}
              </button>
            ))}
          </div>
        )}
        {body}
      </>
    )
  }

  const renderPlan = () => {
    const examsOn = (iso) => courses.filter((c) => c.examDate === iso)

    let body
    if (planFailed && !plan) {
      body = <Notice>Your study plan could not be built. Refresh the page to try again.</Notice>
    } else if (!plan) {
      body = renderLoading('Building your plan')
    } else if (plan.neededHours === 0) {
      body = (
        <div className="empty">
          <span className="empty-icon" aria-hidden="true"><Icon name="calendar" size={22} /></span>
          <h3>Nothing to plan yet</h3>
          <p>Add topics to your courses and set exam dates, then the plan fills your study hours with them.</p>
          <button type="button" className="btn btn-forest" onClick={() => go('courses')}>Go to courses</button>
        </div>
      )
    } else {
      const days = plan.days
      const selected = days.find((d) => d.date === planDay) || days.find((d) => d.date === todayIso()) || days[0]
      const used = selected.sessions.reduce((sum, s) => sum + s.hours, 0)
      const exams = examsOn(selected.date)
      const sessionCount = days.reduce((sum, d) => sum + d.sessions.length, 0)
      const weekly = days.slice(0, 7).reduce((sum, d) => sum + d.availableHours, 0)

      body = (
        <>
          {plan.warnings.map((w) => <Notice key={w} type="warning">{w}</Notice>)}
          <div className="day-strip" role="group" aria-label="Choose a day">
            {days.map((d) => {
              const date = parseIsoDate(d.date)
              const isSelected = d.date === selected.date
              const hasExam = examsOn(d.date).length > 0
              return (
                <button
                  key={d.date}
                  type="button"
                  className={`day-pill${isSelected ? ' selected' : ''}${d.date === todayIso() ? ' today' : ''}`}
                  aria-pressed={isSelected}
                  aria-label={`${describeDay(d.date)}, ${d.sessions.length} ${d.sessions.length === 1 ? 'session' : 'sessions'}${hasExam ? ', exam day' : ''}`}
                  onClick={() => setPlanDay(d.date)}
                  ref={isSelected ? (node) => node?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }) : undefined}
                >
                  <span className="day-name">{date.toLocaleDateString(undefined, { weekday: 'short' })}</span>
                  <span className="day-num num">{date.getDate()}</span>
                  <span className={hasExam ? 'day-mark exam' : d.sessions.length ? 'day-mark' : 'day-mark none'} aria-hidden="true" />
                </button>
              )
            })}
          </div>

          <div className="detail-grid">
            <section className="card">
              <div className="card-head">
                <h2 className="card-title">{describeDay(selected.date)}</h2>
                <span className="muted small num">{used} of {selected.availableHours} h</span>
              </div>
              {exams.map((c) => <p key={c.id} className="exam-chip"><Icon name="flag" size={14} /> Exam · {c.courseName}</p>)}
              {selected.sessions.length > 0 ? (
                renderSessionRows(selected.sessions, selected.date, { blocks: true })
              ) : (
                <p className="muted">{selected.availableHours === 0 ? 'No study time on this day. Change it under study hours.' : 'Nothing left to plan for this day.'}</p>
              )}
              {selected.sessions.length > 0 && <p className="hint">Tick a session when it is done, or select it to start a focus timer.</p>}
            </section>

            <aside className="stack">
              <section className="card">
                <div className="card-head"><h2 className="card-title">Summary</h2></div>
                <div className="glance">
                  <div><span className="glance-value"><CountUp to={plan.scheduledHours} decimals={plan.scheduledHours % 1 ? 1 : 0} /> h</span><span className="glance-label">Planned of {plan.neededHours} h</span></div>
                  <div><span className="glance-value"><CountUp to={sessionCount} /></span><span className="glance-label">Sessions</span></div>
                  <div><span className="glance-value"><CountUp to={weekly} decimals={weekly % 1 ? 1 : 0} /> h</span><span className="glance-label">Study time a week</span></div>
                  <div><span className="glance-value"><CountUp to={plan.courses.length} /></span><span className="glance-label">Courses</span></div>
                </div>
              </section>
              <section className="card">
                <div className="card-head"><h2 className="card-title">Courses</h2></div>
                <ul className="meters">
                  {plan.courses.map((c) => (
                    <li key={c.courseId} className="meter">
                      <div className="meter-head">
                        <button type="button" className="link link-quiet" onClick={() => openCourse(c.courseId)}>{c.courseName}</button>
                        <span className="num muted small">{c.scheduledHours} of {c.neededHours} h</span>
                      </div>
                      <span className="meter-track"><span className={`meter-fill ${courseTone(c.courseId)}`} style={{ width: `${percent(c.scheduledHours, c.neededHours)}%` }} /></span>
                    </li>
                  ))}
                </ul>
              </section>
            </aside>
          </div>
        </>
      )
    }

    return (
      <>
        {renderPageHead({
          eyebrow: plan ? `${formatIsoDate(plan.start)} to ${formatIsoDate(plan.end)}` : 'Day by day',
          title: 'Your week',
          actions: (
            <>
              {plan && planDay && planDay !== todayIso() && (
                <button type="button" className="btn btn-secondary" onClick={() => setPlanDay(null)}>Today</button>
              )}
              <button type="button" className="btn btn-secondary" onClick={openProfile}><Icon name="clock" /> Study hours</button>
            </>
          ),
        })}
        {body}
      </>
    )
  }

  const renderResources = () => {
    const query = resourceQuery.trim().toLowerCase()
    const list = allTopics.filter((t) =>
      (resourceCourse === 'all' || t.course.id === Number(resourceCourse)) &&
      (!query || t.topicName.toLowerCase().includes(query) || t.course.courseName.toLowerCase().includes(query))
    )
    return (
      <>
        {renderPageHead({ eyebrow: 'YouTube videos saved and suggested for each topic', title: 'Resources' })}
        {courses.length === 0 ? renderNoCourses() : allTopics.length === 0 ? (
          <div className="empty">
            <span className="empty-icon" aria-hidden="true"><Icon name="video" size={22} /></span>
            <h3>No topics yet</h3>
            <p>Resources are found per topic. Add topics to a course to see videos for them.</p>
            <button type="button" className="btn btn-forest" onClick={() => go('courses')}>Go to courses</button>
          </div>
        ) : (
          <>
            <form className="toolbar" role="search" onSubmit={(e) => e.preventDefault()}>
              <label className="search">
                <Icon name="search" />
                <span className="sr-only">Search topics</span>
                <input
                  type="search"
                  className="search-input"
                  placeholder="Search topics or courses"
                  value={resourceQuery}
                  onChange={(e) => setResourceQuery(e.target.value)}
                  maxLength={100}
                />
              </label>
              {courses.length > 1 && (
                <div className="segmented scroll" role="group" aria-label="Filter by course">
                  <button type="button" aria-pressed={resourceCourse === 'all'} onClick={() => setResourceCourse('all')}>All</button>
                  {courses.map((c) => (
                    <button key={c.id} type="button" aria-pressed={resourceCourse === String(c.id)} onClick={() => setResourceCourse(String(c.id))}>
                      {c.courseCode || c.courseName}
                    </button>
                  ))}
                </div>
              )}
            </form>
            <p className="sr-only" aria-live="polite">{list.length} {list.length === 1 ? 'topic' : 'topics'} shown</p>
            {list.length === 0 ? (
              <div className="empty">
                <h3>No topics match</h3>
                <p>Try another word, or show all courses.</p>
                <button type="button" className="btn btn-secondary" onClick={() => { setResourceQuery(''); setResourceCourse('all') }}>Clear search</button>
              </div>
            ) : (
              <ul className="res-grid">
                {list.map((t, i) => (
                  <li key={t.id} className="rise" style={{ '--i': Math.min(i, 12) }}>
                    <SpotlightCard as="button" type="button" className="res-card" onClick={() => handleOpenVideos(t.course, t)} aria-label={`Videos for ${t.topicName}, ${t.course.courseName}`}>
                      <span className={`res-thumb ${courseTone(t.course.id)}`} aria-hidden="true">
                        <span className="res-play"><Icon name="play" size={18} /></span>
                        <span className="res-code">{t.course.courseCode || t.course.courseName}</span>
                      </span>
                      <span className="res-body">
                        <span className="res-title">{t.topicName}</span>
                        <span className="res-sub">{t.course.courseName}</span>
                        <Readiness status={t.readinessStatus} />
                      </span>
                    </SpotlightCard>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </>
    )
  }

  const renderProfile = () => {
    const weeklyTotal = (studyHours || []).reduce((sum, h) => sum + (Number(h) || 0), 0)
    return (
      <>
        {renderPageHead({ eyebrow: `${isAdmin ? 'Administrator' : 'Student'} account`, title: 'Profile and settings' })}

        <div className="profile-grid">
          <aside className="stack">
            <section className="card profile-card">
              <Avatar name={currentUser.fullName} size="lg" />
              <div>
                <h2 className="profile-name">{currentUser.fullName}</h2>
                <p className="muted small">{currentUser.email}</p>
              </div>
              <span className="pill pill-forest">{currentUser.academicProgram}</span>
              {currentUser.createdAt && (
                <p className="muted small">Member since {formatTimestamp(currentUser.createdAt, { withTime: false })}</p>
              )}
            </section>
            <section className="card">
              <div className="card-head"><h2 className="card-title">Appearance</h2></div>
              <div className="segmented full" role="group" aria-label="Theme">
                <button type="button" aria-pressed={theme === 'light'} onClick={() => setTheme('light')}><Icon name="sun" /> Light</button>
                <button type="button" aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}><Icon name="moon" /> Dark</button>
              </div>
            </section>
            <button type="button" className="btn btn-secondary btn-block" onClick={handleLogout}><Icon name="logout" /> Sign out</button>
          </aside>

          <div className="stack">
            <form className="card form" onSubmit={handleSaveProfile} noValidate>
              <h2 className="card-title">Details</h2>
              {profileError && <Notice>{profileError}</Notice>}
              {profileNotice && <Notice type="success">{profileNotice}</Notice>}
              <div className="field">
                <label htmlFor="profileName">Full name</label>
                <input id="profileName" className="input" type="text" autoComplete="name" maxLength={LIMITS.nameMax} value={profileName} onChange={(e) => setProfileName(e.target.value)} required />
              </div>
              <div className="field">
                <label htmlFor="profileEmail">Email</label>
                <input id="profileEmail" className="input" type="email" value={currentUser.email} readOnly aria-describedby="profileEmailHint" />
                <p id="profileEmailHint" className="hint">You sign in with this address, so it cannot be changed.</p>
              </div>
              <div className="field">
                <label htmlFor="profileProgram">Degree program</label>
                <select id="profileProgram" className="input" value={profileProgramSelect} onChange={(e) => setProfileProgramSelect(e.target.value)}>
                  {ACADEMIC_PROGRAMS.map((prog) => (
                    <option key={prog} value={prog}>{prog === 'Other' ? 'Other, enter manually' : prog}</option>
                  ))}
                </select>
              </div>
              {profileProgramSelect === 'Other' && (
                <div className="field">
                  <label htmlFor="profileCustomProgram">Your program</label>
                  <input id="profileCustomProgram" className="input" type="text" autoComplete="off" maxLength={LIMITS.programMax} value={profileCustomProgram} onChange={(e) => setProfileCustomProgram(e.target.value)} required />
                </div>
              )}
              <div>
                <button type="submit" className="btn btn-forest" disabled={profileSaving}>
                  {profileSaving ? <><Spinner /> Saving</> : 'Save details'}
                </button>
              </div>
            </form>

            <form className="card form" onSubmit={handleSaveStudyHours} noValidate>
              <div className="card-head">
                <h2 className="card-title">Study hours</h2>
                <span className="pill num">{weeklyTotal} h a week</span>
              </div>
              <p className="hint">How long you can study on each day of a normal week, in whole or half hours.</p>
              {hoursError && <Notice>{hoursError}</Notice>}
              {hoursNotice && <Notice type="success">{hoursNotice}</Notice>}
              {studyHours === null ? (
                <p className="muted"><Spinner /> Loading study hours</p>
              ) : (
                <div className="hours">
                  {WEEKDAYS.map((day, i) => (
                    <div key={day} className="hours-cell">
                      <label htmlFor={`hours-${i}`}>{day.slice(0, 3)}<span className="sr-only">{day.slice(3)}, hours</span></label>
                      <input
                        id={`hours-${i}`}
                        className="input num"
                        type="number"
                        inputMode="decimal"
                        min="0"
                        max={LIMITS.studyHoursDayMax}
                        step="0.5"
                        placeholder="0"
                        value={studyHours[i]}
                        onChange={(e) => setStudyHours(studyHours.map((h, j) => (j === i ? e.target.value : h)))}
                      />
                    </div>
                  ))}
                </div>
              )}
              <div>
                <button type="submit" className="btn btn-forest" disabled={hoursSaving || studyHours === null}>
                  {hoursSaving ? <><Spinner /> Saving</> : 'Save study hours'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </>
    )
  }

  const renderSystem = () => (
    <>
      {renderPageHead({ eyebrow: 'Administrator', title: 'System status' })}
      {adminTotalsError && <Notice>{adminTotalsError}</Notice>}
      <section className="stat-grid" aria-label="System totals">
        {[
          ['Students', adminTotals?.students, `${adminTotals?.admins ?? '–'} with admin role`],
          ['Courses', adminTotals?.courses, 'Across all accounts'],
          ['Topics', adminTotals?.topics, 'Across all accounts'],
          ['Signed in', adminTotals?.activeSessions, 'Unexpired sessions'],
        ].map(([label, value, note]) => (
          <div key={label} className="card stat">
            <span className="stat-label">{label}</span>
            <span className="stat-value">{value === undefined ? '–' : <CountUp to={value} />}</span>
            <span className="stat-note">{note}</span>
          </div>
        ))}
      </section>
      <div className="status-list">
        {[
          { title: 'Flask API', path: 'GET /api/health', run: testHealth, data: healthStatus, ok: healthStatus && !healthStatus.error, good: 'Responding', bad: 'Unreachable' },
          { title: 'PostgreSQL database', path: 'GET /api/db-check', run: testDb, data: dbStatus, ok: dbStatus?.success, good: 'Connected', bad: 'Not connected' },
        ].map((item) => (
          <div key={item.title} className="card status-item">
            <div className="status-head">
              <div>
                <h2 className="card-title">{item.title}</h2>
                <p className="muted mono small">{item.path}</p>
              </div>
              <button type="button" className="btn btn-secondary" onClick={item.run}>Run check</button>
            </div>
            {item.data && (
              <>
                <p className={item.ok ? 'status-line ok' : 'status-line bad'}>
                  <span className="dot" aria-hidden="true" /> {item.ok ? item.good : item.bad}
                </p>
                <pre className="code">{JSON.stringify(item.data, null, 2)}</pre>
              </>
            )}
          </div>
        ))}
      </div>
    </>
  )

  // ---------------------------------------------------------------------------
  // Modals
  // ---------------------------------------------------------------------------
  const focusRef = focusSession ? findTopic(focusSession.courseId, focusSession.topicId) : null

  const renderModals = () => (
    <>
      <Modal
        open={courseModalOpen}
        busy={courseFormSubmitting}
        onClose={() => setCourseModalOpen(false)}
        title={editingCourse ? 'Edit course' : 'Add course'}
        labelId="courseModalTitle"
        onSubmit={handleSaveCourse}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setCourseModalOpen(false)} disabled={courseFormSubmitting}>Cancel</button>
            <button type="submit" className="btn btn-forest" disabled={courseFormSubmitting}>
              {courseFormSubmitting ? <><Spinner /> Saving</> : editingCourse ? 'Save changes' : 'Add course'}
            </button>
          </>
        }
      >
        {courseFormError && <Notice>{courseFormError}</Notice>}
        {!editingCourse && courseSuggestions.length > 0 && (
          <div className="suggest">
            <p className="suggest-label">Suggested for {currentUser.academicProgram}</p>
            <div className="chips">
              {courseSuggestions.map((sug, idx) => (
                <button
                  key={idx}
                  type="button"
                  className={courseFormName === sug.name ? 'chip active' : 'chip'}
                  aria-pressed={courseFormName === sug.name}
                  onClick={() => {
                    setCourseFormName(sug.name)
                    if (sug.code) setCourseFormCode(sug.code)
                  }}
                >
                  {sug.name}
                  {sug.code && <span className="chip-code"> {sug.code}</span>}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="field">
          <label htmlFor="courseName">Course name</label>
          <input id="courseName" maxLength={LIMITS.courseNameMax} autoComplete="off" type="text" className="input" placeholder="Data Structures and Algorithms" value={courseFormName} onChange={(e) => setCourseFormName(e.target.value)} autoFocus required />
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor="courseCode">Course code <span className="optional">Optional</span></label>
            <input id="courseCode" maxLength={LIMITS.courseCodeMax} autoComplete="off" type="text" className="input upper" placeholder="CS201" value={courseFormCode} onChange={(e) => setCourseFormCode(e.target.value)} aria-describedby="courseCodeHint" />
            <p className="hint" id="courseCodeHint">For example CS201</p>
          </div>
          <div className="field">
            <label htmlFor="examDate">Exam date <span className="optional">Optional</span></label>
            <input id="examDate" type="date" className="input" min={examDateMin} max={addDaysIso(todayIso(), LIMITS.examDateMaxAheadDays)} value={courseFormExamDate} onChange={(e) => setCourseFormExamDate(e.target.value)} aria-describedby="examDateHint" />
            <p className="hint" id="examDateHint">Topics are ranked by how soon it is</p>
          </div>
        </div>
      </Modal>

      {activeCourseForTopic && (
        <Modal
          open={topicModalOpen}
          busy={topicFormSubmitting}
          onClose={() => setTopicModalOpen(false)}
          title={editingTopic ? 'Edit topic' : 'Add topic'}
          subtitle={activeCourseForTopic.courseName}
          labelId="topicModalTitle"
          onSubmit={handleSaveTopic}
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setTopicModalOpen(false)} disabled={topicFormSubmitting}>Cancel</button>
              <button type="submit" className="btn btn-forest" disabled={topicFormSubmitting}>
                {topicFormSubmitting ? <><Spinner /> Saving</> : editingTopic ? 'Save changes' : 'Add topic'}
              </button>
            </>
          }
        >
          {topicFormError && <Notice>{topicFormError}</Notice>}
          {!editingTopic && topicSuggestions.length > 0 && (
            <div className="suggest">
              <p className="suggest-label">Common topics in this course</p>
              <div className="chips">
                {topicSuggestions.map((sug, idx) => (
                  <button key={idx} type="button" className={topicFormName === sug ? 'chip active' : 'chip'} aria-pressed={topicFormName === sug} onClick={() => setTopicFormName(sug)}>
                    {sug}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="field">
            <label htmlFor="topicName">Topic name</label>
            <input id="topicName" maxLength={LIMITS.topicNameMax} autoComplete="off" type="text" className="input" placeholder="Binary search trees" value={topicFormName} onChange={(e) => setTopicFormName(e.target.value)} autoFocus required />
          </div>
          <div className="field-row">
            <div className="field">
              <label htmlFor="topicImportance">Importance</label>
              <select id="topicImportance" className="input" value={topicFormImportance} onChange={(e) => setTopicFormImportance(e.target.value)}>
                {LEVEL_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="topicConfidence">Confidence</label>
              <select id="topicConfidence" className="input" value={topicFormConfidence} onChange={(e) => setTopicFormConfidence(e.target.value)}>
                {LEVEL_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
              </select>
            </div>
          </div>
          <div className="field">
            <label htmlFor="topicReadiness">Readiness</label>
            <select id="topicReadiness" className="input" value={topicFormReadiness} onChange={(e) => setTopicFormReadiness(e.target.value)}>
              {READINESS_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
            </select>
          </div>
        </Modal>
      )}

      {courseToDelete && (
        <Modal
          open={deleteModalOpen}
          busy={deleteSubmitting}
          onClose={() => setDeleteModalOpen(false)}
          title="Delete course"
          labelId="deleteCourseTitle"
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setDeleteModalOpen(false)} disabled={deleteSubmitting}>Cancel</button>
              <button type="button" className="btn btn-danger" onClick={handleConfirmDeleteCourse} disabled={deleteSubmitting}>
                {deleteSubmitting ? <><Spinner /> Deleting</> : 'Delete course'}
              </button>
            </>
          }
        >
          <p className="confirm-text">
            <strong>{courseToDelete.courseName}</strong>
            {courseToDelete.courseCode && <span className="muted"> {courseToDelete.courseCode}</span>} and its{' '}
            {(courseToDelete.topics || []).length} {(courseToDelete.topics || []).length === 1 ? 'topic' : 'topics'} will be permanently deleted. This cannot be undone.
          </p>
        </Modal>
      )}

      {videoTopic && (
        <Modal
          wide
          onClose={() => setVideoTopic(null)}
          title="Videos"
          subtitle={`${videoTopic.topicName} · ${videoTopic.courseName}`}
          labelId="videosTitle"
          footer={<button type="button" className="btn btn-secondary" onClick={() => setVideoTopic(null)}>Close</button>}
        >
          {videoError && <Notice>{videoError}</Notice>}
          {videoData === null && !videoError ? (
            <p className="muted"><Spinner /> Finding videos</p>
          ) : videoData && (
            <>
              <section>
                <h3 className="video-heading">Saved</h3>
                {videoData.saved.length === 0 ? (
                  <p className="muted small">Nothing saved yet. Save a video below to keep it with this topic.</p>
                ) : (
                  <ul className="saved-videos">
                    {videoData.saved.map((v) => (
                      <li key={v.videoId} className="saved-video">
                        <span className="list-main">
                          <a className="video-link" href={youtubeUrl(v.videoId)} target="_blank" rel="noopener noreferrer">{v.title}</a>
                          <span className="list-sub">{v.channelTitle}</span>
                        </span>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleVideo(v.videoId, 'remove')} disabled={videoBusyId === v.videoId}>Remove</button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              <section>
                <h3 className="video-heading">Suggested on YouTube</h3>
                {videoData.searchError ? (
                  <Notice type="warning">{videoData.searchError}</Notice>
                ) : !videoData.configured ? (
                  <p className="muted small">Suggestions are off on this server. Add a YouTube Data API key as YOUTUBE_API_KEY in backend/.env to turn them on.</p>
                ) : videoData.videos.length === 0 ? (
                  <p className="muted small">YouTube found no videos for this topic.</p>
                ) : (
                  <ul className="video-grid">
                    {videoData.videos.map((v) => {
                      const saved = videoData.saved.some((s) => s.videoId === v.videoId)
                      return (
                        <li key={v.videoId} className="video-card">
                          <a href={youtubeUrl(v.videoId)} target="_blank" rel="noopener noreferrer" className="video-thumb" tabIndex={-1} aria-hidden="true">
                            {v.thumbnailUrl && <img src={v.thumbnailUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />}
                          </a>
                          <a className="video-link" href={youtubeUrl(v.videoId)} target="_blank" rel="noopener noreferrer">{v.title}</a>
                          <span className="list-sub">{v.channelTitle}</span>
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleVideo(v.videoId, 'save')} disabled={saved || videoBusyId === v.videoId}>
                            {saved ? 'Saved' : 'Save'}
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </section>
            </>
          )}
        </Modal>
      )}

      {historyTopic && (
        <Modal
          onClose={() => setHistoryTopic(null)}
          title="Readiness history"
          subtitle={`${historyTopic.topicName} · ${historyTopic.courseName}`}
          labelId="historyTitle"
          footer={<button type="button" className="btn btn-secondary" onClick={() => setHistoryTopic(null)}>Close</button>}
        >
          {historyError ? (
            <Notice>{historyError}</Notice>
          ) : history === null ? (
            <p className="muted"><Spinner /> Loading history</p>
          ) : history.length === 0 ? (
            <p className="muted">No changes recorded yet. Every change to confidence or readiness is recorded from now on.</p>
          ) : (
            <ol className="history">
              {[...history].reverse().map((h, i, list) => {
                const before = list[i + 1]
                return (
                  <li key={h.recordedAt + i} className="history-row">
                    <span className="history-when num">{formatTimestamp(h.recordedAt)}</span>
                    <span className="history-what">
                      <Readiness status={h.readinessStatus} />
                      <span className={before && before.confidence !== h.confidence ? 'history-conf changed' : 'history-conf'}>
                        Confidence {h.confidence ? h.confidence.toLowerCase() : 'not set'}
                      </span>
                    </span>
                  </li>
                )
              })}
            </ol>
          )}
        </Modal>
      )}

      {topicToDelete && (
        <Modal
          open={deleteTopicModalOpen}
          busy={deleteTopicSubmitting}
          onClose={() => setDeleteTopicModalOpen(false)}
          title="Delete topic"
          labelId="deleteTopicTitle"
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setDeleteTopicModalOpen(false)} disabled={deleteTopicSubmitting}>Cancel</button>
              <button type="button" className="btn btn-danger" onClick={handleConfirmDeleteTopic} disabled={deleteTopicSubmitting}>
                {deleteTopicSubmitting ? <><Spinner /> Deleting</> : 'Delete topic'}
              </button>
            </>
          }
        >
          <p className="confirm-text">
            <strong>{topicToDelete.topicName}</strong> will be removed from {activeCourseForTopic?.courseName}. This cannot be undone.
          </p>
        </Modal>
      )}

      {checkTopic && (
        <QuickCheck key={checkTopic.id} topic={checkTopic} onClose={() => setCheckTopic(null)} onSave={handleSaveCheck} />
      )}

      {focusSession && (
        <FocusSession
          key={`${focusSession.date}-${focusSession.topicId}`}
          session={focusSession}
          done={isSessionDone(focusSession.date, focusSession.topicId)}
          onClose={() => setFocusSession(null)}
          onToggleDone={() => toggleSessionDone(focusSession.date, focusSession.topicId)}
          onReview={() => {
            setFocusSession(null)
            if (focusRef) handleOpenEditTopicModal(focusRef.course, focusRef.topic)
          }}
        />
      )}
    </>
  )

  // ---------------------------------------------------------------------------
  // App shell (signed in)
  // ---------------------------------------------------------------------------
  if (view === 'home' && currentUser) {
    const tabs = [
      { id: 'overview', label: 'Overview', icon: 'home' },
      { id: 'priorities', label: 'Priorities', icon: 'listOrdered', count: highPriorityCount },
      { id: 'plan', label: 'Study plan', short: 'Plan', icon: 'calendar' },
      { id: 'courses', label: 'Courses', icon: 'book' },
      { id: 'resources', label: 'Resources', icon: 'library' },
      { id: 'attention', label: 'Attention', icon: 'flag', count: topicsNeedingAttention },
    ]
    const currentPage =
      page === 'course' && !activeCourse ? 'courses'
        : page === 'system' && !isAdmin ? 'overview'
          : page
    const isCurrent = (id) => currentPage === id || (id === 'courses' && currentPage === 'course')
    const mobileTabs = [tabs[0], tabs[2], null, tabs[1], tabs[3]]

    const nextToday = todaySessions.find((s) => !isSessionDone(todayIso(), s.topicId)) || null
    const topRanked = (priorities || []).map((p) => findTopic(p.courseId, p.id)).find(Boolean) || null

    return (
      <div className="app">
        <a className="skip-link" href="#main">Skip to content</a>
        <header className="appbar">
          <div className="appbar-inner">
            <button type="button" className="brand-btn" onClick={() => go('overview')} aria-label="StudyWise, go to overview">
              <Wordmark />
            </button>

            <nav className="tabs" aria-label="Main">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={isCurrent(t.id) ? 'tab active' : 'tab'}
                  aria-current={isCurrent(t.id) ? 'page' : undefined}
                  onClick={() => go(t.id)}
                >
                  {t.label}
                  {t.count > 0 && <span className="tab-count num" aria-label={`, ${t.count}`}>{t.count}</span>}
                </button>
              ))}
            </nav>

            <div className="appbar-end">
              <ThemeToggle theme={theme} onToggle={toggleTheme} />
              <div className="menu-wrap" ref={accountMenuRef}>
                <button
                  type="button"
                  className="account-btn"
                  aria-haspopup="menu"
                  aria-expanded={accountMenuOpen}
                  aria-controls="accountMenu"
                  onClick={() => setAccountMenuOpen(!accountMenuOpen)}
                >
                  <Avatar name={currentUser.fullName} />
                  <span className="sr-only">Account menu for {currentUser.fullName}</span>
                  <Icon name="chevronDown" size={14} />
                </button>
                {accountMenuOpen && (
                  <div className="menu" id="accountMenu" role="menu" aria-label="Account">
                    <div className="menu-head">
                      <span className="menu-name">{currentUser.fullName}</span>
                      <span className="menu-sub">{currentUser.email}</span>
                    </div>
                    <button type="button" role="menuitem" className="menu-item" onClick={openProfile} autoFocus><Icon name="user" /> Profile and settings</button>
                    <button type="button" role="menuitem" className="menu-item only-small" onClick={() => go('resources')}><Icon name="library" /> Resources</button>
                    <button type="button" role="menuitem" className="menu-item only-small" onClick={() => go('attention')}><Icon name="flag" /> Needs attention</button>
                    {isAdmin && <button type="button" role="menuitem" className="menu-item" onClick={openSystem}><Icon name="activity" /> System status</button>}
                    <button type="button" role="menuitem" className="menu-item danger" onClick={handleLogout}><Icon name="logout" /> Sign out</button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        <main id="main" className="page" key={currentPage + (activeCourseId || '')} tabIndex={-1}>
          {currentPage === 'overview' && renderOverview()}
          {currentPage === 'courses' && renderCourses()}
          {currentPage === 'course' && renderCourseDetail()}
          {currentPage === 'priorities' && renderPriorities()}
          {currentPage === 'plan' && renderPlan()}
          {currentPage === 'resources' && renderResources()}
          {currentPage === 'attention' && renderAttention()}
          {currentPage === 'profile' && renderProfile()}
          {currentPage === 'system' && renderSystem()}
        </main>

        <nav className="tabbar" aria-label="Main">
          {mobileTabs.map((t) => t ? (
            <button key={t.id} type="button" className={isCurrent(t.id) ? 'tabbar-item active' : 'tabbar-item'} aria-current={isCurrent(t.id) ? 'page' : undefined} onClick={() => go(t.id)}>
              <Icon name={t.icon} size={20} />
              <span>{t.short || t.label}</span>
            </button>
          ) : (
            <div key="fab" className="fab-wrap" ref={quickActionsRef}>
              <button type="button" className="fab" aria-haspopup="menu" aria-expanded={quickActionsOpen} aria-controls="quickActions" aria-label="Quick actions" onClick={() => setQuickActionsOpen(!quickActionsOpen)}>
                <Icon name={quickActionsOpen ? 'close' : 'plus'} size={22} />
              </button>
              {quickActionsOpen && (
                <div className="menu sheet" id="quickActions" role="menu" aria-label="Quick actions">
                  <button type="button" role="menuitem" className="menu-item" autoFocus onClick={() => { setQuickActionsOpen(false); handleOpenAddCourseModal() }}><Icon name="book" /> Add course</button>
                  {activeCourse && currentPage === 'course' && (
                    <button type="button" role="menuitem" className="menu-item" onClick={() => { setQuickActionsOpen(false); handleOpenAddTopicModal(activeCourse) }}><Icon name="plus" /> Add topic to {activeCourse.courseCode || activeCourse.courseName}</button>
                  )}
                  <button type="button" role="menuitem" className="menu-item" disabled={!nextToday} onClick={() => startFocus(nextToday)}><Icon name="play" /> {nextToday ? `Focus on ${nextToday.topicName}` : 'No session left today'}</button>
                  <button type="button" role="menuitem" className="menu-item" disabled={!topRanked} onClick={() => startCheck(topRanked.course, topRanked.topic)}><Icon name="quiz" /> {topRanked ? `Quick check: ${topRanked.topic.topicName}` : 'Quick check needs a topic'}</button>
                </div>
              )}
            </div>
          ))}
        </nav>

        {alertBanner && (
          <div className={`toast toast-${alertBanner.type}`} role="status">
            <Icon name={alertBanner.type === 'error' ? 'alert' : 'check'} />
            <span>{alertBanner.message}</span>
            <button type="button" className="icon-btn sm" onClick={() => setAlertBanner(null)} aria-label="Dismiss">
              <Icon name="close" size={14} />
            </button>
          </div>
        )}

        {renderModals()}
      </div>
    )
  }

  // ---------------------------------------------------------------------------
  // Signed-out screens
  // ---------------------------------------------------------------------------
  const passwordField = ({ id, label, value, onChange, show, onToggleShow, placeholder, autoComplete, describedBy, autoFocus, extra }) => (
    <div className="field">
      {extra || <label htmlFor={id}>{label}</label>}
      <div className="input-wrap">
        <input
          id={id}
          type={show ? 'text' : 'password'}
          className="input"
          placeholder={placeholder}
          value={value}
          onChange={onChange}
          maxLength={LIMITS.passwordMax}
          autoComplete={autoComplete}
          aria-describedby={describedBy}
          autoFocus={autoFocus}
          required
        />
        <button type="button" className="input-btn" onClick={onToggleShow} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show}>
          <Icon name={show ? 'eyeOff' : 'eye'} />
        </button>
      </div>
    </div>
  )

  const switchTo = (nextView) => {
    setRegError('')
    setLoginError('')
    setForgotError('')
    setCodeError('')
    setCodeNotice('')
    setResetFormError('')
    setView(nextView)
    window.scrollTo(0, 0)
  }
  const renderAuthForm = () => {
    if (view === 'register') {
      return (
        <>
          <div className="auth-head">
            <h1 className="auth-title">Create your account</h1>
            <p className="auth-sub">Set up your courses and start tracking how ready you are for each topic.</p>
          </div>
          {regError && <Notice>{regError}</Notice>}
          <form onSubmit={handleRegister} className="form" noValidate>
            <div className="field">
              <label htmlFor="fullName">Full name</label>
              <input id="fullName" maxLength={LIMITS.nameMax} autoComplete="name" type="text" className="input" placeholder="Ayesha Khan" value={regFullName} onChange={(e) => setRegFullName(e.target.value)} required />
            </div>
            <div className="field">
              <label htmlFor="regEmail">Email</label>
              <input id="regEmail" maxLength={LIMITS.emailMax} autoComplete="email" inputMode="email" type="email" className="input" placeholder="you@university.edu" value={regEmail} onChange={(e) => setRegEmail(e.target.value)} required />
            </div>
            <div className="field">
              <label htmlFor="academicProgram">Degree program</label>
              <select id="academicProgram" className="input" value={regProgramSelect} onChange={(e) => setRegProgramSelect(e.target.value)}>
                {ACADEMIC_PROGRAMS.map((prog) => (
                  <option key={prog} value={prog}>{prog === 'Other' ? 'Other, enter manually' : prog}</option>
                ))}
              </select>
            </div>
            {regProgramSelect === 'Other' && (
              <div className="field">
                <label htmlFor="customProgram">Program name</label>
                <input id="customProgram" maxLength={LIMITS.programMax} autoComplete="off" type="text" className="input" placeholder="BS Biomedical Sciences" value={regCustomProgram} onChange={(e) => setRegCustomProgram(e.target.value)} required />
              </div>
            )}
            {passwordField({
              id: 'regPassword', label: 'Password', value: regPassword,
              onChange: (e) => setRegPassword(e.target.value),
              show: showRegPassword, onToggleShow: () => setShowRegPassword(!showRegPassword),
              placeholder: 'Create a password', autoComplete: 'new-password', describedBy: 'regPasswordRules',
            })}
            {passwordField({
              id: 'confirmPassword', label: 'Confirm password', value: regConfirmPassword,
              onChange: (e) => setRegConfirmPassword(e.target.value),
              show: showConfirmPassword, onToggleShow: () => setShowConfirmPassword(!showConfirmPassword),
              placeholder: 'Repeat the password', autoComplete: 'new-password',
            })}
            <PasswordChecklist id="regPasswordRules" password={regPassword} confirm={regConfirmPassword} email={regEmail} fullName={regFullName} />
            <button type="submit" className="btn btn-forest btn-block btn-lg" disabled={regSubmitting}>
              {regSubmitting ? <><Spinner /> Sending code</> : 'Create account'}
            </button>
          </form>
          <p className="auth-switch">
            Already registered? <button type="button" className="link" onClick={() => { setLoginSuccessMessage(''); switchTo('login') }}>Sign in</button>
          </p>
        </>
      )
    }

    if (view === 'forgot-password') {
      return (
        <>
          <div className="auth-head">
            <h1 className="auth-title">Reset your password</h1>
            <p className="auth-sub">Enter the email you registered with and we will send you a 6-digit code.</p>
          </div>
          {forgotError && <Notice>{forgotError}</Notice>}
          <form onSubmit={handleForgotPassword} className="form" noValidate>
            <div className="field">
              <label htmlFor="forgotEmail">Email</label>
              <input id="forgotEmail" maxLength={LIMITS.emailMax} autoComplete="email" inputMode="email" type="email" className="input" placeholder="you@university.edu" value={forgotEmail} onChange={(e) => setForgotEmail(e.target.value)} required autoFocus />
            </div>
            <button type="submit" className="btn btn-forest btn-block btn-lg" disabled={forgotSubmitting}>
              {forgotSubmitting ? <><Spinner /> Sending code</> : 'Send code'}
            </button>
          </form>
          <p className="auth-switch">
            <button type="button" className="link" onClick={() => switchTo('login')}>Back to sign in</button>
          </p>
        </>
      )
    }

    if (view === 'verify-email' || view === 'reset-code') {
      const isSignup = view === 'verify-email'
      const resendIn = Math.max(0, Math.ceil((resendAt - now) / 1000))
      return (
        <>
          <div className="auth-head">
            <h1 className="auth-title">{isSignup ? 'Verify your email' : 'Enter your reset code'}</h1>
            <p className="auth-sub">
              {isSignup ? 'We sent a 6-digit code to ' : 'If an account uses '}
              <span className="auth-email">{codeEmail}</span>
              {isSignup ? '. ' : ', we sent it a 6-digit code. '}
              It expires in 10 minutes.
            </p>
          </div>
          {codeNotice && <Notice type="success">{codeNotice}</Notice>}
          {codeError && <Notice>{codeError}</Notice>}
          <form onSubmit={handleVerifyCode} className="form" noValidate>
            <div className="field">
              <label htmlFor="emailCode">{isSignup ? 'Verification code' : 'Reset code'}</label>
              <input
                id="emailCode"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                className="input code-input"
                placeholder="000000"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                aria-describedby="codeHint"
                autoFocus
                required
              />
              <p id="codeHint" className="hint">No email after a minute? Check your spam folder.</p>
            </div>
            <button type="submit" className="btn btn-forest btn-block btn-lg" disabled={codeSubmitting || codeInput.length !== 6}>
              {codeSubmitting ? <><Spinner /> Checking code</> : isSignup ? 'Verify and create account' : 'Continue'}
            </button>
          </form>
          <p className="auth-switch">
            {resendIn > 0 ? (
              <span className="num">Resend code in {resendIn}s</span>
            ) : (
              <button type="button" className="link" onClick={handleResendCode} disabled={resending}>
                {resending ? 'Sending' : 'Resend code'}
              </button>
            )}
            <span className="muted" aria-hidden="true"> · </span>
            <button type="button" className="link" onClick={() => switchTo(isSignup ? 'register' : 'forgot-password')}>
              Use a different email
            </button>
          </p>
        </>
      )
    }

    if (view === 'reset-password') {
      return (
        <>
          <div className="auth-head">
            <h1 className="auth-title">Choose a new password</h1>
            <p className="auth-sub">For <span className="auth-email">{codeEmail}</span>. Every device signed in to this account will be signed out.</p>
          </div>
          {resetFormError && <Notice>{resetFormError}</Notice>}
          <form onSubmit={handleResetPasswordSubmit} className="form" noValidate>
            {passwordField({
              id: 'resetPassword', label: 'New password', value: resetPassword,
              onChange: (e) => setResetPassword(e.target.value),
              show: showResetPassword, onToggleShow: () => setShowResetPassword(!showResetPassword),
              placeholder: 'Create a password', autoComplete: 'new-password', describedBy: 'resetPasswordRules', autoFocus: true,
            })}
            {passwordField({
              id: 'resetConfirmPassword', label: 'Confirm new password', value: resetConfirmPassword,
              onChange: (e) => setResetConfirmPassword(e.target.value),
              show: showResetConfirmPassword, onToggleShow: () => setShowResetConfirmPassword(!showResetConfirmPassword),
              placeholder: 'Repeat the password', autoComplete: 'new-password',
            })}
            <PasswordChecklist id="resetPasswordRules" password={resetPassword} confirm={resetConfirmPassword} email={codeEmail} />
            <button type="submit" className="btn btn-forest btn-block btn-lg" disabled={resetSubmitting}>
              {resetSubmitting ? <><Spinner /> Updating password</> : 'Update password'}
            </button>
          </form>
          <p className="auth-switch">
            <button type="button" className="link" onClick={() => switchTo('forgot-password')}>Start again</button>
          </p>
        </>
      )
    }

    return (
      <>
        <div className="auth-head">
          <h1 className="auth-title">Welcome back</h1>
          <p className="auth-sub">Your plan for today is ready. Sign in to pick up where you left off.</p>
        </div>
        {loginSuccessMessage && <Notice type="success">{loginSuccessMessage}</Notice>}
        {loginError && <Notice>{loginError}</Notice>}
        <form onSubmit={handleLogin} className="form" noValidate>
          <div className="field">
            <label htmlFor="loginEmail">Email</label>
            <input id="loginEmail" maxLength={LIMITS.emailMax} autoComplete="email" inputMode="email" type="email" className="input" placeholder="you@university.edu" value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} required />
          </div>
          {passwordField({
            id: 'loginPassword', value: loginPassword,
            onChange: (e) => setLoginPassword(e.target.value),
            show: showLoginPassword, onToggleShow: () => setShowLoginPassword(!showLoginPassword),
            placeholder: 'Your password', autoComplete: 'current-password',
            extra: (
              <div className="label-row">
                <label htmlFor="loginPassword">Password</label>
                <button type="button" className="link small" onClick={() => { setForgotEmail(loginEmail); switchTo('forgot-password') }}>
                  Forgot password
                </button>
              </div>
            ),
          })}
          <button type="submit" className="btn btn-forest btn-block btn-lg" disabled={loginSubmitting}>
            {loginSubmitting ? <><Spinner /> Signing in</> : 'Sign in'}
          </button>
        </form>
        <p className="auth-switch">
          New to StudyWise? <button type="button" className="link" onClick={() => switchTo('register')}>Create an account</button>
        </p>
      </>
    )
  }

  // Example sessions shown on the landing page (clearly labelled as an example)
  const exampleSessions = [
    { id: 1, topicName: 'Deadlocks', courseName: 'Operating Systems', hours: 1 },
    { id: 2, topicName: 'Normalization', courseName: 'Database Systems', hours: 1 },
    { id: 3, topicName: 'Informed search', courseName: 'Artificial Intelligence', hours: 0.5 },
  ]

  const auroraStops = theme === 'dark' ? ['#1f4331', '#3f8a63', '#1f4331'] : ['#2d5a44', '#7fbf95', '#2d5a44']

  if (view === 'landing') {
    return (
      <div className="landing">
        <header className="landing-bar">
          <Wordmark />
          <div className="landing-actions">
            <ThemeToggle theme={theme} onToggle={toggleTheme} />
            <button type="button" className="btn btn-ghost" onClick={() => switchTo('login')}>Sign in</button>
            <button type="button" className="btn btn-forest" onClick={() => switchTo('register')}>Get started</button>
          </div>
        </header>

        <main className="landing-main">
          <section className="landing-hero">
            <div className="landing-copy">
              <span className="pill pill-forest">Free for university students</span>
              <BlurText text="Know what to study before every exam" className="landing-title" />
              <p className="landing-sub reveal" style={{ '--delay': '420ms' }}>
                Tell StudyWise your courses and exam dates. It tells you what to study today, and why.
              </p>
              <div className="landing-cta reveal" style={{ '--delay': '560ms' }}>
                <Magnet padding={50} magnetStrength={4}>
                  <button type="button" className="btn btn-forest btn-lg" onClick={() => switchTo('register')}>Create a free account</button>
                </Magnet>
                <button type="button" className="btn btn-ghost btn-lg" onClick={() => document.getElementById('how')?.scrollIntoView({ behavior: 'smooth' })}>
                  See how it works
                </button>
              </div>
            </div>

            <figure className="hero-card landing-preview reveal-card" style={{ '--delay': '300ms' }}>
              <span className="hero-rings" aria-hidden="true" />
              <figcaption className="sr-only">Example of a day in StudyWise</figcaption>
              <p className="hero-eyebrow">Example · Today · 3 sessions · 2.5 h</p>
              <p className="hero-title">Start with Deadlocks</p>
              <ul className="session-list hero-list" aria-hidden="true">
                {exampleSessions.map((s, i) => (
                  <li key={s.id} className="session reveal" style={{ '--delay': `${600 + i * 120}ms` }}>
                    <div className="session-card">
                      <span className="tick-btn" />
                      <span className="session-main">
                        <span className="session-title">{s.topicName}</span>
                        <span className="session-sub">{s.courseName}</span>
                      </span>
                      <span className="session-hours num">{s.hours} h</span>
                    </div>
                  </li>
                ))}
              </ul>
            </figure>
          </section>

          <section className="features" id="how" aria-label="How StudyWise works">
            {[
              { icon: 'listOrdered', title: 'Ranked', text: 'Every topic gets a priority from its exam date, importance, readiness and confidence. You can see why.' },
              { icon: 'calendar', title: 'Planned', text: 'Sessions are fitted to the hours you have each day, so every topic is covered before its exam.' },
              { icon: 'quiz', title: 'Checked', text: 'A one-minute quick check tells you how ready you are, and keeps a history for every topic.' },
            ].map((f, i) => (
              <SpotlightCard key={f.title} className="card feature reveal" style={{ '--delay': `${700 + i * 100}ms` }}>
                <span className="feature-icon" aria-hidden="true"><Icon name={f.icon} size={20} /></span>
                <h2 className="card-title">{f.title}</h2>
                <p className="muted">{f.text}</p>
              </SpotlightCard>
            ))}
          </section>
        </main>

        <footer className="landing-foot muted small">StudyWise · coursework and topic readiness for university students</footer>
      </div>
    )
  }

  return (
    <div className="auth">
      <section className="auth-aside" aria-hidden="true">
        <Aurora colorStops={auroraStops} amplitude={0.9} blend={0.6} speed={0.6} className="auth-aurora" />
        <span className="hero-rings" />
        <div className="auth-aside-top">
          <Wordmark light />
        </div>
        <div className="auth-aside-body">
          <p className="auth-aside-title">Small steps every day</p>
          <p className="auth-aside-sub">One focused plan for each day, built from your exam dates and how ready you feel.</p>
        </div>
        <ul className="auth-points">
          <li><Icon name="check" size={14} /> Know what to study first</li>
          <li><Icon name="check" size={14} /> Sessions that fit your hours</li>
          <li><Icon name="check" size={14} /> Track readiness for every topic</li>
        </ul>
      </section>

      <section className="auth-pane">
        <header className="auth-bar">
          <button type="button" className="brand-btn" onClick={() => switchTo('landing')} aria-label="StudyWise home">
            <Wordmark />
          </button>
          <ThemeToggle theme={theme} onToggle={toggleTheme} />
        </header>
        <main className="auth-body">
          {/* Keyed by view so the entrance plays again when switching forms */}
          <div className="auth-card" key={view}>{renderAuthForm()}</div>
        </main>
        <footer className="auth-foot muted small">StudyWise · coursework and topic readiness for university students</footer>
      </section>
    </div>
  )
}

export default App
