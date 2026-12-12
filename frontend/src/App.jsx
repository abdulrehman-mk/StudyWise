import { useState, useEffect } from 'react'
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
  PasswordChecklist
} from './ui'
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
  // Navigation View: 'login' | 'register' | 'home'
  const [view, setView] = useState('login')

  // Theme: 'light' | 'dark', remembered per browser (index.html applies it before paint)
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')

  // Dashboard navigation: 'overview' | 'priorities' | 'plan' | 'courses' | 'course' | 'attention' | 'profile' | 'system' (admins only)
  const [page, setPage] = useState('overview')
  const [activeCourseId, setActiveCourseId] = useState(null)
  const [navOpen, setNavOpen] = useState(false)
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
  const [showAllPlanDays, setShowAllPlanDays] = useState(false)

  // Videos modal: the topic shown, its suggestions and saved videos (null while loading)
  const [videoTopic, setVideoTopic] = useState(null)
  const [videoData, setVideoData] = useState(null)
  const [videoError, setVideoError] = useState('')
  const [videoBusyId, setVideoBusyId] = useState(null)

  // Readiness history modal: the topic shown, and its records (null while loading)
  const [historyTopic, setHistoryTopic] = useState(null)
  const [history, setHistory] = useState(null)
  const [historyError, setHistoryError] = useState('')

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
    setLoginSuccessMessage('You have signed out.')
    setLoginError('')
    setView('login')
  }

  // Load courses with their topics once a student is signed in
  const userId = currentUser?.id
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

  const renderExamDate = (iso) => {
    if (!iso) return <span className="muted">—</span>
    const days = daysUntil(iso)
    return (
      <span className="exam-date">
        {formatIsoDate(iso, { withYear: false })}
        <span className={days < 0 ? 'muted small' : days <= 14 ? 'exam-soon small' : 'muted small'}>{describeCountdown(days)}</span>
      </span>
    )
  }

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

  const initials = (name) =>
    (name || '')
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0].toUpperCase())
      .join('')

  const go = (nextPage) => {
    setPage(nextPage)
    setNavOpen(false)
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

  const toggleTheme = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))

  const percent = (n, total) => (total ? Math.round((n / total) * 100) : 0)

  if (authLoading) {
    return (
      <div className="boot">
        <Wordmark />
      </div>
    )
  }

  // ---------------------------------------------------------------------------
  // Shared fragments
  // ---------------------------------------------------------------------------
  const renderCourseTable = (list) => (
    <div className="table-wrap">
      <table className="table table-4">
        <thead>
          <tr>
            <th>Course</th>
            <th className="col-code">Code</th>
            <th className="col-exam">Exam</th>
            <th className="col-num">Topics</th>
            <th className="col-bar">Readiness</th>
            <th className="col-go" aria-label="Open" />
          </tr>
        </thead>
        <tbody>
          {list.map((course) => (
            <tr
              key={course.id}
              className="row-link"
              tabIndex={0}
              onClick={() => openCourse(course.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  openCourse(course.id)
                }
              }}
            >
              <td className="cell-strong">{course.courseName}</td>
              <td className="col-code mono muted">{course.courseCode || '—'}</td>
              <td className="col-exam" data-label="Exam">{renderExamDate(course.examDate)}</td>
              <td className="col-num num">{(course.topics || []).length}</td>
              <td className="col-bar"><ReadinessBar topics={course.topics || []} /></td>
              <td className="col-go muted"><Icon name="chevronRight" /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )

  const renderTopicActions = (course, topic) => (
    <div className="row-actions">
      <button type="button" className="icon-btn" onClick={(e) => { e.stopPropagation(); handleOpenVideos(course, topic) }} aria-label={`Videos for ${topic.topicName}`} title="Videos">
        <Icon name="video" />
      </button>
      <button type="button" className="icon-btn" onClick={(e) => { e.stopPropagation(); handleOpenHistory(course, topic) }} aria-label={`Readiness history of ${topic.topicName}`} title="History">
        <Icon name="history" />
      </button>
      <button type="button" className="icon-btn" onClick={(e) => { e.stopPropagation(); handleOpenEditTopicModal(course, topic) }} aria-label={`Edit ${topic.topicName}`} title="Edit">
        <Icon name="pencil" />
      </button>
      <button type="button" className="icon-btn danger" onClick={(e) => { e.stopPropagation(); handleOpenDeleteTopicModal(course, topic) }} aria-label={`Delete ${topic.topicName}`} title="Delete">
        <Icon name="trash" />
      </button>
    </div>
  )

  const renderNoCourses = () => (
    <div className="empty">
      <h3>No courses yet</h3>
      <p>
        Add the courses you are taking this semester. Suggestions are ready for {currentUser.academicProgram}, or you can enter your own.
      </p>
      <button type="button" className="btn btn-primary" onClick={handleOpenAddCourseModal}>
        <Icon name="plus" /> Add course
      </button>
    </div>
  )

  // ---------------------------------------------------------------------------
  // Pages
  // ---------------------------------------------------------------------------
  const renderOverview = () => {
    const distribution = readinessCounts(allTopics)
    return (
      <>
        <header className="page-head">
          <div>
            <p className="eyebrow">{currentUser.academicProgram}</p>
            <h1 className="page-title">Overview</h1>
          </div>
          <button type="button" className="btn btn-primary" onClick={handleOpenAddCourseModal}>
            <Icon name="plus" /> Add course
          </button>
        </header>

        <section className="stats" aria-label="Summary">
          <div className="stat">
            <span className="stat-label">Courses</span>
            <span className="stat-value num">{totalCoursesCount}</span>
            <span className="stat-note">This semester</span>
          </div>
          <div className="stat">
            <span className="stat-label">Topics</span>
            <span className="stat-value num">{totalTopicsCount}</span>
            <span className="stat-note">Across {totalCoursesCount} {totalCoursesCount === 1 ? 'course' : 'courses'}</span>
          </div>
          <div className="stat">
            <span className="stat-label">Need attention</span>
            <span className="stat-value num">{topicsNeedingAttention}</span>
            <span className="stat-note">Low confidence, practice or revision</span>
          </div>
          <div className="stat">
            <span className="stat-label">Confident</span>
            <span className="stat-value num">{confidentTopicsCount}</span>
            <span className="stat-note">High confidence or performing well</span>
          </div>
        </section>

        {coursesLoading && courses.length === 0 ? (
          <div className="panel loading-panel"><Spinner /> Loading your courses</div>
        ) : courses.length === 0 ? (
          renderNoCourses()
        ) : (
          <>
            <section className="panel today-panel">
              <div className="panel-head">
                <h2 className="panel-title">Today's sessions</h2>
                <button type="button" className="link" onClick={() => go('plan')}>Open plan</button>
              </div>
              {planFailed && !plan ? (
                <p className="muted">The plan could not be built. Refresh the page to try again.</p>
              ) : !plan ? (
                <p className="muted"><Spinner /> Building your plan</p>
              ) : todaySessions.length > 0 ? (
                renderSessions(todaySessions)
              ) : plan.warnings.length > 0 && plan.scheduledHours === 0 ? (
                <p className="muted">{plan.warnings[0]}</p>
              ) : (
                <p className="muted">Nothing planned for today. Your next sessions are on the study plan.</p>
              )}
            </section>

            <section className="split split-even">
              <div className="panel">
                <div className="panel-head">
                  <h2 className="panel-title">Upcoming exams</h2>
                  <span className="muted mono small">{upcomingExams.length} scheduled</span>
                </div>
                {upcomingExams.length === 0 ? (
                  <p className="muted">No upcoming exam dates. Add them to your courses so topics can be ranked by urgency.</p>
                ) : (
                  <ul className="mini-list">
                    {upcomingExams.slice(0, 5).map((c) => (
                      <li key={c.id}>
                        <button type="button" className="mini-row" onClick={() => openCourse(c.id)}>
                          <span className="mini-main">
                            <span className="mini-title">{c.courseName}</span>
                            <span className="mini-sub">{formatIsoDate(c.examDate)}</span>
                          </span>
                          <span className={daysUntil(c.examDate) <= 14 ? 'exam-soon small num' : 'muted small num'}>
                            {describeCountdown(daysUntil(c.examDate))}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="panel">
                <div className="panel-head">
                  <h2 className="panel-title">Top priorities</h2>
                  {priorities && priorities.length > 5 && (
                    <button type="button" className="link" onClick={() => go('priorities')}>View all</button>
                  )}
                </div>
                {prioritiesFailed ? (
                  <p className="muted">Priorities could not be loaded. Refresh the page to try again.</p>
                ) : priorities === null ? (
                  <p className="muted"><Spinner /> Ranking topics</p>
                ) : priorities.length === 0 ? (
                  <p className="muted">Add topics to your courses to see what to study first.</p>
                ) : (
                  <ul className="mini-list">
                    {priorities.slice(0, 5).map((t) => (
                      <li key={t.id}>
                        <button type="button" className="mini-row" onClick={() => openCourse(t.courseId)}>
                          <span className="mini-main">
                            <span className="mini-title">{t.topicName}</span>
                            <span className="mini-sub">{t.courseName}</span>
                          </span>
                          <PriorityBadge level={t.priority} score={t.priorityScore} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>

            <section className="split">
              <div className="panel readiness-panel">
                <div className="panel-head">
                  <h2 className="panel-title">Readiness</h2>
                  <span className="muted mono small">{totalTopicsCount} topics</span>
                </div>
                <ReadinessBar topics={allTopics} size="lg" />
                <ul className="legend">
                  {distribution.map((d) => (
                    <li key={d.value} className="legend-row">
                      <span className="legend-name">
                        <span className={`dot tone-${d.tone}`} aria-hidden="true" />
                        {d.short}
                      </span>
                      <span className="legend-track" aria-hidden="true">
                        <span className={`legend-fill tone-${d.tone}`} style={{ width: `${percent(d.count, totalTopicsCount)}%` }} />
                      </span>
                      <span className="legend-count num">{d.count}</span>
                      <span className="legend-pct num muted">{percent(d.count, totalTopicsCount)}%</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="panel">
                <div className="panel-head">
                  <h2 className="panel-title">Needs attention</h2>
                  {attentionTopics.length > 5 && (
                    <button type="button" className="link" onClick={() => go('attention')}>View all</button>
                  )}
                </div>
                {attentionTopics.length === 0 ? (
                  <p className="muted">Nothing flagged. Topics with low confidence or marked for practice or revision show up here.</p>
                ) : (
                  <ul className="mini-list">
                    {attentionTopics.slice(0, 5).map((t) => (
                      <li key={t.id}>
                        <button type="button" className="mini-row" onClick={() => openCourse(t.course.id)}>
                          <span className="mini-main">
                            <span className="mini-title">{t.topicName}</span>
                            <span className="mini-sub">{t.course.courseName}</span>
                          </span>
                          <Readiness status={t.readinessStatus} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>

            <section className="section">
              <div className="section-head">
                <h2 className="section-title">Courses</h2>
                <button type="button" className="link" onClick={() => go('courses')}>Manage courses</button>
              </div>
              {renderCourseTable(courses)}
            </section>
          </>
        )}
      </>
    )
  }

  const renderCourses = () => (
    <>
      <header className="page-head">
        <div>
          <p className="eyebrow">{totalCoursesCount} {totalCoursesCount === 1 ? 'course' : 'courses'} · {totalTopicsCount} topics</p>
          <h1 className="page-title">Courses</h1>
        </div>
        <button type="button" className="btn btn-primary" onClick={handleOpenAddCourseModal}>
          <Icon name="plus" /> Add course
        </button>
      </header>
      {coursesLoading && courses.length === 0 ? (
        <div className="panel loading-panel"><Spinner /> Loading your courses</div>
      ) : courses.length === 0 ? renderNoCourses() : renderCourseTable(courses)}
    </>
  )

  const renderCourseDetail = () => {
    const course = activeCourse
    const topics = course.topics || []
    const distribution = readinessCounts(topics).filter((d) => d.count > 0)
    return (
      <>
        <button type="button" className="back" onClick={() => go('courses')}>
          <Icon name="chevronLeft" /> Courses
        </button>
        <header className="page-head">
          <div>
            <p className="eyebrow mono">{course.courseCode || 'No code'} · {describeExam(course.examDate)}</p>
            <h1 className="page-title">{course.courseName}</h1>
          </div>
          <div className="head-actions">
            <button type="button" className="btn btn-secondary" onClick={() => handleOpenEditCourseModal(course)}>
              <Icon name="pencil" /> Edit
            </button>
            <button type="button" className="btn btn-secondary btn-danger-text" onClick={() => handleOpenDeleteCourseModal(course)}>
              <Icon name="trash" /> Delete
            </button>
            <button type="button" className="btn btn-primary" onClick={() => handleOpenAddTopicModal(course)}>
              <Icon name="plus" /> Add topic
            </button>
          </div>
        </header>

        <section className="panel course-summary">
          <div className="panel-head">
            <h2 className="panel-title">Readiness</h2>
            <span className="muted mono small">{topics.length} {topics.length === 1 ? 'topic' : 'topics'}</span>
          </div>
          <ReadinessBar topics={topics} size="md" />
          {distribution.length > 0 && (
            <ul className="inline-legend">
              {distribution.map((d) => (
                <li key={d.value}>
                  <span className={`dot tone-${d.tone}`} aria-hidden="true" />
                  {d.short} <span className="num muted">{d.count}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="section">
          <div className="section-head">
            <h2 className="section-title">Topics</h2>
          </div>
          {topics.length === 0 ? (
            <div className="empty">
              <h3>No topics in this course yet</h3>
              <p>Add the topics this course covers, then rate your confidence and readiness for each.</p>
              <button type="button" className="btn btn-primary" onClick={() => handleOpenAddTopicModal(course)}>
                <Icon name="plus" /> Add topic
              </button>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Topic</th>
                    <th className="col-imp">Importance</th>
                    <th className="col-conf">Confidence</th>
                    <th className="col-ready">Readiness</th>
                    <th className="col-actions" aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {topics.map((topic) => (
                    <tr key={topic.id}>
                      <td className="cell-strong">{topic.topicName}</td>
                      <td className="col-imp" data-label="Importance">
                        {topic.importance || <span className="muted">Not set</span>}
                      </td>
                      <td className="col-conf"><ConfidenceTicks level={topic.confidence} /></td>
                      <td className="col-ready"><Readiness status={topic.readinessStatus} /></td>
                      <td className="col-actions">{renderTopicActions(course, topic)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </>
    )
  }

  const renderAttention = () => (
    <>
      <header className="page-head">
        <div>
          <p className="eyebrow">Low confidence, or marked for practice or revision</p>
          <h1 className="page-title">Needs attention</h1>
        </div>
      </header>
      {attentionTopics.length === 0 ? (
        <div className="empty">
          <h3>Nothing flagged</h3>
          <p>When you mark a topic as low confidence, or as needing practice or revision, it is listed here.</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Topic</th>
                <th className="col-course">Course</th>
                <th className="col-conf">Confidence</th>
                <th className="col-ready">Readiness</th>
                <th className="col-actions" aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {attentionTopics.map((t) => (
                <tr key={t.id}>
                  <td className="cell-strong">{t.topicName}</td>
                  <td className="col-course">
                    <button type="button" className="link link-quiet" onClick={() => openCourse(t.course.id)}>
                      {t.course.courseName}
                    </button>
                  </td>
                  <td className="col-conf"><ConfidenceTicks level={t.confidence} /></td>
                  <td className="col-ready"><Readiness status={t.readinessStatus} /></td>
                  <td className="col-actions">{renderTopicActions(t.course, t)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )

  const renderPriorities = () => {
    const filterId = Number(priorityCourseFilter)
    const list = (priorities || []).filter((t) => priorityCourseFilter === 'all' || t.courseId === filterId)
    const counts = ['High', 'Medium', 'Low'].map((level) => [level, list.filter((t) => t.priority === level).length])

    let body
    if (prioritiesFailed && !priorities) {
      body = <Notice>Priorities could not be calculated. Check the System status page and try again.</Notice>
    } else if (!priorities) {
      body = <div className="panel loading-panel"><Spinner /> Ranking your topics</div>
    } else if (list.length === 0) {
      body = (
        <div className="empty">
          <h3>No topics to rank yet</h3>
          <p>Add topics to your courses, then set exam dates, importance and readiness to rank them.</p>
          <button type="button" className="btn btn-primary" onClick={() => go('courses')}>Go to courses</button>
        </div>
      )
    } else {
      body = (
        <>
          <ul className="inline-legend priority-summary">
            {counts.map(([level, count]) => (
              <li key={level}>{level} <span className="num muted">{count}</span></li>
            ))}
          </ul>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Topic</th>
                  <th className="col-priority">Priority</th>
                  <th className="col-course">Course</th>
                  <th>Why</th>
                  <th className="col-actions" aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {list.map((t) => {
                  const course = courses.find((c) => c.id === t.courseId)
                  const topic = course?.topics.find((x) => x.id === t.id)
                  return (
                    <tr key={t.id}>
                      <td className="cell-strong">{t.topicName}</td>
                      <td className="col-priority"><PriorityBadge level={t.priority} score={t.priorityScore} /></td>
                      <td className="col-course">
                        <button type="button" className="link link-quiet" onClick={() => openCourse(t.courseId)}>
                          {t.courseName}
                        </button>
                      </td>
                      <td className="col-why">{t.priorityReasons.join(' · ')}</td>
                      <td className="col-actions">{course && topic && renderTopicActions(course, topic)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )
    }

    return (
      <>
        <header className="page-head">
          <div>
            <p className="eyebrow">Ranked by exam date, importance, readiness and confidence</p>
            <h1 className="page-title">Priorities</h1>
          </div>
          {courses.length > 1 && (
            <div className="head-actions">
              <select
                aria-label="Filter by course"
                className="input select-compact"
                value={priorityCourseFilter}
                onChange={(e) => setPriorityCourseFilter(e.target.value)}
              >
                <option value="all">All courses</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>{c.courseName}</option>
                ))}
              </select>
            </div>
          )}
        </header>
        {body}
      </>
    )
  }

  const renderProfile = () => {
    const weeklyTotal = (studyHours || []).reduce((sum, h) => sum + (Number(h) || 0), 0)
    return (
      <>
        <header className="page-head">
          <div>
            <p className="eyebrow">{isAdmin ? 'Administrator' : 'Student'} account</p>
            <h1 className="page-title">Profile</h1>
          </div>
        </header>

        <div className="profile-grid">
          <form className="panel form" onSubmit={handleSaveProfile} noValidate>
            <h2 className="panel-title">Details</h2>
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
            {currentUser.createdAt && (
              <p className="hint">Member since {formatTimestamp(currentUser.createdAt, { withTime: false })}</p>
            )}
            <div>
              <button type="submit" className="btn btn-primary" disabled={profileSaving}>
                {profileSaving ? <><Spinner /> Saving</> : 'Save details'}
              </button>
            </div>
          </form>

          <form className="panel form" onSubmit={handleSaveStudyHours} noValidate>
            <div className="panel-head">
              <h2 className="panel-title">Study hours</h2>
              <span className="muted mono small num">{weeklyTotal} h a week</span>
            </div>
            <p className="hint">How long you can study on each day of a normal week, in whole or half hours.</p>
            {hoursError && <Notice>{hoursError}</Notice>}
            {hoursNotice && <Notice type="success">{hoursNotice}</Notice>}
            {studyHours === null ? (
              <p className="muted"><Spinner /> Loading study hours</p>
            ) : (
              <div className="hours">
                {WEEKDAYS.map((day, i) => (
                  <div key={day} className="hours-row">
                    <label htmlFor={`hours-${i}`}>{day}</label>
                    <span className="hours-input">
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
                      <span className="muted small" aria-hidden="true">h</span>
                    </span>
                  </div>
                ))}
              </div>
            )}
            <div>
              <button type="submit" className="btn btn-primary" disabled={hoursSaving || studyHours === null}>
                {hoursSaving ? <><Spinner /> Saving</> : 'Save study hours'}
              </button>
            </div>
          </form>
        </div>
      </>
    )
  }

  const describeDay = (iso) => {
    const days = daysUntil(iso)
    if (days === 0) return 'Today'
    if (days === 1) return 'Tomorrow'
    return parseIsoDate(iso).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
  }

  const renderSessions = (sessions) => (
    <ul className="mini-list">
      {sessions.map((s) => (
        <li key={s.topicId}>
          <button type="button" className="mini-row" onClick={() => openCourse(s.courseId)}>
            <span className="mini-main">
              <span className="mini-title">{s.topicName}</span>
              <span className="mini-sub">{s.courseName}</span>
            </span>
            <span className="session-meta">
              <span className="num">{s.hours} h</span>
              <PriorityBadge level={s.priority} />
            </span>
          </button>
        </li>
      ))}
    </ul>
  )

  const renderPlan = () => {
    const examsOn = (iso) => courses.filter((c) => c.examDate === iso)
    const shownDays = plan ? (showAllPlanDays ? plan.days : plan.days.slice(0, 14)) : []
    const weekly = plan ? plan.days.slice(0, 7).reduce((sum, d) => sum + d.availableHours, 0) : 0
    const sessionCount = plan ? plan.days.reduce((sum, d) => sum + d.sessions.length, 0) : 0

    let body
    if (planFailed && !plan) {
      body = <Notice>Your study plan could not be built. Refresh the page to try again.</Notice>
    } else if (!plan) {
      body = <div className="panel loading-panel"><Spinner /> Building your plan</div>
    } else if (plan.neededHours === 0) {
      body = (
        <div className="empty">
          <h3>Nothing to plan yet</h3>
          <p>Add topics to your courses and set exam dates, then the plan fills your study hours with them.</p>
          <button type="button" className="btn btn-primary" onClick={() => go('courses')}>Go to courses</button>
        </div>
      )
    } else {
      body = (
        <>
          {plan.warnings.map((w) => <Notice key={w} type="warning">{w}</Notice>)}
          <section className="stats" aria-label="Plan summary">
            <div className="stat">
              <span className="stat-label">Planned</span>
              <span className="stat-value num">{plan.scheduledHours} h</span>
              <span className="stat-note">Of {plan.neededHours} h your topics need</span>
            </div>
            <div className="stat">
              <span className="stat-label">Sessions</span>
              <span className="stat-value num">{sessionCount}</span>
              <span className="stat-note">Up to 1 h per topic a day, 2 h to catch up</span>
            </div>
            <div className="stat">
              <span className="stat-label">Study time</span>
              <span className="stat-value num">{weekly} h</span>
              <span className="stat-note">A week, from your profile</span>
            </div>
            <div className="stat">
              <span className="stat-label">Courses</span>
              <span className="stat-value num">{plan.courses.length}</span>
              <span className="stat-note">With topics to study</span>
            </div>
          </section>

          <ol className="plan-days">
            {shownDays.map((d) => {
              const exams = examsOn(d.date)
              const used = d.sessions.reduce((sum, s) => sum + s.hours, 0)
              return (
                <li key={d.date} className="panel plan-day">
                  <div className="panel-head">
                    <h2 className="panel-title">
                      {describeDay(d.date)}
                      {exams.map((c) => <span key={c.id} className="exam-chip">Exam · {c.courseName}</span>)}
                    </h2>
                    <span className="muted mono small num">{used} of {d.availableHours} h</span>
                  </div>
                  {d.sessions.length > 0 ? renderSessions(d.sessions) : (
                    <p className="muted small">{d.availableHours === 0 ? 'No study time on this day.' : 'Nothing left to plan for this day.'}</p>
                  )}
                </li>
              )
            })}
          </ol>
          {plan.days.length > 14 && (
            <button type="button" className="btn btn-secondary" onClick={() => setShowAllPlanDays(!showAllPlanDays)}>
              {showAllPlanDays ? 'Show the next 14 days' : `Show all ${plan.days.length} days`}
            </button>
          )}
        </>
      )
    }

    return (
      <>
        <header className="page-head">
          <div>
            <p className="eyebrow">{plan ? `${formatIsoDate(plan.start)} to ${formatIsoDate(plan.end)}` : 'Day by day'}</p>
            <h1 className="page-title">Study plan</h1>
          </div>
          <button type="button" className="btn btn-secondary" onClick={openProfile}>
            <Icon name="calendar" /> Study hours
          </button>
        </header>
        {body}
      </>
    )
  }

  const renderSystem = () => (
    <>
      <header className="page-head">
        <div>
          <p className="eyebrow">Administrator</p>
          <h1 className="page-title">System status</h1>
        </div>
      </header>
      {adminTotalsError && <Notice>{adminTotalsError}</Notice>}
      <section className="stats" aria-label="System totals">
        {[
          ['Students', adminTotals?.students, `${adminTotals?.admins ?? '–'} with admin role`],
          ['Courses', adminTotals?.courses, 'Across all accounts'],
          ['Topics', adminTotals?.topics, 'Across all accounts'],
          ['Signed in', adminTotals?.activeSessions, 'Unexpired sessions'],
        ].map(([label, value, note]) => (
          <div key={label} className="stat">
            <span className="stat-label">{label}</span>
            <span className="stat-value num">{value ?? '–'}</span>
            <span className="stat-note">{note}</span>
          </div>
        ))}
      </section>
      <div className="status-list">
        <div className="panel status-item">
          <div className="status-head">
            <div>
              <h2 className="panel-title">Flask API</h2>
              <p className="muted mono small">GET /api/health</p>
            </div>
            <button type="button" className="btn btn-secondary" onClick={testHealth}>Run check</button>
          </div>
          {healthStatus && (
            <>
              <p className={healthStatus.error ? 'status-line bad' : 'status-line ok'}>
                <span className="dot" aria-hidden="true" /> {healthStatus.error ? 'Unreachable' : 'Responding'}
              </p>
              <pre className="code">{JSON.stringify(healthStatus, null, 2)}</pre>
            </>
          )}
        </div>
        <div className="panel status-item">
          <div className="status-head">
            <div>
              <h2 className="panel-title">PostgreSQL database</h2>
              <p className="muted mono small">GET /api/db-check</p>
            </div>
            <button type="button" className="btn btn-secondary" onClick={testDb}>Run check</button>
          </div>
          {dbStatus && (
            <>
              <p className={dbStatus.success ? 'status-line ok' : 'status-line bad'}>
                <span className="dot" aria-hidden="true" /> {dbStatus.success ? 'Connected' : 'Not connected'}
              </p>
              <pre className="code">{JSON.stringify(dbStatus, null, 2)}</pre>
            </>
          )}
        </div>
      </div>
    </>
  )

  // ---------------------------------------------------------------------------
  // Modals
  // ---------------------------------------------------------------------------
  const renderModal = ({ open, busy, onClose, title, subtitle, children, footer, onSubmit, labelId, wide = false }) => {
    if (!open) return null
    const body = (
      <>
        <div className="modal-head">
          <div>
            <h2 className="modal-title" id={labelId}>{title}</h2>
            {subtitle && <p className="modal-sub">{subtitle}</p>}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} disabled={busy} aria-label="Close">
            <Icon name="close" />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        <div className="modal-foot">{footer}</div>
      </>
    )
    return (
      <div className="overlay" onMouseDown={() => !busy && onClose()}>
        <div
          className={wide ? 'modal modal-wide' : 'modal'}
          role="dialog"
          aria-modal="true"
          aria-labelledby={labelId}
          onMouseDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => { if (e.key === 'Escape' && !busy) onClose() }}
        >
          {onSubmit ? <form onSubmit={onSubmit} noValidate>{body}</form> : body}
        </div>
      </div>
    )
  }

  const renderModals = () => (
    <>
      {renderModal({
        open: courseModalOpen,
        busy: courseFormSubmitting,
        onClose: () => setCourseModalOpen(false),
        title: editingCourse ? 'Edit course' : 'Add course',
        labelId: 'courseModalTitle',
        onSubmit: handleSaveCourse,
        children: (
          <>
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
                      onClick={() => {
                        setCourseFormName(sug.name)
                        if (sug.code) setCourseFormCode(sug.code)
                      }}
                    >
                      {sug.name}
                      {sug.code && <span className="mono muted"> {sug.code}</span>}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="field">
              <label htmlFor="courseName">Course name</label>
              <input
                id="courseName"
                maxLength={LIMITS.courseNameMax}
                autoComplete="off"
                type="text"
                className="input"
                placeholder="Data Structures and Algorithms"
                value={courseFormName}
                onChange={(e) => setCourseFormName(e.target.value)}
                autoFocus
                required
              />
            </div>
            <div className="field-row">
              <div className="field">
                <label htmlFor="courseCode">Course code <span className="optional">Optional</span></label>
                <input
                  id="courseCode"
                  maxLength={LIMITS.courseCodeMax}
                  autoComplete="off"
                  type="text"
                  className="input mono upper"
                  placeholder="CS201"
                  value={courseFormCode}
                  onChange={(e) => setCourseFormCode(e.target.value)}
                />
                <p className="hint">For example CS201</p>
              </div>
              <div className="field">
                <label htmlFor="examDate">Exam date <span className="optional">Optional</span></label>
                <input
                  id="examDate"
                  type="date"
                  className="input"
                  min={examDateMin}
                  max={addDaysIso(todayIso(), LIMITS.examDateMaxAheadDays)}
                  value={courseFormExamDate}
                  onChange={(e) => setCourseFormExamDate(e.target.value)}
                />
                <p className="hint">Topics are ranked by how soon it is</p>
              </div>
            </div>
          </>
        ),
        footer: (
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setCourseModalOpen(false)} disabled={courseFormSubmitting}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={courseFormSubmitting}>
              {courseFormSubmitting ? <><Spinner /> Saving</> : editingCourse ? 'Save changes' : 'Add course'}
            </button>
          </>
        ),
      })}

      {activeCourseForTopic && renderModal({
        open: topicModalOpen,
        busy: topicFormSubmitting,
        onClose: () => setTopicModalOpen(false),
        title: editingTopic ? 'Edit topic' : 'Add topic',
        subtitle: activeCourseForTopic.courseName,
        labelId: 'topicModalTitle',
        onSubmit: handleSaveTopic,
        children: (
          <>
            {topicFormError && <Notice>{topicFormError}</Notice>}
            {!editingTopic && topicSuggestions.length > 0 && (
              <div className="suggest">
                <p className="suggest-label">Common topics in this course</p>
                <div className="chips">
                  {topicSuggestions.map((sug, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className={topicFormName === sug ? 'chip active' : 'chip'}
                      onClick={() => setTopicFormName(sug)}
                    >
                      {sug}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="field">
              <label htmlFor="topicName">Topic name</label>
              <input
                id="topicName"
                maxLength={LIMITS.topicNameMax}
                autoComplete="off"
                type="text"
                className="input"
                placeholder="Binary search trees"
                value={topicFormName}
                onChange={(e) => setTopicFormName(e.target.value)}
                autoFocus
                required
              />
            </div>
            <div className="field-row">
              <div className="field">
                <label htmlFor="topicImportance">Importance</label>
                <select id="topicImportance" className="input" value={topicFormImportance} onChange={(e) => setTopicFormImportance(e.target.value)}>
                  {LEVEL_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="topicConfidence">Confidence</label>
                <select id="topicConfidence" className="input" value={topicFormConfidence} onChange={(e) => setTopicFormConfidence(e.target.value)}>
                  {LEVEL_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="field">
              <label htmlFor="topicReadiness">Readiness</label>
              <select id="topicReadiness" className="input" value={topicFormReadiness} onChange={(e) => setTopicFormReadiness(e.target.value)}>
                {READINESS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
          </>
        ),
        footer: (
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setTopicModalOpen(false)} disabled={topicFormSubmitting}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={topicFormSubmitting}>
              {topicFormSubmitting ? <><Spinner /> Saving</> : editingTopic ? 'Save changes' : 'Add topic'}
            </button>
          </>
        ),
      })}

      {courseToDelete && renderModal({
        open: deleteModalOpen,
        busy: deleteSubmitting,
        onClose: () => setDeleteModalOpen(false),
        title: 'Delete course',
        labelId: 'deleteCourseTitle',
        children: (
          <p className="confirm-text">
            <strong>{courseToDelete.courseName}</strong>
            {courseToDelete.courseCode && <span className="mono muted"> {courseToDelete.courseCode}</span>} and its{' '}
            {(courseToDelete.topics || []).length} {(courseToDelete.topics || []).length === 1 ? 'topic' : 'topics'} will be permanently deleted. This cannot be undone.
          </p>
        ),
        footer: (
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setDeleteModalOpen(false)} disabled={deleteSubmitting}>Cancel</button>
            <button type="button" className="btn btn-danger" onClick={handleConfirmDeleteCourse} disabled={deleteSubmitting}>
              {deleteSubmitting ? <><Spinner /> Deleting</> : 'Delete course'}
            </button>
          </>
        ),
      })}

      {videoTopic && renderModal({
        open: true,
        wide: true,
        onClose: () => setVideoTopic(null),
        title: 'Videos',
        subtitle: `${videoTopic.topicName} · ${videoTopic.courseName}`,
        labelId: 'videosTitle',
        children: (
          <>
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
                          <span className="mini-main">
                            <a className="video-link" href={youtubeUrl(v.videoId)} target="_blank" rel="noopener noreferrer">{v.title}</a>
                            <span className="mini-sub">{v.channelTitle}</span>
                          </span>
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleVideo(v.videoId, 'remove')} disabled={videoBusyId === v.videoId}>
                            Remove
                          </button>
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
                            <span className="mini-sub">{v.channelTitle}</span>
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
          </>
        ),
        footer: <button type="button" className="btn btn-secondary" onClick={() => setVideoTopic(null)}>Close</button>,
      })}

      {historyTopic && renderModal({
        open: true,
        onClose: () => setHistoryTopic(null),
        title: 'Readiness history',
        subtitle: `${historyTopic.topicName} · ${historyTopic.courseName}`,
        labelId: 'historyTitle',
        children: historyError ? (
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
        ),
        footer: <button type="button" className="btn btn-secondary" onClick={() => setHistoryTopic(null)}>Close</button>,
      })}

      {topicToDelete && renderModal({
        open: deleteTopicModalOpen,
        busy: deleteTopicSubmitting,
        onClose: () => setDeleteTopicModalOpen(false),
        title: 'Delete topic',
        labelId: 'deleteTopicTitle',
        children: (
          <p className="confirm-text">
            <strong>{topicToDelete.topicName}</strong> will be removed from {activeCourseForTopic?.courseName}. This cannot be undone.
          </p>
        ),
        footer: (
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setDeleteTopicModalOpen(false)} disabled={deleteTopicSubmitting}>Cancel</button>
            <button type="button" className="btn btn-danger" onClick={handleConfirmDeleteTopic} disabled={deleteTopicSubmitting}>
              {deleteTopicSubmitting ? <><Spinner /> Deleting</> : 'Delete topic'}
            </button>
          </>
        ),
      })}
    </>
  )

  // ---------------------------------------------------------------------------
  // App shell (signed in)
  // ---------------------------------------------------------------------------
  if (view === 'home' && currentUser) {
    const navItems = [
      { id: 'overview', label: 'Overview', icon: 'overview' },
      { id: 'priorities', label: 'Priorities', icon: 'listOrdered', count: highPriorityCount },
      { id: 'plan', label: 'Study plan', icon: 'calendar', count: todaySessions.length },
      { id: 'courses', label: 'Courses', icon: 'book', count: totalCoursesCount },
      { id: 'attention', label: 'Needs attention', icon: 'flag', count: topicsNeedingAttention },
      { id: 'profile', label: 'Profile', icon: 'user', open: openProfile },
      ...(isAdmin ? [{ id: 'system', label: 'System status', icon: 'activity', open: openSystem }] : []),
    ]
    const currentPage =
      page === 'course' && !activeCourse ? 'courses'
        : page === 'system' && !isAdmin ? 'overview'
          : page

    return (
      <div className="shell">
        <aside className={navOpen ? 'sidebar open' : 'sidebar'} aria-label="Main navigation">
          <div className="sidebar-brand">
            <Wordmark />
            <button type="button" className="icon-btn only-mobile" onClick={() => setNavOpen(false)} aria-label="Close menu">
              <Icon name="close" />
            </button>
          </div>

          <nav className="nav">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                className={currentPage === item.id || (item.id === 'courses' && currentPage === 'course') ? 'nav-item active' : 'nav-item'}
                aria-current={currentPage === item.id ? 'page' : undefined}
                onClick={() => (item.open ? item.open() : go(item.id))}
              >
                <Icon name={item.icon} />
                <span className="nav-label">{item.label}</span>
                {item.count > 0 && <span className="nav-count num">{item.count}</span>}
              </button>
            ))}
          </nav>

          <div className="nav-section">
            <div className="nav-section-head">
              <span>Your courses</span>
              <button type="button" className="icon-btn sm" onClick={handleOpenAddCourseModal} aria-label="Add course" title="Add course">
                <Icon name="plus" size={14} />
              </button>
            </div>
            {courses.length === 0 ? (
              <p className="nav-empty">No courses yet</p>
            ) : (
              <div className="nav-courses">
                {courses.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={currentPage === 'course' && activeCourseId === c.id ? 'nav-item course active' : 'nav-item course'}
                    onClick={() => openCourse(c.id)}
                    title={c.courseName}
                  >
                    <span className="nav-code mono">{c.courseCode || '—'}</span>
                    <span className="nav-label">{c.courseName}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="sidebar-foot">
            <div className="user">
              <span className="avatar" aria-hidden="true">{initials(currentUser.fullName)}</span>
              <span className="user-text">
                <span className="user-name">{currentUser.fullName}</span>
                <span className="user-meta">{currentUser.email}</span>
              </span>
            </div>
            <div className="foot-actions">
              <ThemeToggle theme={theme} onToggle={toggleTheme} />
              <button type="button" className="icon-btn" onClick={handleLogout} aria-label="Sign out" title="Sign out">
                <Icon name="logout" />
              </button>
            </div>
          </div>
        </aside>
        {navOpen && <div className="scrim" onClick={() => setNavOpen(false)} />}

        <div className="main">
          <div className="topbar">
            <button type="button" className="icon-btn" onClick={() => setNavOpen(true)} aria-label="Open menu">
              <Icon name="menu" />
            </button>
            <Wordmark />
            <ThemeToggle theme={theme} onToggle={toggleTheme} />
          </div>

          <main className="content" key={currentPage + (activeCourseId || '')}>
            {currentPage === 'overview' && renderOverview()}
            {currentPage === 'courses' && renderCourses()}
            {currentPage === 'course' && renderCourseDetail()}
            {currentPage === 'priorities' && renderPriorities()}
            {currentPage === 'plan' && renderPlan()}
            {currentPage === 'attention' && renderAttention()}
            {currentPage === 'profile' && renderProfile()}
            {currentPage === 'system' && renderSystem()}
          </main>
        </div>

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
        <button type="button" className="input-btn" onClick={onToggleShow} aria-label={show ? 'Hide password' : 'Show password'}>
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
            <button type="submit" className="btn btn-primary btn-block" disabled={regSubmitting}>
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
            <button type="submit" className="btn btn-primary btn-block" disabled={forgotSubmitting}>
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
            <button type="submit" className="btn btn-primary btn-block" disabled={codeSubmitting || codeInput.length !== 6}>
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
            <button type="submit" className="btn btn-primary btn-block" disabled={resetSubmitting}>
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
          <h1 className="auth-title">Sign in</h1>
          <p className="auth-sub">Pick up where you left off with your courses and topics.</p>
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
          <button type="submit" className="btn btn-primary btn-block" disabled={loginSubmitting}>
            {loginSubmitting ? <><Spinner /> Signing in</> : 'Sign in'}
          </button>
        </form>
        <p className="auth-switch">
          New to StudyWise? <button type="button" className="link" onClick={() => switchTo('register')}>Create an account</button>
        </p>
      </>
    )
  }

  // Sample data for the product preview on the sign-in screen
  const previewTopics = [
    { id: 1, topicName: 'Entity-relationship modeling', confidence: 'High', readinessStatus: 'Currently Performing Well' },
    { id: 2, topicName: 'Normalization to 3NF and BCNF', confidence: 'Medium', readinessStatus: 'Improving' },
    { id: 3, topicName: 'Transactions and ACID', confidence: 'Low', readinessStatus: 'Needs Practice' },
    { id: 4, topicName: 'Query optimization', confidence: 'Low', readinessStatus: 'Needs Revision' },
    { id: 5, topicName: 'Indexing with B+ trees', confidence: 'Medium', readinessStatus: 'Improving' },
  ]
  const previewSessions = [
    { id: 1, topicName: 'Transactions and ACID', hours: 1, priority: 'High', score: 82 },
    { id: 2, topicName: 'Query optimization', hours: 1, priority: 'High', score: 74 },
    { id: 3, topicName: 'Normalization to 3NF', hours: 0.5, priority: 'Medium', score: 51 },
  ]
  // Entrance delay for the nth element of a staggered sequence
  const delay = (ms) => ({ '--delay': `${ms}ms` })

  return (
    <div className="auth">
      <section className="auth-pane">
        <header className="auth-bar">
          <Wordmark />
          <ThemeToggle theme={theme} onToggle={toggleTheme} />
        </header>
        <div className="auth-body">
          {/* Keyed by view so the entrance plays again when switching forms */}
          <div className="auth-card" key={view}>{renderAuthForm()}</div>
        </div>
        <footer className="auth-foot muted">StudyWise · coursework and topic readiness for university students</footer>
      </section>

      <section className="auth-aside" aria-hidden="true">
        <div className="aside-inner">
          <h2 className="aside-title reveal" style={delay(80)}>See which topics need work before the exam does</h2>
          <p className="aside-sub reveal" style={delay(180)}>
            List your courses, rate each topic, and StudyWise ranks what to study and plans it into your week.
          </p>

          <div className="showcase">
            <div className="preview lift reveal-card" style={delay(300)}>
              <div className="preview-head">
                <div>
                  <p className="mono muted small">CS301</p>
                  <p className="preview-title">Database Systems</p>
                </div>
                <span className="muted mono small">5 topics</span>
              </div>
              <div className="grow-in" style={delay(620)}>
                <ReadinessBar topics={previewTopics} size="md" />
              </div>
              <ul className="preview-list">
                {previewTopics.map((t, i) => (
                  <li key={t.id} className="preview-row reveal" style={delay(700 + i * 70)}>
                    <span className="preview-topic">{t.topicName}</span>
                    <ConfidenceTicks level={t.confidence} />
                    <Readiness status={t.readinessStatus} />
                  </li>
                ))}
              </ul>
            </div>

            <div className="showcase-exam lift reveal-card" style={delay(1000)}>
              <span className="mono muted small">Next exam</span>
              <span className="countdown num">9 <span className="countdown-unit">days</span></span>
              <span className="muted small">Database Systems</span>
            </div>

            <div className="showcase-plan lift reveal-card" style={delay(1150)}>
              <div className="preview-head">
                <p className="preview-title">Today</p>
                <span className="muted mono small">2.5 of 3 h</span>
              </div>
              <ul className="preview-list">
                {previewSessions.map((sess, i) => (
                  <li key={sess.id} className="session-row reveal" style={delay(1400 + i * 90)}>
                    <span className={i === 0 ? 'now-dot live' : 'now-dot'} />
                    <span className="preview-topic">{sess.topicName}</span>
                    <span className="num muted small">{sess.hours} h</span>
                    <PriorityBadge level={sess.priority} score={sess.score} />
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <ul className="aside-points">
            <li className="reveal" style={delay(1700)}><span className="point-key">Ranked</span> Every topic gets a priority you can explain</li>
            <li className="reveal" style={delay(1780)}><span className="point-key">Planned</span> Sessions fitted to your study hours before each exam</li>
            <li className="reveal" style={delay(1860)}><span className="point-key">Tracked</span> Confidence and readiness history for every topic</li>
          </ul>
        </div>
      </section>
    </div>
  )
}

export default App
