import { useCallback, useEffect, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { jingle } from '@/lib/jingle'
import { cn } from '@/lib/utils'

const EVENTS = ['pointerdown', 'touchstart', 'click', 'keydown'] as const
const KEY = 'ss_jingle' // UI preference only: 'off' once the user pauses it

/**
 * Plays the jingle-bell loop while mounted, with a button to turn it off/on.
 * Browsers block sound until the first tap, so it starts on that first interaction if needed.
 */
export function JingleToggle({ className }: { className?: string }) {
  const [on, setOn] = useState(() => localStorage.getItem(KEY) !== 'off')
  const [playing, setPlaying] = useState(false)

  const play = useCallback(async () => setPlaying(await jingle.start()), [])

  useEffect(() => {
    if (!on) { jingle.stop(); setPlaying(false); return }
    let cancelled = false
    const arm = () => { for (const ev of EVENTS) window.removeEventListener(ev, arm); if (!cancelled) void play() }
    void jingle.start().then((ok) => {
      if (cancelled) return
      setPlaying(ok)
      if (!ok) { for (const ev of EVENTS) window.addEventListener(ev, arm, { once: true }) }
    })
    return () => { cancelled = true; for (const ev of EVENTS) window.removeEventListener(ev, arm) }
  }, [on, play])

  useEffect(() => () => jingle.stop(), [])
  const toggle = () => { const next = !on; localStorage.setItem(KEY, next ? 'on' : 'off'); setOn(next) }
  const active = on && playing
  return (
    <button type="button" onClick={toggle} aria-pressed={on} aria-label={on ? 'Pause jingle bells' : 'Play jingle bells'}
      className={cn('flex items-center gap-2 rounded-full border border-gold/60 bg-[#2a070d]/70 px-3 py-2 text-xs sm:px-3.5 font-medium text-ivory shadow-lg backdrop-blur-md transition hover:bg-[#2a070d]/90', className)}>
      {on ? <Pause className={cn('size-4 text-gold', active && 'animate-pulse')} /> : <Play className="size-4 text-gold" />}
      <span className="hidden sm:inline">{on ? 'Pause music' : 'Play music'}</span>
    </button>
  )
}
