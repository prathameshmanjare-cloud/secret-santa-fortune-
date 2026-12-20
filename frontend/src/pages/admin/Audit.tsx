import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { ErrorState, PageHeader, PageLoader } from '@/components/common'
import { NativeSelect } from '@/components/common/Confirm'
import { adminApi } from '@/services'
import { asDate } from '@/utils/format'
import { usePageTitle } from '@/hooks'

const GROUPS = [['', 'All actions'], ['draw', 'Draw'], ['member', 'Members'], ['registration', 'Registrations'], ['moderation', 'Moderation'], ['event', 'Event settings'], ['announcement', 'Announcements']]

export default function Audit() {
  usePageTitle('Audit logs')
  const [action, setAction] = useState(''); const [page, setPage] = useState(1)
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['admin', 'audit', action, page], queryFn: () => adminApi.audit({ action: action || undefined, page, page_size: 20 }), placeholderData: (p) => p })
  return (
    <div>
      <PageHeader title="Audit logs" subtitle="Every admin action, with who and when." actions={<NativeSelect value={action} onChange={(e) => { setAction(e.target.value); setPage(1) }} aria-label="Filter">{GROUPS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</NativeSelect>} />
      {isLoading ? <PageLoader /> : error || !data ? <ErrorState error={error} retry={refetch} /> : (
        <>
          <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-soft">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-border bg-sand/70 text-xs uppercase tracking-wide text-stone"><tr><th className="p-3">When</th><th className="p-3">Admin</th><th className="p-3">Action</th><th className="p-3">Record</th><th className="p-3">Details</th></tr></thead>
              <tbody className="divide-y divide-border">
                {data.items.map((l) => (
                  <tr key={l.id} className="align-top">
                    <td className="whitespace-nowrap p-3 text-muted-foreground">{asDate(l.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</td>
                    <td className="p-3">{l.admin_name ?? 'System'}</td>
                    <td className="p-3 font-mono text-xs text-burgundy">{l.action}</td>
                    <td className="p-3 text-muted-foreground">{l.entity_type}{l.entity_id ? ` #${l.entity_id}` : ''}</td>
                    <td className="max-w-xs p-3 text-xs text-muted-foreground"><code className="break-words">{l.metadata && Object.keys(l.metadata).length ? JSON.stringify(l.metadata) : '—'}</code></td>
                  </tr>
                ))}
                {data.items.length === 0 && <tr><td colSpan={5} className="p-8 text-center text-muted-foreground">No entries.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex items-center justify-between text-sm"><span className="text-muted-foreground">{data.total} entries</span><div className="flex gap-2"><Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button><Button variant="outline" size="sm" disabled={page * data.page_size >= data.total} onClick={() => setPage(page + 1)}>Next</Button></div></div>
        </>
      )}
    </div>
  )
}
