// Shared presentational pieces for the StudyWise interface.
import { passwordChecks, passwordStrength } from './validation'
import { readinessMeta, readinessCounts } from './readiness'

// Lucide icon paths (https://lucide.dev, ISC licence), drawn at one size and stroke
const ICONS = {
  overview: <><rect x="3" y="3" width="7" height="9" rx="1" /><rect x="14" y="3" width="7" height="5" rx="1" /><rect x="14" y="12" width="7" height="9" rx="1" /><rect x="3" y="16" width="7" height="5" rx="1" /></>,
  book: <><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" /></>,
  flag: <><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" /><line x1="4" x2="4" y1="22" y2="15" /></>,
  activity: <><path d="M22 12h-4l-3 9L9 3l-3 9H2" /></>,
  listOrdered: <><path d="M10 12h11" /><path d="M10 18h11" /><path d="M10 6h11" /><path d="M4 10h2" /><path d="M4 6h1v4" /><path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1" /></>,
  history: <><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" /><path d="M12 7v5l4 2" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M20 21a8 8 0 0 0-16 0" /></>,
  calendar: <><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4" /><path d="M8 2v4" /><path d="M3 10h18" /></>,
  video: <><path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5" /><rect x="2" y="6" width="14" height="12" rx="2" /></>,
  plus: <><path d="M5 12h14" /><path d="M12 5v14" /></>,
  pencil: <><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" /><path d="m15 5 4 4" /></>,
  trash: <><path d="M3 6h18" /><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" /><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" /></>,
  close: <><path d="M18 6 6 18" /><path d="m6 6 12 12" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2" /><path d="M12 20v2" /><path d="m4.93 4.93 1.41 1.41" /><path d="m17.66 17.66 1.41 1.41" /><path d="M2 12h2" /><path d="M20 12h2" /><path d="m6.34 17.66-1.41 1.41" /><path d="m19.07 4.93-1.41 1.41" /></>,
  moon: <><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" /></>,
  logout: <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" x2="9" y1="12" y2="12" /></>,
  menu: <><line x1="4" x2="20" y1="6" y2="6" /><line x1="4" x2="20" y1="12" y2="12" /><line x1="4" x2="20" y1="18" y2="18" /></>,
  eye: <><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></>,
  eyeOff: <><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" /><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" /><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" /><line x1="2" x2="22" y1="2" y2="22" /></>,
  alert: <><circle cx="12" cy="12" r="10" /><line x1="12" x2="12" y1="8" y2="12" /><line x1="12" x2="12.01" y1="16" y2="16" /></>,
  check: <><path d="M20 6 9 17l-5-5" /></>,
  chevronRight: <><path d="m9 18 6-6-6-6" /></>,
  chevronLeft: <><path d="m15 18-6-6 6-6" /></>,
}

export function Icon({ name, size = 16 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="icon"
    >
      {ICONS[name]}
    </svg>
  )
}

// Flat mark: a ruled index card with one tick, the product's signature detail
export function Wordmark() {
  return (
    <span className="wordmark">
      <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
        <rect x="1.5" y="3.5" width="17" height="13" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <line x1="5" y1="8" x2="15" y2="8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.45" />
        <line x1="5" y1="12" x2="10" y2="12" stroke="var(--accent-ink)" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
      <span>StudyWise</span>
    </span>
  )
}

export function ThemeToggle({ theme, onToggle }) {
  const next = theme === 'dark' ? 'light' : 'dark'
  return (
    <button
      type="button"
      className="icon-btn"
      onClick={onToggle}
      aria-label={`Switch to ${next} theme`}
      title={`Switch to ${next} theme`}
    >
      <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
    </button>
  )
}

export function Readiness({ status }) {
  const meta = readinessMeta(status)
  return (
    <span className="readiness">
      <span className={`dot tone-${meta.tone}`} aria-hidden="true" />
      {meta.short}
    </span>
  )
}

// Signature: confidence as three ruled ticks
export function ConfidenceTicks({ level }) {
  const filled = { Low: 1, Medium: 2, High: 3 }[level] || 0
  return (
    <span className="confidence" title={level ? `${level} confidence` : 'Confidence not set'}>
      <span className="ticks" aria-hidden="true">
        {[1, 2, 3].map((n) => (
          <span key={n} className={n <= filled ? `tick on c-${filled}` : 'tick'} />
        ))}
      </span>
      <span className="confidence-label">{level || 'Not set'}</span>
    </span>
  )
}

// Study priority with its score out of 100, so the ranking can be checked
export function PriorityBadge({ level, score }) {
  return (
    <span className="priority" title={`Priority score ${score} of 100`}>
      <span className={`priority-level priority-${level.toLowerCase()}`}>{level}</span>
      <span className="num muted small">{score}</span>
    </span>
  )
}

// Stacked bar of readiness states for a set of topics
export function ReadinessBar({ topics, size = 'sm' }) {
  const counts = readinessCounts(topics)
  const total = topics.length
  return (
    <div className={`rbar rbar-${size}`} role="img" aria-label={
      total ? counts.filter((c) => c.count).map((c) => `${c.count} ${c.short.toLowerCase()}`).join(', ') : 'No topics yet'
    }>
      {total === 0 ? (
        <span className="rbar-empty" />
      ) : (
        counts.filter((c) => c.count > 0).map((c) => (
          <span key={c.value} className={`rbar-seg tone-${c.tone}`} style={{ flexGrow: c.count }} />
        ))
      )}
    </div>
  )
}

export function Notice({ type = 'error', children }) {
  return (
    <div className={`notice notice-${type}`} role={type === 'error' ? 'alert' : 'status'}>
      <Icon name={type === 'success' ? 'check' : 'alert'} />
      <span>{children}</span>
    </div>
  )
}

export function Spinner() {
  return <span className="spinner" aria-hidden="true" />
}

// Live password requirements checklist with a strength meter
export function PasswordChecklist({ password, confirm, email, fullName, id }) {
  const checks = passwordChecks(password, { email, fullName })
  const strength = passwordStrength(password, { email, fullName })
  const showMatch = confirm !== undefined && confirm.length > 0
  return (
    <div className="pw-checklist" id={id} aria-live="polite">
      {password && (
        <div className="pw-strength">
          <div className="pw-strength-bar">
            {[1, 2, 3, 4].map((n) => (
              <span key={n} className={`pw-seg ${n <= strength.score ? `pw-score-${strength.score}` : ''}`} />
            ))}
          </div>
          <span className="pw-strength-label">{strength.label}</span>
        </div>
      )}
      <ul className="pw-rules">
        {checks.map((c) => (
          <li key={c.label} className={c.met ? 'pw-rule met' : 'pw-rule'}>
            <span className="pw-mark" aria-hidden="true" />
            {c.label}
          </li>
        ))}
        {showMatch && (
          <li className={password === confirm ? 'pw-rule met' : 'pw-rule unmet'}>
            <span className="pw-mark" aria-hidden="true" />
            Passwords match
          </li>
        )}
      </ul>
    </div>
  )
}
