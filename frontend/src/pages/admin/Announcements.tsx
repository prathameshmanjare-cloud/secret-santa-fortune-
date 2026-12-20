import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlarmClock, Loader2, Megaphone, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { EmptyState, ErrorState, Field, PageHeader, PageLoader, timeAgo } from '@/components/common'
import { ConfirmDialog } from '@/components/common/Confirm'
import { adminApi } from '@/services'
import { apiError } from '@/services/api'
import { usePageTitle } from '@/hooks'
import type { Announcement } from '@/types'

export default function Announcements() {
  usePageTitle('Announcements')
  const qc = useQueryClient()
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['admin', 'announcements'], queryFn: adminApi.announcements })
  const [edit, setEdit] = useState<{ open: boolean; item: Announcement | null; reminder?: boolean }>({ open: false, item: null })
  const [del, setDel] = useState<Announcement | null>(null)
  const [f, setF] = useState({ title: '', content: '', notify: true })
  const open = (item: Announcement | null, reminder = false) => { setF(item ? { title: item.title, content: item.content, notify: false } : { title: '', content: '', notify: true }); setEdit({ open: true, item, reminder }) }
  const close = () => setEdit({ open: false, item: null })
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin', 'announcements'] })
  const save = useMutation({
    mutationFn: () => edit.reminder ? adminApi.reminder({ title: f.title, content: f.content }) : edit.item ? adminApi.editAnnouncement(edit.item.id, { title: f.title, content: f.content }) : adminApi.createAnnouncement(f),
    onSuccess: () => { toast.success(edit.reminder ? 'Reminder sent to all members' : edit.item ? 'Announcement updated' : 'Announcement published'); refresh(); close() },
    onError: (e) => toast.error(apiError(e).message),
  })
  const remove = useMutation({ mutationFn: (id: number) => adminApi.deleteAnnouncement(id), onSuccess: () => { toast.success('Deleted'); setDel(null); refresh() }, onError: (e) => toast.error(apiError(e).message) })
  if (isLoading) return <PageLoader />
  if (error || !data) return <ErrorState error={error} retry={refetch} />
  return (
    <div>
      <PageHeader title="Announcements" actions={<><Button variant="outline" onClick={() => open(null, true)}><AlarmClock className="size-4" />Send reminder</Button><Button onClick={() => open(null)}><Plus className="size-4" />New announcement</Button></>} />
      {data.length === 0 ? <EmptyState icon={Megaphone} title="No announcements" text="Publish one and every member is notified." /> : (
        <ul className="space-y-3">
          {data.map((a) => (
            <li key={a.id} className="flex gap-3 rounded-2xl border border-border bg-card p-4 shadow-soft">
              <div className="min-w-0 flex-1"><p className="font-display text-lg text-burgundy">{a.title}</p><p className="text-xs text-stone">{timeAgo(a.created_at)}</p><p className="mt-1 whitespace-pre-line text-sm">{a.content}</p></div>
              <Button size="icon" variant="ghost" aria-label="Edit" onClick={() => open(a)}><Pencil className="size-4" /></Button>
              <Button size="icon" variant="ghost" aria-label="Delete" onClick={() => setDel(a)}><Trash2 className="size-4 text-destructive" /></Button>
            </li>
          ))}
        </ul>
      )}
      <Dialog open={edit.open} onOpenChange={(o) => !o && close()}>
        <DialogContent>
          <DialogHeader><DialogTitle>{edit.reminder ? 'Send an event reminder' : edit.item ? 'Edit announcement' : 'New announcement'}</DialogTitle><DialogDescription>{edit.reminder ? 'Sent as an in-app notification to every approved member.' : 'Visible to all members.'}</DialogDescription></DialogHeader>
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
            <Field label="Title"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} required minLength={2} maxLength={160} /></Field>
            <Field label="Message"><Textarea rows={5} value={f.content} onChange={(e) => setF({ ...f, content: e.target.value })} required minLength={2} maxLength={5000} /></Field>
            {!edit.item && !edit.reminder && <label className="flex items-center justify-between rounded-xl bg-sand p-3 text-sm">Notify all members<Switch checked={f.notify} onCheckedChange={(v) => setF({ ...f, notify: v })} /></label>}
            <DialogFooter><Button type="button" variant="ghost" onClick={close}>Cancel</Button><Button type="submit" disabled={save.isPending}>{save.isPending && <Loader2 className="animate-spin" />}{edit.reminder ? 'Send' : 'Publish'}</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} title="Delete announcement?" destructive confirmLabel="Delete" busy={remove.isPending} description={del?.title} onConfirm={() => del && remove.mutate(del.id)} />
    </div>
  )
}
