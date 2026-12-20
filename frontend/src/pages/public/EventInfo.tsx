import { useQuery } from '@tanstack/react-query'
import { CalendarDays, MapPin, Wallet, Users, ShieldCheck, EyeOff, MessageCircleHeart } from 'lucide-react'
import { publicApi } from '@/services'
import { formatDate, inr } from '@/utils/format'
import { Countdown } from '@/components/common/Countdown'
import { LinkButton, PageLoader } from '@/components/common'
import { usePageTitle } from '@/hooks'

export default function EventInfo() {
  usePageTitle('The Event')
  const { data: ev, isLoading } = useQuery({ queryKey: ['public-event'], queryFn: publicApi.event })
  const policy = useQuery({ queryKey: ['policy'], queryFn: publicApi.policy })
  if (isLoading || !ev) return <div className="mx-auto max-w-4xl px-4 py-10"><PageLoader /></div>
  const rows = [
    { icon: Users, k: 'Organising club', v: ev.club_name },
    { icon: CalendarDays, k: 'Date', v: formatDate(ev.event_date) },
    { icon: MapPin, k: 'Venue', v: ev.venue ?? 'To be announced' },
    { icon: Wallet, k: 'Gift budget', v: `${inr(ev.gift_budget, ev.currency)} per gift` },
  ]
  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <p className="text-xs font-medium uppercase tracking-[0.25em] text-gold">The Event</p>
      <h1 className="mt-1 font-display text-4xl font-semibold text-burgundy">{ev.event_name}</h1>
      <p className="mt-1 font-display italic text-stone">{ev.tagline}</p>
      <div className="mt-6 rounded-3xl bg-burgundy-deep p-6 text-center text-ivory"><Countdown date={ev.event_date} /></div>
      {ev.description && <p className="mt-6 whitespace-pre-line text-[15px] leading-relaxed text-ink/85">{ev.description}</p>}
      <dl className="mt-8 grid gap-3 sm:grid-cols-2">
        {rows.map((r) => (
          <div key={r.k} className="flex gap-3 rounded-2xl border border-border bg-card p-4 shadow-soft">
            <span className="grid size-10 place-items-center rounded-xl bg-sand text-burgundy"><r.icon className="size-5" /></span>
            <div><dt className="text-xs uppercase tracking-wide text-stone">{r.k}</dt><dd className="font-medium">{r.v}</dd></div>
          </div>
        ))}
      </dl>
      <section className="mt-10 rounded-2xl border border-gold/40 bg-white p-6">
        <h2 className="font-display text-xl text-burgundy">Your privacy, always</h2>
        <ul className="mt-3 space-y-3 text-sm text-ink/80">
          <li className="flex gap-3"><EyeOff className="mt-0.5 size-4 shrink-0 text-gold" />Nobody sees the full draw — not even the admins. Each member can only ever see their own recipient, and only after the reveal.</li>
          <li className="flex gap-3"><MessageCircleHeart className="mt-0.5 size-4 shrink-0 text-gold" />Chats are anonymous. Your Santa never sees your name, photo or number.</li>
          <li className="flex gap-3"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-gold" />{policy.data?.policy}</li>
        </ul>
      </section>
      <div className="mt-8 flex flex-wrap gap-3">
        {ev.registration_open && <LinkButton to="/register" size="lg" className="h-11 px-6">Join Secret Santa</LinkButton>}
        <LinkButton to="/login" variant="outline" size="lg" className="h-11 px-6">Member login</LinkButton>
      </div>
    </div>
  )
}
