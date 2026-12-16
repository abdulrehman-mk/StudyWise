import { useState } from 'react'
import Modal from './Modal'
import { Icon, Ring, Readiness, Notice, Spinner } from '../ui'

// A one-minute self-assessment for a topic. Five questions about how well the
// student knows it; the score suggests a confidence and readiness, which are
// saved to the topic through the existing topics API (and so appear in its
// readiness history and priorities).
const QUESTIONS = [
  {
    ask: (t) => `Could you explain ${t} to a classmate without your notes?`,
    options: ['Yes, clearly and with examples', 'Mostly, with a few gaps', 'Only the basic idea', 'Not yet'],
  },
  {
    ask: (t) => `If ${t} came up in the exam tomorrow, how would you do?`,
    options: ['I would answer it well', 'I would get most of the marks', 'I would struggle', 'I would leave it blank'],
  },
  {
    ask: (t) => `How many practice questions on ${t} have you solved?`,
    options: ['More than 10', '4 to 10', '1 to 3', 'None yet'],
  },
  {
    ask: (t) => `When did you last study ${t}?`,
    options: ['In the last week', 'In the last month', 'Longer ago than that', 'I have not studied it yet'],
  },
  {
    ask: (t) => `How do you feel about the hardest part of ${t}?`,
    options: ['Comfortable', 'Getting there', 'Unsure', 'Lost'],
  },
]
const POINTS = [1, 2 / 3, 1 / 3, 0]
const LETTERS = ['A', 'B', 'C', 'D']

function assess(answers) {
  const score = answers.reduce((sum, a) => sum + POINTS[a], 0)
  const rounded = Math.round(score * 10) / 10
  // Studied a while ago (question 4, answers B or C) but scoring low means revision, not first practice
  const studiedAWhileAgo = answers[3] === 1 || answers[3] === 2
  let confidence
  let readinessStatus
  if (score >= 4) {
    confidence = 'High'
    readinessStatus = 'Currently Performing Well'
  } else if (score >= 2.5) {
    confidence = 'Medium'
    readinessStatus = 'Improving'
  } else {
    confidence = 'Low'
    readinessStatus = studiedAWhileAgo ? 'Needs Revision' : 'Needs Practice'
  }
  return { score: rounded, confidence, readinessStatus }
}

export default function QuickCheck({ topic, onClose, onSave }) {
  const [step, setStep] = useState(0)
  const [answers, setAnswers] = useState([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

  const done = step >= QUESTIONS.length
  const result = done ? assess(answers) : null
  const name = topic.topicName

  const choose = (value) => {
    const next = [...answers]
    next[step] = value
    setAnswers(next)
  }

  const save = async () => {
    setSaving(true)
    setError('')
    const problem = await onSave({ confidence: result.confidence, readinessStatus: result.readinessStatus })
    setSaving(false)
    if (problem) setError(problem)
    else setSaved(true)
  }

  const restart = () => {
    setStep(0)
    setAnswers([])
    setSaved(false)
    setError('')
  }

  const headline = !result ? '' : result.score >= 4 ? `${name} is in good shape` : result.score >= 2.5 ? `${name} needs some work` : `${name} needs your attention`

  return (
    <Modal onClose={onClose} busy={saving} labelId="checkTitle" bare>
      <div className="check">
        <div className="check-top">
          <span className="pill pill-forest">Quick check · {topic.courseName}</span>
          <button type="button" className="icon-btn" onClick={onClose} disabled={saving} aria-label="Close quick check">
            <Icon name="close" />
          </button>
        </div>

        {!done ? (
          <>
            <div className="check-progress">
              <div className="check-track" aria-hidden="true">
                <span className="check-fill" style={{ width: `${(step / QUESTIONS.length) * 100}%` }} />
              </div>
              <span className="muted small num">{step + 1} of {QUESTIONS.length}</span>
            </div>
            <fieldset className="check-card" key={step}>
              <legend className="check-question" id="checkTitle">{QUESTIONS[step].ask(name)}</legend>
              <div className="check-options">
                {QUESTIONS[step].options.map((label, i) => (
                  <label key={label} className={answers[step] === i ? 'check-option selected' : 'check-option'}>
                    <input
                      type="radio"
                      name={`q${step}`}
                      value={i}
                      checked={answers[step] === i}
                      onChange={() => choose(i)}
                      autoFocus={i === 0 && answers[step] === undefined}
                    />
                    <span className="check-letter" aria-hidden="true">{LETTERS[i]}</span>
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="check-nav">
              <button type="button" className="btn btn-ghost" onClick={() => (step === 0 ? onClose() : setStep(step - 1))}>
                {step === 0 ? 'Cancel' : 'Back'}
              </button>
              <button type="button" className="btn btn-forest" onClick={() => setStep(step + 1)} disabled={answers[step] === undefined}>
                {step === QUESTIONS.length - 1 ? 'See result' : 'Next question'} <Icon name="arrowRight" />
              </button>
            </div>
          </>
        ) : (
          <div className="check-result">
            <Ring value={result.score} max={QUESTIONS.length} size={132} stroke={11} tone={result.score >= 4 ? 'forest' : 'coral'}>
              <span className="ring-score num">{Math.round(result.score)}<span className="ring-of">/{QUESTIONS.length}</span></span>
            </Ring>
            <h2 className="check-headline" id="checkTitle">{headline}</h2>
            <p className="muted">
              Based on your answers, set confidence to <strong>{result.confidence.toLowerCase()}</strong> and readiness to:
            </p>
            <Readiness status={result.readinessStatus} />
            {error && <Notice>{error}</Notice>}
            {saved && <Notice type="success">Saved to {name}. Priorities and your plan are updated.</Notice>}
            <div className="check-actions">
              {saved ? (
                <button type="button" className="btn btn-forest" onClick={onClose}>Done</button>
              ) : (
                <button type="button" className="btn btn-forest" onClick={save} disabled={saving}>
                  {saving ? <><Spinner /> Saving</> : 'Save to topic'}
                </button>
              )}
              <button type="button" className="btn btn-ghost" onClick={restart} disabled={saving}>Retake</button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}
