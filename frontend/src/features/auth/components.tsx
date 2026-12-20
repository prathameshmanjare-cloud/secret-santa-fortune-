import { useEffect, useState, type ReactNode } from 'react'
import { Loader2, Mail } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SnowflakeFall } from '@/components/illustrations/SnowflakeFall'
import { SantaPeek } from '@/components/illustrations/SantaPeek'
import { JingleToggle } from '@/components/common/JingleToggle'

export function AuthShell({ title, subtitle, children, footer, music, snow, santa }: { title: string; subtitle: string; children: ReactNode; footer?: ReactNode; music?: boolean; snow?: boolean; santa?: boolean }) {
  return (
    <div className="auth-root relative min-h-dvh overflow-x-hidden bg-[#5a0f1c] wide:flex wide:items-center wide:justify-end"
      style={{ ['--art' as string]: "url('/login-bg.webp')" }}>
      {/* Artwork: banner on phones/tablets, full-bleed scene on desktop */}
      <div className="auth-banner relative mx-auto max-w-[620px] wide:hidden"
        style={{ WebkitMaskImage: 'linear-gradient(to right,transparent,#000 14%,#000 86%,transparent),linear-gradient(to bottom,#000 70%,transparent)', WebkitMaskComposite: 'source-in', maskImage: 'linear-gradient(to right,transparent,#000 14%,#000 86%,transparent),linear-gradient(to bottom,#000 70%,transparent)', maskComposite: 'intersect' }}>
        <img src="/login-banner.webp" alt="Secret Santa 2026 — A Little Mystery, A Lot of Magic." fetchPriority="high" className="block w-full" />
      </div>
      <div aria-hidden className="absolute inset-0 hidden bg-[image:var(--art)] bg-cover bg-left wide:block" role="img" />
      <h1 className="sr-only">Secret Santa 2026</h1>
      {snow && <SnowflakeFall />}
      {santa && <SantaPeek />}
      {music && <JingleToggle className="fixed right-3 top-3 z-20" />}

      <div className="auth-card-wrap relative z-10 mx-auto w-full max-w-md px-5 pb-12 pt-10 wide:mx-0 wide:mr-[4.5vw] wide:max-w-none wide:w-[clamp(380px,32vw,560px)] wide:px-0 wide:py-10">
        <div className="[container-type:inline-size]">
          <div className="relative rounded-[10cqw] p-[0.6cqw] shadow-[0_3cqw_7cqw_-2cqw_rgba(30,4,10,0.65)]" style={{ background: 'linear-gradient(145deg,#f7e3a6,#c9a24f 45%,#f3dc9b)' }}>
            <div className="relative rounded-[9.5cqw] px-[7cqw] pb-[7cqw] pt-[11cqw] text-ink" style={{ background: 'linear-gradient(180deg,#fffaf1 0%,#f8eedb 100%)' }}>
              <img src="/login-bow.png" alt="" aria-hidden className="pointer-events-none absolute left-1/2 top-[-14cqw] w-[50cqw] -translate-x-1/2 select-none" />
              <h2 className="text-center font-display text-[8.6cqw] font-bold leading-tight text-burgundy">{title}</h2>
              <div aria-hidden className="mx-auto my-[3cqw] flex w-[56%] items-center gap-[2cqw] text-gold"><span className="h-px flex-1 bg-gold/70" /><span className="text-[3.6cqw] leading-none">✦</span><span className="h-px flex-1 bg-gold/70" /></div>
              <p className="text-center text-[max(13px,3.1cqw)] text-ink/75">{subtitle}</p>
              <div className="mt-[5cqw] text-[max(14px,3.3cqw)]">{children}</div>
              {footer && <div className="mt-[5cqw] text-center text-[max(13px,3.1cqw)] text-ink/70">{footer}</div>}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export function EmailInput({ value, onChange, error, id = 'email' }: { value: string; onChange: (v: string) => void; error?: string; id?: string }) {
  return (
    <div>
      <div className="relative">
        <Mail aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-burgundy/70" />
        <Input id={id} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} placeholder="you@example.com" aria-invalid={!!error}
          value={value} onChange={(e) => onChange(e.target.value)} className="h-12 rounded-xl border-gold/60 bg-[#fffdf8] pl-11 text-base shadow-inner" />
      </div>
      {error && <p role="alert" className="mt-1.5 text-xs text-destructive">{error}</p>}
    </div>
  )
}

export function OtpStep({ email, debugOtp, resendAfter, busy, error, submitLabel, onSubmit, onResend, onBack }: {
  email: string; debugOtp?: string | null; resendAfter: number; busy: boolean; error?: string; submitLabel: string
  onSubmit: (otp: string) => void; onResend: () => void; onBack: () => void
}) {
  const [otp, setOtp] = useState('')
  const [left, setLeft] = useState(resendAfter)
  useEffect(() => { setLeft(resendAfter) }, [resendAfter])
  useEffect(() => { if (left <= 0) return; const t = setTimeout(() => setLeft((l) => l - 1), 1000); return () => clearTimeout(t) }, [left])
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (otp.length === 6) onSubmit(otp) }}>
      <p className="text-sm text-muted-foreground">Enter the 6-digit code emailed to <strong className="break-all text-ink">{email}</strong> (check spam too). <button type="button" onClick={onBack} className="text-burgundy underline underline-offset-4">Change</button></p>
      <Input autoFocus inputMode="numeric" autoComplete="one-time-code" aria-label="One-time code" placeholder="••••••" maxLength={6}
        value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
        className="h-14 text-center font-mono text-2xl tracking-[0.6em]" />
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {debugOtp && (
        <p className="rounded-lg border border-dashed border-gold bg-accent/40 p-2.5 text-xs text-burgundy-dark">
          Dev mode (console email provider): your code is <button type="button" className="font-mono font-semibold underline" onClick={() => setOtp(debugOtp)}>{debugOtp}</button>. This never appears in production.
        </p>
      )}
      <Button type="submit" size="lg" className="h-12 w-full rounded-xl text-base font-semibold" disabled={otp.length !== 6 || busy}>{busy && <Loader2 className="animate-spin" />}{submitLabel}</Button>
      <div className="text-center text-sm">
        {left > 0 ? <span className="text-muted-foreground">Resend code in {left}s</span> : <button type="button" onClick={onResend} className="text-burgundy underline underline-offset-4">Resend code</button>}
      </div>
    </form>
  )
}
