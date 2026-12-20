import { useMemo } from 'react'

/** A handful of slow snowflakes. Purely decorative and hidden for reduced-motion users via CSS. */
export function Snowfall({ count = 18, className = '' }: { count?: number; className?: string }) {
  const flakes = useMemo(
    () => Array.from({ length: count }, (_, i) => ({
      left: (i * 97) % 100 + ((i * 13) % 7),
      size: 6 + ((i * 7) % 10),
      duration: 14 + ((i * 5) % 14),
      delay: -((i * 3) % 20),
      drift: ((i % 2 ? 1 : -1) * (20 + ((i * 11) % 40))),
      opacity: 0.35 + ((i * 3) % 5) / 10,
    })), [count])
  return (
    <div aria-hidden className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}>
      {flakes.map((f, i) => (
        <svg key={i} className="snowflake" viewBox="0 0 24 24" width={f.size} height={f.size}
          style={{ left: `${f.left}%`, animationDuration: `${f.duration}s`, animationDelay: `${f.delay}s`, ['--drift' as string]: `${f.drift}px`, ['--o' as string]: f.opacity }}>
          <g stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" fill="none">
            <path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7" />
          </g>
        </svg>
      ))}
    </div>
  )
}
