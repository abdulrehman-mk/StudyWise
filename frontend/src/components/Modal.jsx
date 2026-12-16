import { useEffect, useLayoutEffect, useRef } from 'react'
import { Icon } from '../ui'

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

// Dialog with a backdrop. Escape and the backdrop close it unless busy; focus
// moves into it on open, stays inside while tabbing, and returns on close.
export default function Modal({ open = true, busy = false, onClose, title, subtitle, children, footer, onSubmit, labelId, wide = false, bare = false }) {
  const panelRef = useRef(null)
  const closeRef = useRef(onClose)
  const busyRef = useRef(busy)
  useLayoutEffect(() => {
    closeRef.current = onClose
    busyRef.current = busy
  })

  useEffect(() => {
    if (!open) return undefined
    const previous = document.activeElement
    const panel = panelRef.current
    // Respect a field that asked for autofocus; otherwise focus the first control
    if (panel && !panel.contains(document.activeElement)) {
      const first = panel.querySelector('[autofocus]') || panel.querySelector(FOCUSABLE)
      first?.focus()
    }
    const onKey = (e) => {
      if (e.key === 'Escape' && !busyRef.current) {
        e.stopPropagation()
        closeRef.current()
      }
      if (e.key === 'Tab' && panel) {
        const items = [...panel.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null)
        if (items.length === 0) return
        const firstItem = items[0]
        const lastItem = items[items.length - 1]
        if (e.shiftKey && document.activeElement === firstItem) {
          e.preventDefault()
          lastItem.focus()
        } else if (!e.shiftKey && document.activeElement === lastItem) {
          e.preventDefault()
          firstItem.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      if (previous instanceof HTMLElement) previous.focus()
    }
  }, [open])

  if (!open) return null

  const body = bare ? children : (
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
      {footer && <div className="modal-foot">{footer}</div>}
    </>
  )

  return (
    <div className="overlay" onMouseDown={() => !busy && onClose()}>
      <div
        ref={panelRef}
        className={`modal${wide ? ' modal-wide' : ''}${bare ? ' modal-bare' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelId}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {onSubmit ? <form onSubmit={onSubmit} noValidate>{body}</form> : body}
      </div>
    </div>
  )
}
