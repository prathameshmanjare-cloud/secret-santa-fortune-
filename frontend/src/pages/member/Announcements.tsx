import { useQuery } from '@tanstack/react-query'
import { Megaphone } from 'lucide-react'
import { EmptyState, ErrorState, PageHeader, PageLoader, timeAgo } from '@/components/common'
import { memberApi } from '@/services'
import { usePageTitle } from '@/hooks'

export default function Announcements() {
  usePageTitle('Announcements')
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['announcements'], queryFn: memberApi.announcements })
  if (isLoading) return <PageLoader />
  if (error || !data) return <ErrorState error={error} retry={refetch} />
  return (
    <div>
      <PageHeader title="Announcements" subtitle="News from your club admins." />
      {data.length === 0 ? <EmptyState icon={Megaphone} title="No announcements yet" /> : (
        <ul className="space-y-3">
          {data.map((a) => (
            <li key={a.id} className="rounded-2xl border border-border bg-card p-5 shadow-soft">
              <p className="font-display text-lg text-burgundy">{a.title}</p>
              <p className="text-xs text-stone">{timeAgo(a.created_at)}</p>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed">{a.content}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
