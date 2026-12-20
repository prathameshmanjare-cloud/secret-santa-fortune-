import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, CheckCircle2, Circle, Dices, Loader2, Lock, ShieldCheck, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Card2, ErrorState, LinkButton, PageHeader, PageLoader, timeAgo } from '@/components/common'
import { ConfirmDialog } from '@/components/common/Confirm'
import { adminApi } from '@/services'
import { apiError } from '@/services/api'
import { usePageTitle } from '@/hooks'
import type { ReassignPreview } from '@/types'

function Reassign({ revealed }: { revealed: boolean }) {
  const qc = useQueryClient()
  const members = useQuery({ queryKey: ['admin', 'members', 'eligible-picker'], queryFn: () => adminApi.members({ status: 'APPROVED', page_size: 100 }) })
  const [remove, setRemove] = useState<number[]>([]); const [reason, setReason] = useState(''); const [text, setText] = useState('')
  const [preview, setPreview] = useState<ReassignPreview | null>(null)
  const body = (dry: boolean) => ({ remove_user_ids: remove, reason, confirm: !dry, confirmation_text: text || undefined, dry_run: dry })
  const dry = useMutation({ mutationFn: () => adminApi.reassign(body(true)), onSuccess: setPreview, onError: (e) => toast.error(apiError(e).message) })
  const run = useMutation({
    mutationFn: () => adminApi.reassign(body(false)),
    onSuccess: () => { toast.success('A complete new allocation was generated. Old one archived in history.'); setPreview(null); setRemove([]); setReason(''); setText(''); qc.invalidateQueries({ queryKey: ['admin'] }) },
    onError: (e) => toast.error(apiError(e).message),
  })
  const eligible = (members.data?.items ?? []).filter((m) => m.is_eligible)
  const needPhrase = preview?.required_confirmation_text
  return (
    <Card2 className="border-amber-300/70">
      <h2 className="flex items-center gap-2 font-display text-lg text-burgundy"><AlertTriangle className="size-5 text-amber-600" />Exceptional reassignment</h2>
      <p className="mt-1 text-sm text-muted-foreground">Use only if a participant must be removed after locking{revealed ? ' — the names are already revealed, so everyone will be affected' : ''}. This creates a <strong>complete new allocation</strong>; the previous one is kept in history.</p>
      <p className="mt-4 text-sm font-medium">Who is leaving? <span className="font-normal text-muted-foreground">(optional)</span></p>
      <div className="mt-2 flex max-h-44 flex-wrap gap-1.5 overflow-y-auto">
        {eligible.map((m) => { const on = remove.includes(m.id); return <button key={m.id} type="button" onClick={() => setRemove(on ? remove.filter((x) => x !== m.id) : [...remove, m.id])} aria-pressed={on} className={`rounded-full border px-3 py-1 text-xs ${on ? 'border-burgundy bg-burgundy text-ivory' : 'border-border bg-white hover:border-gold'}`}>{m.full_name}</button> })}
      </div>
      <Textarea className="mt-4" rows={2} placeholder={`Reason for the audit log (min ${revealed ? 20 : 10} characters)`} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
      <Button className="mt-3" variant="outline" disabled={dry.isPending} onClick={() => dry.mutate()}>{dry.isPending && <Loader2 className="animate-spin" />}Preview consequences</Button>
      <ConfirmDialog open={!!preview} onClose={() => setPreview(null)} title="Confirm exceptional reassignment" destructive confirmLabel="Reassign everyone" busy={run.isPending}
        disabled={reason.trim().length < (revealed ? 20 : 10) || (!!needPhrase && text !== needPhrase)} onConfirm={() => run.mutate()}
        description={preview?.message}>
        <ul className="space-y-1 rounded-xl bg-sand p-3 text-sm"><li>Participants after change: <strong>{preview?.participants_after}</strong></li><li>Removed: <strong>{preview?.removed}</strong></li></ul>
        {reason.trim().length < (revealed ? 20 : 10) && <p className="text-xs text-destructive">Add a longer reason above first.</p>}
        {needPhrase && <div><p className="mb-1 text-sm">Type <code className="rounded bg-sand px-1.5 py-0.5 text-xs">{needPhrase}</code> to confirm</p><Input value={text} onChange={(e) => setText(e.target.value)} /></div>}
      </ConfirmDialog>
    </Card2>
  )
}

export default function Draw() {
  usePageTitle('Draw management')
  const qc = useQueryClient()
  const { data: s, isLoading, error, refetch } = useQuery({ queryKey: ['admin', 'draw'], queryFn: adminApi.drawStatus })
  const [confirm, setConfirm] = useState<'regen' | 'lock' | null>(null)
  const done = (msg: string) => { toast.success(msg); setConfirm(null); qc.invalidateQueries({ queryKey: ['admin'] }) }
  const fail = (e: unknown) => { toast.error(apiError(e).message); setConfirm(null) }
  const gen = useMutation({ mutationFn: (re: boolean) => adminApi.generate(re), onSuccess: (r) => done(r.message), onError: fail })
  const lock = useMutation({ mutationFn: adminApi.lock, onSuccess: (r) => done(r.message), onError: fail })
  if (isLoading) return <PageLoader />
  if (error || !s) return <ErrorState error={error} retry={refetch} />
  const v = s.validation
  const steps = [
    { n: 1, t: 'Generate', done: s.has_allocation }, { n: 2, t: 'Validate', done: s.has_allocation && v.valid }, { n: 3, t: 'Lock', done: s.allocation_locked }, { n: 4, t: 'Reveal', done: s.reveal_enabled },
  ]
  return (
    <div className="space-y-5">
      <PageHeader title="Draw management" subtitle="The draw is generated with a cryptographically secure shuffle. Nobody — including you — can see who has whom." />
      <ol className="grid grid-cols-4 gap-2">
        {steps.map((st) => <li key={st.n} className={`rounded-xl border p-2.5 text-center text-xs sm:text-sm ${st.done ? 'border-emerald-300 bg-emerald-50 text-emerald-800' : 'border-border bg-card text-muted-foreground'}`}>{st.done ? <CheckCircle2 className="mx-auto mb-1 size-5" /> : <Circle className="mx-auto mb-1 size-5" />}{st.t}</li>)}
      </ol>

      <div className="grid gap-5 md:grid-cols-2">
        <Card2>
          <h2 className="font-display text-lg text-burgundy">Participants</h2>
          <p className="mt-2 font-display text-5xl text-burgundy">{s.eligible_count}</p>
          <p className="text-sm text-muted-foreground">eligible (approved, active, opted in). Minimum {s.min_required}.</p>
          {s.pending_registrations > 0 && <p className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-800"><AlertTriangle className="mt-0.5 size-4 shrink-0" />{s.pending_registrations} registration(s) are still pending and will NOT be in the draw. <LinkButton to="/admin/registrations" variant="link" className="h-auto p-0">Review</LinkButton></p>}
        </Card2>
        <Card2>
          <h2 className="flex items-center gap-2 font-display text-lg text-burgundy"><ShieldCheck className="size-5 text-gold" />Allocation validation</h2>
          {!v.has_allocation ? <p className="mt-3 text-sm text-muted-foreground">No draw generated yet. Validation runs automatically after generation.</p> : (
            <ul className="mt-3 space-y-2 text-sm">
              {v.checks.map((c) => <li key={c.rule} className="flex items-start gap-2">{c.passed ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" /> : <XCircle className="mt-0.5 size-4 shrink-0 text-destructive" />}{c.rule}</li>)}
              {v.stale_reasons.map((r) => <li key={r} className="flex items-start gap-2 text-amber-800"><AlertTriangle className="mt-0.5 size-4 shrink-0" />{r}. {s.allocation_locked ? 'Use exceptional reassignment.' : 'Regenerate the draw.'}</li>)}
            </ul>
          )}
        </Card2>
      </div>

      {!s.allocation_locked && (
        <Card2>
          <h2 className="font-display text-lg text-burgundy">Actions</h2>
          <div className="mt-3 flex flex-wrap gap-3">
            <Button size="lg" className="h-11" disabled={!s.can_generate || gen.isPending} onClick={() => (s.has_allocation ? setConfirm('regen') : gen.mutate(false))}>{gen.isPending ? <Loader2 className="animate-spin" /> : <Dices />}{s.has_allocation ? 'Regenerate draw' : 'Generate Secret Santa Draw'}</Button>
            <Button size="lg" variant="outline" className="h-11" disabled={!s.can_lock} onClick={() => setConfirm('lock')}><Lock />Lock allocation</Button>
          </div>
          {!s.can_generate && <p className="mt-3 text-sm text-destructive">You need at least {s.min_required} eligible participants.</p>}
          <p className="mt-3 text-xs text-muted-foreground">Locking freezes the draw. Revealing is a separate, later step.</p>
        </Card2>
      )}
      {s.allocation_locked && (
        <Card2 className="flex flex-wrap items-center justify-between gap-3 bg-accent/30">
          <p className="flex items-center gap-2 text-sm"><Lock className="size-4 text-burgundy" />Allocation is locked. Regeneration is disabled.</p>
          {!s.reveal_enabled && <LinkButton to="/admin/reveal">Go to reveal</LinkButton>}
        </Card2>
      )}
      {s.can_reassign && <Reassign revealed={s.reveal_enabled} />}

      {s.history.length > 0 && (
        <Card2>
          <h2 className="font-display text-lg text-burgundy">Draw history</h2>
          <p className="text-xs text-muted-foreground">Counts only — pairings are never displayed.</p>
          <ul className="mt-3 divide-y divide-border text-sm">
            {s.history.map((h) => <li key={h.batch_id} className="flex flex-wrap items-center justify-between gap-2 py-2.5"><span>{h.participants} participants · {timeAgo(h.created_at)}</span><span className={h.active ? 'font-medium text-emerald-700' : 'text-muted-foreground'}>{h.active ? 'Active' : `Archived${h.reason ? ` — ${h.reason}` : ''}`}</span></li>)}
          </ul>
        </Card2>
      )}

      <ConfirmDialog open={confirm === 'regen'} onClose={() => setConfirm(null)} title="Replace the current draw?" confirmLabel="Regenerate" busy={gen.isPending} onConfirm={() => gen.mutate(true)}
        description="A brand-new random allocation will be created. The existing one is archived in history. Allowed only before locking." />
      <ConfirmDialog open={confirm === 'lock'} onClose={() => setConfirm(null)} title="Lock the allocation?" confirmLabel="Lock allocation" busy={lock.isPending} onConfirm={() => lock.mutate()}
        description="After locking, the draw can’t be regenerated or edited normally. Members still can’t see their recipients until you enable the reveal." />
    </div>
  )
}
