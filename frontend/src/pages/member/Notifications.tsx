import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { Bell, CheckCheck, Gift, Megaphone, MessageCircleHeart, PartyPopper, UserCheck, AlarmClock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { EmptyState, ErrorState, PageHeader, PageLoader, timeAgo } from '@/components/common'
import { notificationApi } from '@/services'
import { usePageTitle } from '@/hooks'
import { cn } from '@/lib/utils'

const ICON: Record<string, typeof Bell> = { reveal: PartyPopper, reassign: Gift, message: MessageCircleHeart, announcement: Megaphone, approval: UserCheck, reminder: AlarmClock }

export default function Notifications() {
  usePageTitle('Notifications')
  const qc = useQueryClient()
  const nav = useNavigate()
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['notifications', 'list'], queryFn: () => notificationApi.list(1) })
  const refresh = () => { qc.invalidateQueries({ queryKey: ['notifications'] }) }
  const read = useMutation({ mutationFn: notificationApi.read, onSuccess: refresh })
  const readAll = useMutation({ mutationFn: notificationApi.readAll, onSuccess: refresh })
  if (isLoading) return <PageLoader />
  if (error || !data) return <ErrorState error={error} retry={refetch} />
  return (
    <div>
      <PageHeader title="Notifications" subtitle={data.unread_count ? `${data.unread_count} unread` : 'You’re all caught up'}
        actions={data.unread_count > 0 && <Button variant="outline" onClick={() => readAll.mutate()}><CheckCheck className="size-4" />Mark all read</Button>} />
      {data.items.length === 0 ? <EmptyState icon={Bell} title="Nothing here yet" text="Approvals, reveals, new messages and announcements will show up here." /> : (
        <ul className="space-y-2">
          {data.items.map((n) => {
            const Icon = ICON[n.type] ?? Bell
            return (
              <li key={n.id}>
                <button onClick={() => { if (!n.is_read) read.mutate(n.id); if (n.link) nav(n.link) }}
                  className={cn('flex w-full items-start gap-3 rounded-2xl border p-4 text-left transition-colors', n.is_read ? 'border-border bg-card' : 'border-gold/60 bg-white shadow-soft')}>
                  <span className={cn('grid size-10 shrink-0 place-items-center rounded-full', n.is_read ? 'bg-sand text-stone' : 'bg-burgundy text-gold')}><Icon className="size-[18px]" /></span>
                  <span className="min-w-0 flex-1"><span className="block font-medium">{n.title}</span><span className="block text-sm text-muted-foreground">{n.message}</span><span className="mt-1 block text-xs text-stone">{timeAgo(n.created_at)}</span></span>
                  {!n.is_read && <span className="mt-1 size-2.5 shrink-0 rounded-full bg-burgundy" aria-label="Unread" />}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
