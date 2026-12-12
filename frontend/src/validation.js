// Client-side input validation for StudyWise.
// Mirrors backend/validators.py — keep both in sync when changing a rule.
// The backend is the source of truth; these checks exist for fast feedback.

import { daysUntil, parseIsoDate } from './dates'

export const LIMITS = {
  nameMax: 100,
  emailMax: 254,
  passwordMin: 8,
  passwordMax: 128,
  programMax: 100,
  courseNameMax: 150,
  courseCodeMax: 20,
  topicNameMax: 200,
  examDateMaxAheadDays: 730,
  studyHoursDayMax: 16
}

const EMAIL_REGEX =
  /^(?!\.)(?!.*\.\.)[A-Za-z0-9._%+-]+(?<!\.)@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,24}$/
const NAME_REGEX = /^\p{L}+(?:[ '\-.]\p{L}*)*\.?$/u
const COURSE_CODE_REGEX = /^[A-Z0-9]+(?:[ -][A-Z0-9]+)*$/
const FORBIDDEN_TEXT_CHARS = /[<>{}\\`$]/
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u2028-\u202E\u2060-\u206F\uFEFF]/
const PASSWORD_SPECIALS = "!@#$%^&*()_+-=[]{};':\",.<>/?\\|`~"

export const normalizeText = (value) => (value || '').normalize('NFC').replace(/\s+/g, ' ').trim()

const ok = (value) => ({ value, error: null })
const fail = (error) => ({ value: null, error })

// Password rules shown as a live checklist under password fields
export function passwordChecks(password, { email = '', fullName = '' } = {}) {
  const lower = password.toLowerCase()
  const localPart = email.split('@')[0].toLowerCase()
  const nameParts = fullName.toLowerCase().split(/[\s'\-.]+/).filter((p) => p.length >= 3)
  return [
    { label: `${LIMITS.passwordMin}–${LIMITS.passwordMax} characters`, met: password.length >= LIMITS.passwordMin && password.length <= LIMITS.passwordMax },
    { label: 'One lowercase letter', met: /[a-z]/.test(password) },
    { label: 'One uppercase letter', met: /[A-Z]/.test(password) },
    { label: 'One number', met: /\d/.test(password) },
    { label: 'One special character (! @ # $ % …)', met: [...password].some((ch) => PASSWORD_SPECIALS.includes(ch)) },
    { label: 'No spaces', met: password.length > 0 && !/\s/.test(password) && !CONTROL_CHARS.test(password) },
    { label: 'No character repeated 4+ times in a row', met: password.length > 0 && !/(.)\1\1\1/.test(password) },
    {
      label: 'Does not contain your name or email',
      met: password.length > 0 &&
        !(localPart.length >= 3 && lower.includes(localPart)) &&
        !nameParts.some((p) => lower.includes(p))
    }
  ]
}

export function passwordStrength(password, context) {
  const checks = passwordChecks(password, context)
  const met = checks.filter((c) => c.met).length
  if (!password) return { score: 0, label: '' }
  if (met === checks.length) return { score: password.length >= 12 ? 4 : 3, label: password.length >= 12 ? 'Strong' : 'Good' }
  if (met >= checks.length - 2) return { score: 2, label: 'Fair' }
  return { score: 1, label: 'Weak' }
}

export function validateNewPassword(password, confirm, context) {
  if (!password) return fail('Please enter a password.')
  const unmet = passwordChecks(password, context).filter((c) => !c.met)
  if (unmet.length) return fail(`Password needs: ${unmet.map((c) => c.label.toLowerCase()).join(', ')}.`)
  if (password !== confirm) return fail('Passwords do not match. Please re-enter.')
  return ok(password)
}

export function validateFullName(raw) {
  const value = normalizeText(raw)
  if (!value) return fail('Please enter your full name.')
  if (CONTROL_CHARS.test(value)) return fail('Full name contains invalid characters.')
  if (value.length < 2 || value.length > LIMITS.nameMax) return fail(`Full name must be between 2 and ${LIMITS.nameMax} characters.`)
  if (!NAME_REGEX.test(value)) return fail('Full name may only contain letters, spaces, apostrophes, hyphens and periods.')
  if ([...value].filter((ch) => /\p{L}/u.test(ch)).length < 2) return fail('Full name must contain at least 2 letters.')
  return ok(value)
}

export function validateEmail(raw) {
  const value = (raw || '').trim().toLowerCase()
  if (!value) return fail('Please enter your email address.')
  if (value.length > LIMITS.emailMax || !EMAIL_REGEX.test(value) || value.split('@')[0].length > 64) {
    return fail('Please provide a valid email address (e.g., student@university.edu).')
  }
  return ok(value)
}

function validateFreeText(raw, label, min, max, requireLetter = false) {
  const value = normalizeText(raw)
  if (!value) return fail(`${label} is required.`)
  if (CONTROL_CHARS.test(value)) return fail(`${label} contains invalid characters.`)
  if (FORBIDDEN_TEXT_CHARS.test(value)) return fail(`${label} must not contain < > { } \\ \` or $ characters.`)
  if (value.length < min || value.length > max) return fail(`${label} must be between ${min} and ${max} characters.`)
  if (requireLetter && !/\p{L}/u.test(value)) return fail(`${label} must contain at least one letter.`)
  if (!/[\p{L}\p{N}]/u.test(value)) return fail(`${label} must contain letters or numbers.`)
  return ok(value)
}

export const validateAcademicProgram = (raw) => validateFreeText(raw, 'Academic program', 2, LIMITS.programMax, true)
export const validateCourseName = (raw) => validateFreeText(raw, 'Course Name', 2, LIMITS.courseNameMax)
export const validateTopicName = (raw) => validateFreeText(raw, 'Topic Name', 2, LIMITS.topicNameMax)

export function validateCourseCode(raw) {
  const value = normalizeText(raw).toUpperCase()
  if (!value) return ok(null)
  if (value.length < 2 || value.length > LIMITS.courseCodeMax) return fail(`Course Code must be between 2 and ${LIMITS.courseCodeMax} characters.`)
  if (!COURSE_CODE_REGEX.test(value)) return fail('Course Code may only contain letters, numbers, single spaces or hyphens (e.g., CS201 or CS-201).')
  if (!/[A-Z]/.test(value) || !/\d/.test(value)) return fail('Course Code must contain both letters and numbers (e.g., CS201).')
  return ok(value)
}

// The 6-digit code from a verification or reset email; spaces are ignored
export function validateEmailCode(raw) {
  const value = (raw || '').replace(/\s+/g, '')
  if (!value) return fail('Enter the 6-digit code from the email.')
  if (!/^[0-9]{6}$/.test(value)) return fail('The code must be exactly 6 digits.')
  return ok(value)
}

// Optional exam date. `current` is the stored value: an exam that has already
// passed can be kept when the course is edited, but not newly entered.
export function validateExamDate(raw, current = null) {
  const value = (raw || '').trim()
  if (!value) return ok(null)
  if (!parseIsoDate(value)) return fail('Exam date is not a real calendar date.')
  if (value === current) return ok(value)
  const days = daysUntil(value)
  if (days < 0) return fail('Exam date cannot be in the past.')
  if (days > LIMITS.examDateMaxAheadDays) return fail('Exam date must be within the next two years.')
  return ok(value)
}

// Study hours per weekday, Monday first: 0 to 16 in half-hour steps; a blank day counts as 0
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

export function validateStudyHours(rawWeek) {
  const week = []
  for (const [i, raw] of rawWeek.entries()) {
    const text = String(raw ?? '').trim()
    const hours = text === '' ? 0 : Number(text)
    if (!Number.isFinite(hours)) return fail(`${WEEKDAYS[i]}: hours must be a number.`)
    if (hours < 0 || hours > LIMITS.studyHoursDayMax) return fail(`${WEEKDAYS[i]}: hours must be between 0 and ${LIMITS.studyHoursDayMax}.`)
    if (!Number.isInteger(hours * 2)) return fail(`${WEEKDAYS[i]}: use whole or half hours, such as 1.5.`)
    week.push(hours)
  }
  return ok(week)
}

export function validateLoginInput(email, password) {
  if (!email.trim() || !password) return fail('Please enter both email and password.')
  const emailResult = validateEmail(email)
  if (emailResult.error) return emailResult
  if (password.length > LIMITS.passwordMax) return fail('Invalid email or password.')
  return ok(emailResult.value)
}
