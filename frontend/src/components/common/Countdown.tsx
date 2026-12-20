import { useCountdown } from '@/hooks'
import { cn } from '@/lib/utils'

export function Countdown({ date, tone = 'dark' }: { date: string | null; tone?: 'dark' | 'light' }) {
  const c = useCountdown(date)
  if (!date || !c) {
    return (
      <p className={cn('font-display text-xl italic sm:text-2xl', tone === 'dark' ? 'text-gold-soft' : 'text-burgundy')}>
        Something Magical Is Coming Soon.
      </p>
    )
  }
  if (c.done) return <p className="font-display text-xl text-gold-soft">The magic is happening now ✨</p>
  const units: [string, number][] = [['Days', c.days], ['Hours', c.hours], ['Minutes', c.minutes], ['Seconds', c.seconds]]
  return (
    <div role="timer" aria-label="Time until the event" className="flex gap-2.5 sm:gap-3">
      {units.map(([label, v]) => (
        <div key={label} className={cn('w-[4.4rem] rounded-2xl px-2 py-3 text-center sm:w-24',
          tone === 'dark' ? 'bg-white/10 ring-1 ring-gold/40 backdrop-blur' : 'bg-white shadow-soft ring-1 ring-border')}>
          <div className={cn('font-display text-3xl font-semibold tabular-nums sm:text-4xl', tone === 'dark' ? 'text-ivory' : 'text-burgundy')}>{String(v).padStart(2, '0')}</div>
          <div className={cn('mt-0.5 text-[10px] uppercase tracking-[0.16em]', tone === 'dark' ? 'text-gold-soft' : 'text-stone')}>{label}</div>
        </div>
      ))}
    </div>
  )
}
