import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { CalendarDays, Gift, MapPin, Users, Wallet, Lock, UserCheck, Sparkles, PartyPopper } from 'lucide-react'
import { Snowfall } from '@/components/illustrations/Snowfall'
import { Countdown } from '@/components/common/Countdown'
import { LinkButton } from '@/components/common'
import { publicApi } from '@/services'
import { formatDate, inr } from '@/utils/format'
import { usePageTitle } from '@/hooks'
import { useAuth } from '@/features/auth/AuthProvider'
import { landingFor } from '@/features/auth/guards'

const STEPS = [
  { icon: UserCheck, title: 'Join the circle', text: 'Register with your email and the club invitation code.' },
  { icon: Gift, title: 'Make a wishlist', text: 'Tell your Santa what makes you smile, within the budget.' },
  { icon: Lock, title: 'The secret draw', text: 'Names are drawn at random and stay sealed until the reveal.' },
  { icon: PartyPopper, title: 'Reveal & gift', text: 'Discover your person, chat anonymously, and make their Christmas.' },
]

export default function Landing() {
  usePageTitle('A Little Mystery, A Lot of Magic')
  const { user } = useAuth()
  const { data: ev } = useQuery({ queryKey: ['public-event'], queryFn: publicApi.event, refetchInterval: 60_000 })

  const info = [
    { icon: Users, label: 'Organised by', value: ev?.club_name ?? 'Rotaract Club of Pune City Fortune' },
    { icon: CalendarDays, label: 'Event date', value: ev ? formatDate(ev.event_date) : '…' },
    { icon: MapPin, label: 'Venue', value: ev?.venue ?? 'To be announced' },
    { icon: Wallet, label: 'Gift budget', value: ev ? inr(ev.gift_budget, ev.currency) : '₹500' },
    { icon: Sparkles, label: 'Participants', value: ev ? `${ev.participant_count} registered` : '…' },
  ]

  return (
    <>
      <section className="relative overflow-hidden bg-[#3a0a12] text-ivory">
        <div className="relative">
          <img src="/hero.webp" srcSet="/hero-900.webp 900w, /hero.webp 1672w" sizes="100vw" alt="Secret Santa 2026 — A Little Mystery, A Lot of Magic."
            className="aspect-[16/9] max-h-[78vh] w-full object-cover object-top" fetchPriority="high" />
          <Snowfall count={22} />
          <div aria-hidden className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-b from-transparent to-[#3a0a12]" />
        </div>
        <div className="relative mx-auto -mt-10 max-w-3xl px-4 pb-16 text-center sm:-mt-16">
          <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }}>
            <p className="mx-auto max-w-xl text-[15px] leading-relaxed text-ivory/85">
              One name, one gift, one little secret. Join your fellow Rotaractors for a Christmas exchange full of surprises, hints and kindness.
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              {user ? (
                <LinkButton to={landingFor(user)} size="lg" className="btn-gold h-12 px-8 text-base font-semibold">Go to my dashboard</LinkButton>
              ) : (
                <>
                  <LinkButton to="/register" size="lg" className="btn-gold h-12 px-8 text-base font-semibold">Join Secret Santa</LinkButton>
                  <LinkButton to="/login" size="lg" variant="outline" className="h-12 border-gold/60 bg-white/5 px-8 text-base text-ivory backdrop-blur hover:bg-white/15 hover:text-ivory">Member login</LinkButton>
                </>
              )}
            </div>
            <div className="mt-10"><Countdown date={ev?.event_date ?? null} /></div>
            {ev && !ev.registration_open && <p className="mt-4 text-sm text-gold-soft">Registration is currently closed.</p>}
          </motion.div>
        </div>
      </section>

      <section className="mx-auto -mt-8 max-w-6xl px-4">
        <div className="card-3d grid gap-3 rounded-3xl p-4 sm:grid-cols-2 lg:grid-cols-5">
          {info.map((i) => (
            <div key={i.label} className="flex items-start gap-3 rounded-2xl p-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sand text-burgundy"><i.icon className="size-5" /></span>
              <div className="min-w-0"><p className="text-[11px] uppercase tracking-wider text-stone">{i.label}</p><p className="text-sm font-medium leading-snug">{i.value}</p></div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-center text-sm text-muted-foreground">
          Registration is <strong className={ev?.registration_open ? 'text-emerald-700' : 'text-destructive'}>{ev ? (ev.registration_open ? 'open' : 'closed') : '…'}</strong>
          {ev?.registration_close && ev.registration_open && <> · closes {formatDate(ev.registration_close)}</>}
        </p>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16">
        <h2 className="text-center font-display text-3xl font-semibold text-burgundy">How the magic works</h2>
        <div className="mx-auto mt-2 w-24 gold-rule" />
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <motion.div key={s.title} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08 }}
              className="card-3d rounded-2xl p-5">
              <span className="grid size-11 place-items-center rounded-full bg-burgundy text-gold"><s.icon className="size-5" /></span>
              <p className="mt-4 text-xs font-medium text-gold">Step {i + 1}</p>
              <h3 className="font-display text-lg text-burgundy">{s.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
            </motion.div>
          ))}
        </div>
      </section>
    </>
  )
}
