import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, Loader2, Pencil, Plus, Search, Upload, UserX } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ErrorState, Field, PageHeader, PageLoader, UserAvatar } from '@/components/common'
import { ConfirmDialog, NativeSelect } from '@/components/common/Confirm'
import { adminApi } from '@/services'
import { apiError } from '@/services/api'
import { downloadBlob } from '@/utils/format'
import { usePageTitle } from '@/hooks'
import type { AdminMember, ImportResult } from '@/types'

function MemberDialog({ member, open, onClose }: { member: AdminMember | null; open: boolean; onClose: () => void }) {
  const qc = useQueryClient()
  const [f, setF] = useState({ full_name: '', email: '', membership_info: '', role: 'MEMBER', is_active: true, is_eligible: true })
  const [err, setErr] = useState<Record<string, string>>({})
  useEffect(() => { if (open) { setErr({}); setF(member ? { full_name: member.full_name, email: member.email, membership_info: member.membership_info ?? '', role: member.role, is_active: member.is_active, is_eligible: member.is_eligible } : { full_name: '', email: '', membership_info: '', role: 'MEMBER', is_active: true, is_eligible: true }) } }, [open, member])
  const save = useMutation({
    mutationFn: () => member
      ? adminApi.updateMember(member.id, { full_name: f.full_name, membership_info: f.membership_info || null, role: f.role, is_active: f.is_active, is_eligible: f.is_eligible })
      : adminApi.createMember({ full_name: f.full_name, email: f.email.trim(), membership_info: f.membership_info || undefined, role: f.role as 'MEMBER' | 'ADMIN' }),
    onSuccess: () => { toast.success(member ? 'Member updated' : 'Member added'); qc.invalidateQueries({ queryKey: ['admin'] }); onClose() },
    onError: (e) => { const x = apiError(e); setErr({ ...x.fields, _: x.message }) },
  })
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{member ? 'Edit member' : 'Add participant'}</DialogTitle><DialogDescription>{member ? member.email : 'Added members are approved immediately.'}</DialogDescription></DialogHeader>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
          <Field label="Full name" error={err.full_name}><Input value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} required /></Field>
          <Field label="Email" hint={member ? 'Login email can’t be changed' : 'Sign-in codes are sent here'} error={err.email}><Input type="email" value={f.email} disabled={!!member} onChange={(e) => setF({ ...f, email: e.target.value })} required /></Field>
          <Field label="Rotaract membership"><Input value={f.membership_info} onChange={(e) => setF({ ...f, membership_info: e.target.value })} /></Field>
          <Field label="Role"><NativeSelect className="w-full" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}><option value="MEMBER">Member</option><option value="ADMIN">Admin</option></NativeSelect></Field>
          {member && (<>
            <label className="flex items-center justify-between rounded-xl bg-sand p-3 text-sm">Account active<Switch checked={f.is_active} onCheckedChange={(v) => setF({ ...f, is_active: v })} /></label>
            <label className="flex items-center justify-between rounded-xl bg-sand p-3 text-sm">Take part in the draw<Switch checked={f.is_eligible} onCheckedChange={(v) => setF({ ...f, is_eligible: v })} /></label>
          </>)}
          {err._ && <p role="alert" className="text-sm text-destructive">{err._}</p>}
          <DialogFooter><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" disabled={save.isPending}>{save.isPending && <Loader2 className="animate-spin" />}Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

const statusTone = { APPROVED: 'bg-emerald-100 text-emerald-800', PENDING: 'bg-amber-100 text-amber-800', REJECTED: 'bg-red-100 text-red-800' } as const

export default function Members() {
  usePageTitle('Members')
  const qc = useQueryClient()
  const [q, setQ] = useState(''); const [dq, setDq] = useState(''); const [status, setStatus] = useState(''); const [page, setPage] = useState(1)
  const [dialog, setDialog] = useState<{ open: boolean; member: AdminMember | null }>({ open: false, member: null })
  const [remove, setRemove] = useState<AdminMember | null>(null)
  const [imp, setImp] = useState<ImportResult | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  useEffect(() => { const t = setTimeout(() => { setDq(q); setPage(1) }, 300); return () => clearTimeout(t) }, [q])
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['admin', 'members', dq, status, page], queryFn: () => adminApi.members({ q: dq || undefined, status: status || undefined, page, page_size: 15 }), placeholderData: (p) => p })
  const deact = useMutation({ mutationFn: (id: number) => adminApi.deactivate(id), onSuccess: () => { toast.success('Member deactivated'); setRemove(null); qc.invalidateQueries({ queryKey: ['admin'] }) }, onError: (e) => { toast.error(apiError(e).message); setRemove(null) } })
  const importer = useMutation({ mutationFn: adminApi.importCsv, onSuccess: (r) => { setImp(r); qc.invalidateQueries({ queryKey: ['admin'] }) }, onError: (e) => toast.error(apiError(e).message) })
  const exportCsv = async () => { try { downloadBlob(await adminApi.exportCsv(), 'secret-santa-members.csv') } catch (e) { toast.error(apiError(e).message) } }

  return (
    <div>
      <PageHeader title="Members" subtitle={data ? `${data.total} total` : undefined} actions={<>
        <Button variant="outline" onClick={exportCsv}><Download className="size-4" />Export</Button>
        <Button variant="outline" onClick={() => fileRef.current?.click()} disabled={importer.isPending}>{importer.isPending ? <Loader2 className="animate-spin" /> : <Upload className="size-4" />}Import CSV</Button>
        <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) importer.mutate(f); e.target.value = '' }} />
        <Button onClick={() => setDialog({ open: true, member: null })}><Plus className="size-4" />Add member</Button></>} />
      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative min-w-52 flex-1"><Search className="absolute left-3 top-3 size-4 text-stone" /><Input className="h-10 pl-9" placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search members" /></div>
        <NativeSelect value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }} aria-label="Filter by status"><option value="">All statuses</option><option value="APPROVED">Approved</option><option value="PENDING">Pending</option><option value="REJECTED">Rejected</option></NativeSelect>
      </div>
      {isLoading ? <PageLoader /> : error || !data ? <ErrorState error={error} retry={refetch} /> : (
        <>
          <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-soft">
            <ul className="divide-y divide-border">
              {data.items.length === 0 && <li className="p-8 text-center text-sm text-muted-foreground">No members match.</li>}
              {data.items.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center gap-3 p-3.5">
                  <UserAvatar name={m.full_name} src={m.profile_image} />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 font-medium">{m.full_name}{m.role === 'ADMIN' && <Badge className="bg-burgundy text-ivory">Admin</Badge>}{!m.is_active && <Badge variant="outline">Inactive</Badge>}</p>
                    <p className="truncate text-sm text-muted-foreground">{m.email}</p>
                  </div>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusTone[m.registration_status]}`}>{m.registration_status.toLowerCase()}</span>
                  {m.is_eligible && <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-medium text-burgundy-dark">in draw</span>}
                  <Button size="icon" variant="ghost" aria-label={`Edit ${m.full_name}`} onClick={() => setDialog({ open: true, member: m })}><Pencil className="size-4" /></Button>
                  {m.is_active && <Button size="icon" variant="ghost" aria-label={`Deactivate ${m.full_name}`} onClick={() => setRemove(m)}><UserX className="size-4 text-destructive" /></Button>}
                </li>
              ))}
            </ul>
          </div>
          <div className="mt-4 flex items-center justify-between text-sm">
            <span className="text-ivory/80">Page {data.page} of {Math.max(1, Math.ceil(data.total / data.page_size))}</span>
            <div className="flex gap-2"><Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button><Button variant="outline" size="sm" disabled={page * data.page_size >= data.total} onClick={() => setPage(page + 1)}>Next</Button></div>
          </div>
        </>
      )}
      <MemberDialog member={dialog.member} open={dialog.open} onClose={() => setDialog({ open: false, member: null })} />
      <ConfirmDialog open={!!remove} onClose={() => setRemove(null)} title="Deactivate member?" destructive confirmLabel="Deactivate" busy={deact.isPending}
        description={`${remove?.full_name} will no longer be able to sign in. If a draw is locked and they are part of it, use the exceptional reassignment on the Draw page instead.`} onConfirm={() => remove && deact.mutate(remove.id)} />
      <Dialog open={!!imp} onOpenChange={(o) => !o && setImp(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Import complete</DialogTitle><DialogDescription>{imp?.created} added · {imp?.skipped.length} skipped · {imp?.errors.length} with errors</DialogDescription></DialogHeader>
          <div className="max-h-64 space-y-1 overflow-y-auto text-sm">
            {imp?.skipped.map((s) => <p key={`s${s.row}`} className="text-amber-700">Row {s.row}: {s.email} — {s.reason}</p>)}
            {imp?.errors.map((s) => <p key={`e${s.row}`} className="text-destructive">Row {s.row}: {s.error}</p>)}
          </div>
          <DialogFooter><Button onClick={() => setImp(null)}>Done</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
