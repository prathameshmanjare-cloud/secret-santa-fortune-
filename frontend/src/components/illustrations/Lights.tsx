/** A soft string of warm lights for page headers. */
export function Lights({ className = '' }: { className?: string }) {
  const bulbs = Array.from({ length: 14 }, (_, i) => i)
  return (
    <svg aria-hidden viewBox="0 0 1000 70" preserveAspectRatio="none" className={`w-full h-10 ${className}`}>
      <path d="M0 8 C 120 52, 240 52, 360 12 S 600 -8, 720 30 S 900 56, 1000 10" fill="none" stroke="#B8964F" strokeWidth="1.5" opacity="0.7" />
      {bulbs.map((i) => {
        const x = 20 + i * 72
        const y = 18 + Math.sin(i * 0.9) * 14 + (i % 2) * 6
        return (
          <g key={i} className="bulb" style={{ animationDelay: `${(i % 5) * 0.55}s` }}>
            <circle cx={x} cy={y} r="14" fill="#D6B56D" opacity="0.18" />
            <ellipse cx={x} cy={y + 6} rx="4.5" ry="7" fill={i % 3 === 0 ? '#F6E7BB' : '#D6B56D'} />
            <rect x={x - 2.5} y={y - 3} width="5" height="4" rx="1" fill="#857C75" />
          </g>
        )
      })}
    </svg>
  )
}
