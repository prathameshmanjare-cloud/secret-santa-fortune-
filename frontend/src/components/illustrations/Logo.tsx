import { useState } from 'react'
import { cn } from '@/lib/utils'

/** Shows /logo.png (drop your club logo in frontend/public/logo.png) and falls back to the built-in mark. */
export function LogoMark({ className }: { className?: string }) {
  const [missing, setMissing] = useState(false)
  if (!missing) return <img src="/logo.png" alt="" onError={() => setMissing(true)} className={cn('size-9 object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.4)]', className)} />
  return (
    <svg viewBox="0 0 40 40" className={cn('size-9', className)} aria-hidden>
      <rect width="40" height="40" rx="11" fill="#641E2B" />
      <rect x="9" y="17" width="22" height="15" rx="2" fill="#D6B56D" />
      <rect x="7" y="13" width="26" height="6" rx="1.5" fill="#EAD9AC" />
      <rect x="18.5" y="13" width="3" height="19" fill="#641E2B" />
      <path d="M20 13c-4-6-9-4-7 0 1 2 5 1 7 0zM20 13c4-6 9-4 7 0-1 2-5 1-7 0z" fill="#EAD9AC" stroke="#641E2B" strokeWidth="1" />
    </svg>
  )
}

export function Brand({ className, light = false }: { className?: string; light?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark />
      <span className="leading-tight">
        <span className={cn('block font-display text-[17px] font-semibold', light ? 'text-ivory' : 'text-burgundy')}>Secret Santa 2026</span>
        <span className={cn('block text-[10.5px] uppercase tracking-[0.14em]', light ? 'text-gold-soft' : 'text-stone')}>Rotaract Pune City Fortune</span>
      </span>
    </span>
  )
}
