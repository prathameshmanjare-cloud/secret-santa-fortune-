import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Eye, EyeOff, ShieldAlert, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { EmptyState, ErrorState, PageHeader, PageLoader, timeAgo } from '@/components/common'
import { ConfirmDialog, NativeSelect } from '@/components/common/Confirm'
import { adminApi, publicApi } from '@/services'
import { apiError } from '@/services/api'
import { usePageTitle } from '@/hooks'
import type { Report } from '@/types'

export default function Reports() {
  usePageTitle('Message reports')
  const qc = useQueryClient()
  const [status, setStatus] = useState('OPEN')
  const policy = useQuery({ queryKey: ['policy'], queryFn: publicApi.policy })
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['admin', 'reports', status], queryFn: () => adminApi.reports(status || undefined) })
  const [disclose, setDisclose] = useState<Report | null>(null); const [why, setWhy] = useState(''); const [revealed, setRevealed] = useState<Record<number, string>>({})
  const act = useMutation({ mutationFn: ({ id, action }: { id: number; action: string }) => adminApi.actOnReport(id, action), onSuccess: () => { toast.success('Report updated'); qc.invalidateQueries({ queryKey: ['admin'] }) }, onError: (e) => toast.error(apiError(e).message) })
  const reveal = useMutation({
    mutationFn: () => adminApi.disclose(disclose!.id, why),
    onSuccess: (r) => { setRevealed({ ...revealed, [disclose!.id]: `${r.sender_name} (${r.sender_email})` }); setDisclose(null); setWhy(''); qc.invalidateQueries({ queryKey: ['admin'] }) },
    onError: (e) => toast.error(apiError(e).message),
  })
  return (
    <div>
      <PageHeader title="Message reports" subtitle="You only ever see messages that members report." actions={<NativeSelect value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status"><option value="OPEN">Open</option><option value="ACTIONED">Actioned</option><option value="DISMISSED">Dismissed</option><option value="">All</option></NativeSelect>} />
      <p className="mb-4 flex gap-2 rounded-2xl border border-gold/40 bg-white p-3 text-sm text-ink/80"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-gold" />{policy.data?.policy}</p>
      {isLoading ? <PageLoader /> : error || !data ? <ErrorState error={error} retry={refetch} /> : data.items.length === 0 ? <EmptyState icon={ShieldAlert} title="No reports" text="Nothing needs moderation." /> : (
        <ul className="space-y-3">
          {data.items.map((r) => (
            <li key={r.id} className="rounded-2xl border border-border bg-card p-4 shadow-soft">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone"><span>Reported {timeAgo(r.created_at)}</span><span className="rounded-full bg-sand px-2 py-0.5 font-medium">{r.status.toLowerCase()}{r.action ? ` · ${r.action.toLowerCase().replace('_', ' ')}` : ''}</span></div>
              <blockquote className="mt-2 rounded-xl bg-sand p-3 text-sm italic">“{r.message}”</blockquote>
              <p className="mt-2 text-sm"><span className="text-stone">Reason:</span> {r.reason}</p>
              {revealed[r.id] ? <p className="mt-2 flex items-center gap-2 text-sm font-medium text-burgundy"><Eye className="size-4" />Sender: {revealed[r.id]}</p> : r.identity_disclosed ? <p className="mt-2 text-xs text-stone">Sender identity was disclosed for this report (audited).</p> : null}
              {r.status === 'OPEN' && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => act.mutate({ id: r.id, action: 'DISMISS' })}>Dismiss</Button>
                  <Button size="sm" variant="outline" onClick={() => act.mutate({ id: r.id, action: 'HIDE_MESSAGE' })}>Hide message</Button>
                  <Button size="sm" onClick={() => act.mutate({ id: r.id, action: 'WARN_SENDER' })}>Remove &amp; warn sender</Button>
                  {!revealed[r.id] && <Button size="sm" variant="ghost" onClick={() => setDisclose(r)}><EyeOff className="size-4" />Disclose sender…</Button>}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog open={!!disclose} onClose={() => setDisclose(null)} title="Disclose the sender?" destructive confirmLabel="Disclose (audited)" busy={reveal.isPending} disabled={why.trim().length < 10} onConfirm={() => reveal.mutate()}
        description="This breaks the sender’s anonymity for this reported message only. Do it only to investigate a genuine policy violation. Your justification is written to the audit log.">
        <Textarea rows={3} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Justification (min 10 characters)" maxLength={500} />
      </ConfirmDialog>
    </div>
  )
}
