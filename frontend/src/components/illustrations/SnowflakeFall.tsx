import { useMemo } from 'react'

/**
 * Realistic falling snow made from the snowflake artwork. Depth: big flakes are "close" (faster, softer,
 * drift more), small ones "far" (slow, crisp). Each flake falls, sways and slowly spins. Hidden for reduced motion.
 */
export function SnowflakeFall({ count }: { count?: number }) {
  const flakes = useMemo(() => {
    const n = count ?? (typeof window !== 'undefined' && window.innerWidth < 640 ? 22 : 38)
    let seed = 7
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
    return Array.from({ length: n }, () => {
      const depth = rnd() // 0 far … 1 near
      const size = 10 + depth * depth * 44
      return {
        left: rnd() * 100,
        size,
        fall: 16 - depth * 8 + rnd() * 5,          // seconds: near flakes fall faster
        delay: -rnd() * 24,
        sway: 14 + rnd() * 34,                      // px
        swayT: 4 + rnd() * 5,
        spin: (rnd() < 0.5 ? -1 : 1) * (120 + rnd() * 240),
        spinT: 9 + rnd() * 14,
        wind: -40 + rnd() * 90,                     // px of overall drift
        opacity: 0.35 + depth * 0.5,
        blur: depth > 0.8 ? 1.6 : depth > 0.6 ? 0.7 : 0,
      }
    })
  }, [count])
  return (
    <div aria-hidden className="snowfall-img pointer-events-none fixed inset-0 z-[5] overflow-hidden">
      {flakes.map((f, i) => (
        <span key={i} className="snow-fall" style={{ left: `${f.left}%`, animationDuration: `${f.fall}s`, animationDelay: `${f.delay}s`, ['--wind' as string]: `${f.wind}px` }}>
          <span className="snow-sway" style={{ animationDuration: `${f.swayT}s`, animationDelay: `${f.delay}s`, ['--sway' as string]: `${f.sway}px` }}>
            <img src="/snowflake.webp" alt="" width={f.size} height={f.size} draggable={false} className="snow-spin"
              style={{ width: f.size, height: 'auto', opacity: f.opacity, filter: f.blur ? `blur(${f.blur}px)` : undefined, animationDuration: `${f.spinT}s`, animationDelay: `${f.delay}s`, ['--spin' as string]: `${f.spin}deg` }} />
          </span>
        </span>
      ))}
    </div>
  )
}
