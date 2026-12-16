import { useEffect, useState } from 'react'
import Modal from './Modal'
import { Icon, Ring } from '../ui'

const formatClock = (ms) => {
  const total = Math.max(0, Math.round(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const mm = String(m).padStart(2, '0')
  const ss = String(s).padStart(2, '0')
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

// Focus timer for one planned session. Its length comes from the study plan;
// finishing marks the session done for today, and the student can then
// update the topic's readiness.
export default function FocusSession({ session, done, onClose, onToggleDone, onReview }) {
  const duration = Math.round(session.hours * 60) * 60 * 1000
  const [remaining, setRemaining] = useState(duration)
  const [endsAt, setEndsAt] = useState(null)
  const running = endsAt !== null
  const finished = remaining <= 0

  useEffect(() => {
    if (!running) return undefined
    const id = setInterval(() => {
      const left = endsAt - Date.now()
      setRemaining(Math.max(0, left))
      if (left <= 0) setEndsAt(null)
    }, 250)
    return () => clearInterval(id)
  }, [running, endsAt])

  // Show the countdown in the tab title while it runs
  useEffect(() => {
    if (!running) return undefined
    const original = document.title
    document.title = `${formatClock(remaining)} · ${session.topicName}`
    return () => { document.title = original }
  }, [running, remaining, session.topicName])

  const start = () => setEndsAt(Date.now() + (finished ? duration : remaining))
  const pause = () => {
    setRemaining(Math.max(0, endsAt - Date.now()))
    setEndsAt(null)
  }
  const reset = () => {
    setEndsAt(null)
    setRemaining(duration)
  }

  return (
    <Modal
      onClose={onClose}
      title="Focus session"
      subtitle={`${session.topicName} · ${session.courseName}`}
      labelId="focusTitle"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onReview}>
            Update readiness
          </button>
          <button type="button" className={done ? 'btn btn-secondary' : 'btn btn-primary'} onClick={onToggleDone}>
            <Icon name="check" /> {done ? 'Marked done' : 'Mark as done'}
          </button>
        </>
      }
    >
      <div className="focus">
        <Ring value={duration - remaining} max={duration} size={188} stroke={12} tone={finished ? 'forest' : 'coral'}>
          <span className="focus-clock num" role="timer" aria-live="off">{formatClock(remaining)}</span>
          <span className="focus-caption">{finished ? 'Session complete' : running ? 'Focusing' : `${session.hours} h planned`}</span>
        </Ring>
        <p className="sr-only" aria-live="polite">{finished ? 'Session complete.' : running ? '' : 'Timer paused.'}</p>
        <div className="focus-controls">
          {running ? (
            <button type="button" className="btn btn-forest btn-lg" onClick={pause}>
              <Icon name="pause" /> Pause
            </button>
          ) : (
            <button type="button" className="btn btn-coral btn-lg" onClick={start}>
              <Icon name="play" /> {finished ? 'Start again' : remaining < duration ? 'Resume' : 'Start'}
            </button>
          )}
          <button type="button" className="btn btn-ghost" onClick={reset} disabled={remaining === duration && !running}>
            <Icon name="rotate" /> Reset
          </button>
        </div>
        <p className="hint center">Keep this window open. Short breaks between sessions help the topic stick.</p>
      </div>
    </Modal>
  )
}
