import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, Circle, Dices, Eye, Gift, Heart, ShoppingBag, UserCheck, Users, ShieldAlert } from 'lucide-react'
import { Progress } from '@/components/ui/progress'
import { Card2, ErrorState, LinkButton, PageHeader, PageLoader, StatCard } from '@/components/common'
import { adminApi } from '@/services'
import { usePageTitle } from '@/hooks'

export default function Overview() {
  usePageTitle('Admin overview')
  const { data: d, isLoading, error, refetch } = useQuery({ queryKey: ['admin', 'dashboard'], queryFn: adminApi.dashboard })
  if (isLoading) return <PageLoader />
  if (error || !d) return <ErrorState error={error} retry={refetch} />
  const steps = [
    { label: 'Draw generated', done: d.draw.has_allocation }, { label: 'Allocation locked', done: d.draw.locked }, { label: 'Reveal enabled', done: d.draw.reveal_enabled },
  ]
  return (
    <div className="space-y-6">
      <PageHeader title="Admin overview" subtitle="Everything at a glance. Pairings are never shown here." actions={<LinkButton to="/admin/draw"><Dices className="size-4" />Draw management</LinkButton>} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Registered" value={d.total_members} icon={Users} />
        <StatCard label="Approved" value={d.approved_members} icon={UserCheck} />
        <StatCard label="Pending" value={d.pending_registrations} icon={UserCheck} accent={d.pending_registrations > 0} hint={d.pending_registrations ? 'Needs your review' : 'All reviewed'} />
        <StatCard label="Eligible for draw" value={d.eligible_participants} icon={Dices} accent />
        <StatCard label="Wishlist completion" value={`${d.wishlists.average_completion}%`} icon={Heart} hint={`${d.wishlists.complete} complete · ${d.wishlists.not_started} not started`} />
        <StatCard label="Gifts purchased" value={d.gifts_purchased} icon={ShoppingBag} hint={`of ${d.gift_progress.total_givers}`} />
        <StatCard label="Gifts delivered" value={d.gifts_delivered} icon={Gift} />
        <StatCard label="Open reports" value={d.open_reports} icon={ShieldAlert} accent={d.open_reports > 0} />
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card2>
          <h2 className="font-display text-lg text-burgundy">Draw status</h2>
          <ul className="mt-3 space-y-2.5">
            {steps.map((s) => <li key={s.label} className="flex items-center gap-2.5 text-sm">{s.done ? <CheckCircle2 className="size-5 text-emerald-600" /> : <Circle className="size-5 text-stone/50" />}<span className={s.done ? 'font-medium' : 'text-muted-foreground'}>{s.label}</span></li>)}
          </ul>
          <div className="mt-4 flex gap-2"><LinkButton to="/admin/draw" variant="outline" size="sm"><Dices className="size-4" />Draw</LinkButton><LinkButton to="/admin/reveal" variant="outline" size="sm"><Eye className="size-4" />Reveal</LinkButton></div>
        </Card2>
        <Card2>
          <h2 className="font-display text-lg text-burgundy">Gift progress</h2>
          <div className="mt-3 space-y-3">
            {(['PLANNING', 'PURCHASED', 'WRAPPED', 'DELIVERED'] as const).map((s) => {
              const n = d.gift_progress.counts[s]; const t = Math.max(d.gift_progress.total_givers, 1)
              return <div key={s}><div className="mb-1 flex justify-between text-xs"><span className="capitalize">{s.toLowerCase()}</span><span className="text-muted-foreground">{n}</span></div><Progress value={(n / t) * 100} /></div>
            })}
          </div>
        </Card2>
      </div>
    </div>
  )
}
