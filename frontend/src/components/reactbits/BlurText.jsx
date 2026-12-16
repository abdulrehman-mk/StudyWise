// Word-by-word blur-in heading, adapted from React Bits' BlurText
// (https://reactbits.dev/text-animations/blur-text). Rebuilt on CSS keyframes
// instead of the motion library so it adds no dependency. Screen readers get
// the plain sentence; the animated words are hidden from them. Reduced-motion
// users see the text at once (index.css zeroes animation time).
import { useEffect, useRef, useState } from 'react'

export default function BlurText({ text, as: Tag = 'h1', className = '', delay = 70, startDelay = 0 }) {
  const ref = useRef(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const node = ref.current
    if (!node || !('IntersectionObserver' in window)) {
      setVisible(true)
      return undefined
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true)
          observer.disconnect()
        }
      },
      { threshold: 0.1 }
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const words = String(text).split(' ')
  return (
    <Tag ref={ref} className={`blur-text ${visible ? 'is-in' : ''} ${className}`}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {words.map((word, i) => (
          <span key={`${word}-${i}`} className="blur-word" style={{ animationDelay: `${startDelay + i * delay}ms` }}>
            {word}
            {i < words.length - 1 ? ' ' : ''}
          </span>
        ))}
      </span>
    </Tag>
  )
}
