import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, UserCheck, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { EmptyState, ErrorState, PageHeader, PageLoader, UserAvatar, timeAgo } from '@/components/common'
import { adminApi } from '@/services'
import { apiError } from '@/services/api'
import { usePageTitle } from '@/hooks'

export default function Registrations() {
  usePageTitle('Approvals')
  const qc = useQueryClient()
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['admin', 'registrations'], queryFn: adminApi.registrations })
  const done = () => { qc.invalidateQueries({ queryKey: ['admin'] }) }
  const approve = useMutation({ mutationFn: adminApi.approve, onSuccess: () => { toast.success('Approved - member notified'); done() }, onError: (e) => toast.error(apiError(e).message) })
  const reject = useMutation({ mutationFn: adminApi.reject, onSuccess: () => { toast.success('Rejected'); done() }, onError: (e) => toast.error(apiError(e).message) })
  if (isLoading) return <PageLoader />
  if (error || !data) return <ErrorState error={error} retry={refetch} />
  return (
    <div>
      <PageHeader title="Registration approvals" subtitle={`${data.total} waiting`} />
      {data.items.length === 0 ? <EmptyState icon={UserCheck} title="All caught up" text="New self-registrations will appear here." /> : (
        <ul className="space-y-3">
          {data.items.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-soft">
              <UserAvatar name={u.full_name} src={u.profile_image} className="size-12" />
              <div className="min-w-0 flex-1"><p className="font-medium">{u.full_name}</p><p className="text-sm text-muted-foreground">{u.email}</p>{u.membership_info && <p className="text-xs text-stone">{u.membership_info}</p>}<p className="text-xs text-stone">Registered {timeAgo(u.created_at)}</p></div>
              <div className="flex gap-2">
                <Button onClick={() => approve.mutate(u.id)} disabled={approve.isPending}><Check className="size-4" />Approve</Button>
                <Button variant="outline" onClick={() => reject.mutate(u.id)} disabled={reject.isPending}><X className="size-4" />Reject</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
