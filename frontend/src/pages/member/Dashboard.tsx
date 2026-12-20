import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ArrowRight, Camera, CheckCircle2, Circle, Gift, Heart, Megaphone, PartyPopper, Sparkles, UserRound } from 'lucide-react'
import { Card2, ErrorState, PageLoader, UserAvatar, timeAgo } from '@/components/common'
import { Countdown } from '@/components/common/Countdown'
import { Snowfall } from '@/components/illustrations/Snowfall'
import { giftApi, memberApi } from '@/services'
import { usePageTitle } from '@/hooks'
import { useAuth } from '@/features/auth/AuthProvider'
import { inr, formatDate } from '@/utils/format'
import { cn } from '@/lib/utils'

type Step = { icon: typeof Gift; title: string; text: string; to?: string; done: boolean; locked?: boolean }

export default function Dashboard() {
  usePageTitle('My dashboard')
  const { user } = useAuth()
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['dashboard'], queryFn: memberApi.dashboard })
  const recipientKnown = data?.my_secret_santa.state === 'revealed'
  const gift = useQuery({ queryKey: ['gift'], queryFn: giftApi.mine, enabled: recipientKnown })
  if (isLoading) return <PageLoader />
  if (error || !data) return <ErrorState error={error} retry={refetch} />
  const { event } = data
  const first = user?.full_name.split(' ')[0]
  const deadline = gift.data?.gift_photo_deadline

  const steps: Step[] = [
    { icon: UserRound, title: 'Register', text: 'You’re in the circle.', done: true },
    { icon: Heart, title: 'Add your wishlist', text: `${data.wishlist_completion}% complete — help your Santa choose well.`, to: '/wishlist', done: data.wishlist_completion >= 40 },
    { icon: Camera, title: 'Upload your childhood photo', text: 'Your Santa clue: this is what your recipient sees instead of your name.', to: '/profile', done: !!user?.childhood_photo },
    { icon: Gift, title: 'Meet your recipient', text: recipientKnown ? 'Open your gift to see who you’re gifting.' : 'Names are drawn and revealed by the admin.', to: recipientKnown ? '/secret-santa' : undefined, done: recipientKnown && data.my_secret_santa.opened, locked: !recipientKnown },
    { icon: Camera, title: 'Upload a photo of your gift', text: deadline ? `Due by ${formatDate(deadline)}.` : 'Take a photo of the gift you bought.', to: '/secret-santa', done: !!gift.data?.gift_photo, locked: !recipientKnown },
    { icon: PartyPopper, title: 'Meet your Secret Santa', text: event.event_date ? `Revealed in person at the event on ${formatDate(event.event_date)}.` : 'Revealed in person at the event.', locked: true, done: false },
  ]
  const next = steps.findIndex((s) => !s.done && !s.locked)

  return (
    <div className="space-y-5">
      <section className="bg-burgundy-deep relative overflow-hidden rounded-3xl p-6 text-ivory shadow-lift sm:p-8">
        <Snowfall count={10} />
        <div className="relative flex items-center gap-4">
          <UserAvatar name={user?.full_name ?? ''} src={user?.profile_image} className="size-16 ring-gold" />
          <div className="min-w-0">
            <p className="text-xs uppercase tracking-[0.2em] text-gold-soft">{event.event_name}</p>
            <h1 className="font-display text-xl leading-tight sm:text-3xl">Merry Christmas, {first}! 🎄</h1>
            <p className="text-sm text-ivory/75">Gift budget {inr(event.gift_budget, event.currency)}</p>
          </div>
        </div>
      </section>

      <Card2>
        <h2 className="mb-1 flex items-center gap-2 font-display text-lg text-burgundy"><Sparkles className="size-[18px] text-gold" />Your Secret Santa journey</h2>
        <ol className="divide-y divide-border">
          {steps.map((s, i) => {
            const body = (
              <div className={cn('flex items-center gap-3 py-3', s.locked && 'opacity-55')}>
                {s.done ? <CheckCircle2 className="size-5 shrink-0 text-emerald-600" /> : <Circle className={cn('size-5 shrink-0', i === next ? 'text-burgundy' : 'text-stone')} />}
                <div className="min-w-0 flex-1">
                  <p className={cn('text-sm font-medium', i === next && 'text-burgundy')}>{s.title}{i === next && <span className="ml-2 rounded-full bg-gold/30 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-burgundy-dark">Next</span>}</p>
                  <p className="text-xs text-muted-foreground">{s.text}</p>
                </div>
                {s.to && !s.locked && <ArrowRight className="size-4 shrink-0 text-stone" />}
              </div>
            )
            return <li key={s.title}>{s.to && !s.locked ? <Link to={s.to} className="block rounded-xl px-1 hover:bg-sand/60">{body}</Link> : <div className="px-1">{body}</div>}</li>
          })}
        </ol>
      </Card2>

      <div className="grid gap-5 md:grid-cols-2">
        <Card2>
          <h2 className="mb-3 font-display text-lg text-burgundy">Gift exchange</h2>
          <Countdown date={event.event_date} tone="light" />
          <p className="mt-3 text-sm text-muted-foreground">{event.event_date ? `${formatDate(event.event_date)}${event.venue ? ` · ${event.venue}` : ''}` : 'Date to be announced.'} Gifts are handed over in person at the event.</p>
        </Card2>
        <Card2>
          <h2 className="mb-2 flex items-center gap-2 font-display text-lg text-burgundy"><Megaphone className="size-[18px] text-gold" />Latest announcements</h2>
          {data.announcements.length === 0 ? <p className="text-sm text-muted-foreground">Nothing yet — check back soon.</p> : (
            <ul className="divide-y divide-border">
              {data.announcements.slice(0, 3).map((a) => (
                <li key={a.id} className="py-2 first:pt-0 last:pb-0">
                  <p className="text-sm font-medium">{a.title} <span className="text-xs font-normal text-muted-foreground">· {timeAgo(a.created_at)}</span></p>
                  <p className="line-clamp-2 text-sm text-muted-foreground">{a.content}</p>
                </li>
              ))}
            </ul>
          )}
        </Card2>
      </div>
    </div>
  )
}
