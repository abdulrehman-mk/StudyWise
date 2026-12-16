// Number that counts up to its value, adapted from React Bits' CountUp
// (https://reactbits.dev/animations/count-up) without the motion dependency.
// Animates from the previous value on change; reduced motion shows it at once.
import { useEffect, useRef, useState } from 'react'

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export default function CountUp({ to, duration = 900, decimals = 0, className = 'num' }) {
  const target = Number(to) || 0
  const [reduced] = useState(prefersReducedMotion)
  const [value, setValue] = useState(0)
  const fromRef = useRef(0)

  useEffect(() => {
    if (reduced) return undefined
    const from = fromRef.current
    const start = performance.now()
    let raf = 0
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - t, 3)
      const next = from + (target - from) * eased
      fromRef.current = next
      setValue(next)
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, duration, reduced])

  const factor = 10 ** decimals
  const shown = reduced ? target : value
  return <span className={className}>{(Math.round(shown * factor) / factor).toFixed(decimals)}</span>
}
