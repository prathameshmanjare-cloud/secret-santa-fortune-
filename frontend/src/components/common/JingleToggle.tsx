import { useEffect, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { jingle } from '@/lib/jingle'
import { cn } from '@/lib/utils'

// Every event a browser counts as a user gesture (touchstart/scroll do not count, so tap-ends and key presses are listed).
const EVENTS = ['pointerdown', 'pointerup', 'mousedown', 'touchend', 'click', 'keydown'] as const
const KEY = 'ss_jingle' // UI preference only: 'off' once the user pauses it

/**
 * Plays the jingle-bell loop while mounted, with a button to turn it off/on.
 * Browsers block sound until the visitor's first tap or key press, so it is tried immediately and then retried on
 * every gesture until the audio is really running.
 */
export function JingleToggle({ className }: { className?: string }) {
  const [on, setOn] = useState(() => localStorage.getItem(KEY) !== 'off')
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    if (!on) { jingle.stop(); setPlaying(false); return }
    let cancelled = false
    const disarm = () => { for (const ev of EVENTS) window.removeEventListener(ev, arm) }
    const arm = () => {
      void jingle.start().then((ok) => {
        if (cancelled) return
        setPlaying(ok)
        if (ok) disarm() // keep listening until the browser really lets the audio run
      })
    }
    void jingle.start().then((ok) => {
      if (cancelled) return
      setPlaying(ok)
      if (!ok) for (const ev of EVENTS) window.addEventListener(ev, arm)
    })
    return () => { cancelled = true; disarm() }
  }, [on])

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
