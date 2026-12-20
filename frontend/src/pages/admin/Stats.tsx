import { useQuery } from '@tanstack/react-query'
import { Progress } from '@/components/ui/progress'
import { Card2, ErrorState, PageHeader, PageLoader, StatCard } from '@/components/common'
import { adminApi } from '@/services'
import { usePageTitle } from '@/hooks'
import { Heart, Gift, PackageCheck, ShoppingBag } from 'lucide-react'

export function WishlistStatsPage() {
  usePageTitle('Wishlist statistics')
  const { data: w, isLoading, error, refetch } = useQuery({ queryKey: ['admin', 'wishlist-stats'], queryFn: adminApi.wishlistStats })
  if (isLoading) return <PageLoader />
  if (error || !w) return <ErrorState error={error} retry={refetch} />
  const rows = [['Complete (100%)', w.complete], ['In progress', w.in_progress], ['Not started', w.not_started]] as const
  return (
    <div className="space-y-5">
      <PageHeader title="Wishlist statistics" subtitle="Aggregate only — individual wishlists stay private to each recipient’s Santa." />
      <div className="grid gap-3 sm:grid-cols-2"><StatCard label="Average completion" value={`${w.average_completion}%`} icon={Heart} accent /><StatCard label="Participants" value={w.participants} /></div>
      <Card2 className="space-y-4">
        {rows.map(([l, n]) => <div key={l}><div className="mb-1 flex justify-between text-sm"><span>{l}</span><span className="text-muted-foreground">{n}</span></div><Progress value={w.participants ? (n / w.participants) * 100 : 0} /></div>)}
      </Card2>
    </div>
  )
}

export function GiftProgressPage() {
  usePageTitle('Gift progress')
  const { data: g, isLoading, error, refetch } = useQuery({ queryKey: ['admin', 'gift-progress'], queryFn: adminApi.giftProgress, refetchInterval: 30_000 })
  if (isLoading) return <PageLoader />
  if (error || !g) return <ErrorState error={error} retry={refetch} />
  const labels = { PLANNING: 'Planning', PURCHASED: 'Purchased', WRAPPED: 'Wrapped', DELIVERED: 'Delivered' } as const
  return (
    <div className="space-y-5">
      <PageHeader title="Gift progress" subtitle="Totals only. Who is gifting whom is never shown." />
      <div className="grid gap-3 sm:grid-cols-3"><StatCard label="Overall" value={`${g.overall_percent}%`} icon={Gift} accent /><StatCard label="Purchased or later" value={g.purchased_or_later} icon={ShoppingBag} hint={`of ${g.total_givers}`} /><StatCard label="Delivered" value={g.delivered} icon={PackageCheck} /></div>
      <Card2 className="space-y-4">
        {(Object.keys(labels) as (keyof typeof labels)[]).map((k) => <div key={k}><div className="mb-1 flex justify-between text-sm"><span>{labels[k]}</span><span className="text-muted-foreground">{g.counts[k]}</span></div><Progress value={g.total_givers ? (g.counts[k] / g.total_givers) * 100 : 0} /></div>)}
        {g.total_givers === 0 && <p className="text-sm text-muted-foreground">Gift progress appears once the draw exists.</p>}
      </Card2>
    </div>
  )
}
