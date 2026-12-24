import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, CheckCircle2, Circle, ClipboardList, Gift, Heart, PackageCheck, Search } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { Card2, ErrorState, PageHeader, PageLoader, StatCard, UserAvatar } from '@/components/common'
import { adminApi } from '@/services'
import { usePageTitle } from '@/hooks'
import { formatDate } from '@/utils/format'
import type { TrackerRow } from '@/types'

type Filter = 'all' | 'completed' | 'pending' | 'no-gift'

function Tick({ ok, label }: { ok: boolean; label: string }) {
  return <span className={`inline-flex items-center gap-1 text-xs ${ok ? 'text-emerald-700' : 'text-muted-foreground'}`}>{ok ? <CheckCircle2 className="size-4" /> : <Circle className="size-4" />}{label}</span>
}

function Row({ r }: { r: TrackerRow }) {
  return (
    <Card2 className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <UserAvatar name={r.full_name} src={r.profile_image} />
        <div className="min-w-0 flex-1">
          <div className="truncate font-medium">{r.full_name}</div>
          <div className="truncate text-xs text-muted-foreground">{r.email} · last login {r.last_login_at ? formatDate(r.last_login_at) : 'never'}</div>
        </div>
        {r.completed ? <Badge>Completed</Badge> : <Badge variant="outline">In progress</Badge>}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <div className="mb-1 flex justify-between text-xs"><span>Wishlist</span><span className="text-muted-foreground">{r.wishlist_percent}%</span></div>
          <Progress value={r.wishlist_percent} />
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1"><Tick ok={r.has_profile_photo} label="Profile photo" /><Tick ok={r.has_childhood_photo} label="Childhood photo" /></div>
        </div>
        <div className="space-y-1 text-sm">
          <div className="flex items-center gap-2"><Gift className="size-4 text-burgundy" />
            {r.gives_to ? <>Gifts to <b>{r.gives_to.full_name}</b></> : <span className="text-muted-foreground">Not in draw</span>}
          </div>
          {r.receives_from && <div className="flex items-center gap-2 text-muted-foreground"><ArrowRight className="size-4" />Santa is <b className="text-foreground">{r.receives_from.full_name}</b></div>}
        </div>
      </div>
      {r.gives_to && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t pt-2">
          <Badge variant={r.gift_purchased ? 'default' : 'outline'}>Gift: {r.gift_status?.toLowerCase()}</Badge>
          <Tick ok={r.gift_purchased} label="Purchased" />
          <Tick ok={r.gift_status === 'DELIVERED'} label="Delivered" />
          <Tick ok={r.gift_photo} label="Gift photo" />
          <Tick ok={r.reveal_opened} label={r.reveal_opened_at ? `Reveal opened ${formatDate(r.reveal_opened_at)}` : 'Reveal opened'} />
          {r.gift_notes && <span className="text-xs text-muted-foreground">Note: {r.gift_notes}</span>}
        </div>
      )}
    </Card2>
  )
}

export default function Tracker() {
  usePageTitle('Progress tracker')
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['admin', 'tracker'], queryFn: adminApi.tracker, refetchInterval: 30_000 })
  const [q, setQ] = useState('')
  const [f, setF] = useState<Filter>('all')
  const rows = useMemo(() => (data?.members ?? []).filter((r) =>
    (f === 'all' || (f === 'completed' && r.completed) || (f === 'pending' && !r.completed) || (f === 'no-gift' && !!r.gives_to && !r.gift_purchased)) &&
    (!q || (r.full_name + r.email).toLowerCase().includes(q.toLowerCase()))), [data, q, f])
  if (isLoading) return <PageLoader />
  if (error || !data) return <ErrorState error={error} retry={refetch} />
  const s = data.summary
  const filters: [Filter, string][] = [['all', 'All'], ['completed', 'Completed'], ['pending', 'Not completed'], ['no-gift', 'Gift not bought']]
  return (
    <div className="space-y-5">
      <PageHeader title="Progress tracker" subtitle="Admin only: every member’s progress, who gifts whom, and gift status. Viewing is audit-logged. “Completed” = wishlist 100% and gift delivered." />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard label="Completed" value={`${s.completed}/${s.members}`} icon={ClipboardList} accent />
        <StatCard label="Wishlists done" value={s.wishlists_complete} icon={Heart} />
        <StatCard label="Gifts purchased" value={s.gifts_purchased} icon={Gift} />
        <StatCard label="Gifts delivered" value={s.gifts_delivered} icon={PackageCheck} />
        <StatCard label="Reveals opened" value={s.reveals_opened} />
      </div>
      {!data.has_allocation && <p className="text-sm text-muted-foreground">No draw yet — pairings and gift status appear once the draw is generated.</p>}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-52 flex-1"><Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" /><Input className="pl-9" placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        {filters.map(([k, l]) => <button key={k} onClick={() => setF(k)} className={`rounded-full border px-3 py-1.5 text-sm ${f === k ? 'border-burgundy bg-burgundy text-ivory' : 'bg-card'}`}>{l}</button>)}
      </div>
      <div className="space-y-3">{rows.map((r) => <Row key={r.id} r={r} />)}{rows.length === 0 && <p className="text-sm text-muted-foreground">No members match.</p>}</div>
    </div>
  )
}
