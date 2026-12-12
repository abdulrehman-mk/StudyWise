// Calendar dates such as exam dates travel as "YYYY-MM-DD" with no time zone.
// They are always handled as local dates: new Date('2027-01-14') would be read
// as midnight UTC and can display as the previous day.

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const DAY_MS = 86_400_000

const pad = (n) => String(n).padStart(2, '0')

export const toIsoDate = (date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

// Local Date for a "YYYY-MM-DD" string, or null if it is not a real calendar date
export function parseIsoDate(iso) {
  if (!ISO_DATE.test(iso || '')) return null
  const [year, month, day] = iso.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  const isReal = date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
  return isReal ? date : null
}

export const todayIso = () => toIsoDate(new Date())

export function addDaysIso(iso, days) {
  const date = parseIsoDate(iso)
  date.setDate(date.getDate() + days)
  return toIsoDate(date)
}

// Whole days from today until the date (negative once it has passed)
export function daysUntil(iso) {
  const date = parseIsoDate(iso)
  if (!date) return null
  // Rounding absorbs the one-hour shift on daylight-saving days
  return Math.round((date - parseIsoDate(todayIso())) / DAY_MS)
}

export function formatIsoDate(iso, { withYear = true } = {}) {
  const date = parseIsoDate(iso)
  if (!date) return ''
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(withYear && { year: 'numeric' }) })
}

// A stored timestamp (ISO 8601 with offset) in the reader's own time zone
export const formatTimestamp = (iso, { withTime = true } = {}) =>
  new Date(iso).toLocaleString(undefined, withTime ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' })

export function describeCountdown(days) {
  if (days === null) return ''
  if (days === 0) return 'Today'
  if (days === 1) return 'Tomorrow'
  if (days > 1) return `in ${days} days`
  return days === -1 ? 'Yesterday' : `${-days} days ago`
}
