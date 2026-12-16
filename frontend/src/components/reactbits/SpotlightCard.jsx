// Card with a soft light that follows the pointer, adapted from React Bits'
// SpotlightCard (https://reactbits.dev/components/spotlight-card). The light
// is a CSS radial gradient positioned by two custom properties, so it costs
// one style write per pointer move and nothing at rest.
export default function SpotlightCard({ as: Tag = 'div', className = '', children, ...props }) {
  const onPointerMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect()
    e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`)
    e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`)
  }
  return (
    <Tag className={`spotlight ${className}`} onPointerMove={onPointerMove} {...props}>
      {children}
    </Tag>
  )
}
