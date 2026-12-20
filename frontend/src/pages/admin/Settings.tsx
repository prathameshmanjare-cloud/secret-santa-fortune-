import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Save } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Card2, ErrorState, Field, PageHeader, PageLoader } from '@/components/common'
import { adminApi } from '@/services'
import { apiError } from '@/services/api'
import { toLocalInput } from '@/utils/format'
import { usePageTitle } from '@/hooks'

export default function Settings() {
  usePageTitle('Event settings')
  const qc = useQueryClient()
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['admin', 'settings'], queryFn: adminApi.settings })
  const [f, setF] = useState({ event_name: '', description: '', venue: '', gift_budget: '500', event_date: '', registration_close: '', gift_photo_deadline: '', registration_open: true, invitation_code: '' })
  const [err, setErr] = useState<Record<string, string>>({})
  useEffect(() => { if (data) setF({ event_name: data.event_name, description: data.description ?? '', venue: data.venue ?? '', gift_budget: String(Number(data.gift_budget)), event_date: toLocalInput(data.event_date), registration_close: toLocalInput(data.registration_close), gift_photo_deadline: toLocalInput(data.gift_photo_deadline), registration_open: data.registration_open, invitation_code: data.invitation_code }) }, [data])
  const save = useMutation({
    mutationFn: () => adminApi.saveSettings({
      event_name: f.event_name, description: f.description, venue: f.venue, gift_budget: Number(f.gift_budget), registration_open: f.registration_open, invitation_code: f.invitation_code,
      ...(f.event_date ? { event_date: new Date(f.event_date).toISOString() } : { clear_event_date: true }),
      ...(f.gift_photo_deadline ? { gift_photo_deadline: new Date(f.gift_photo_deadline).toISOString() } : { clear_gift_photo_deadline: true }),
      ...(f.registration_close ? { registration_close: new Date(f.registration_close).toISOString() } : { clear_registration_close: true }),
    }),
    onSuccess: () => { toast.success('Settings saved'); setErr({}); qc.invalidateQueries({ queryKey: ['admin'] }); qc.invalidateQueries({ queryKey: ['public-event'] }) },
    onError: (e) => { const x = apiError(e); setErr(x.fields); toast.error(x.message) },
  })
  if (isLoading) return <PageLoader />
  if (error || !data) return <ErrorState error={error} retry={refetch} />
  return (
    <div className="space-y-5">
      <PageHeader title="Event settings" subtitle="Leave the date empty to show “Something Magical Is Coming Soon.” on the countdown." />
      <Card2>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
          <Field label="Event title" error={err.event_name}><Input value={f.event_name} onChange={(e) => setF({ ...f, event_name: e.target.value })} required /></Field>
          <Field label="Description" error={err.description}><Textarea rows={4} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Event date & time" hint="Empty = TBD" error={err.event_date}><Input type="datetime-local" value={f.event_date} onChange={(e) => setF({ ...f, event_date: e.target.value })} /></Field>
            <Field label="Venue" error={err.venue}><Input value={f.venue} onChange={(e) => setF({ ...f, venue: e.target.value })} /></Field>
            <Field label="Gift budget (₹)" error={err.gift_budget}><Input type="number" min={1} step={1} value={f.gift_budget} onChange={(e) => setF({ ...f, gift_budget: e.target.value })} /></Field>
            <Field label="Registration deadline" hint="Empty = no deadline" error={err.registration_close}><Input type="datetime-local" value={f.registration_close} onChange={(e) => setF({ ...f, registration_close: e.target.value })} /></Field>
            <Field label="Gift photo deadline" hint="Givers can’t upload after this. Empty = no deadline" error={err.gift_photo_deadline}><Input type="datetime-local" value={f.gift_photo_deadline} onChange={(e) => setF({ ...f, gift_photo_deadline: e.target.value })} /></Field>
            <Field label="Invitation code" hint="Members need this to self-register" error={err.invitation_code}><Input className="font-mono uppercase tracking-widest" value={f.invitation_code} onChange={(e) => setF({ ...f, invitation_code: e.target.value })} /></Field>
          </div>
          <label className="flex items-center justify-between rounded-xl bg-sand p-3 text-sm"><span>Registration open<span className="block text-xs text-muted-foreground">Turn off to stop new sign-ups.</span></span><Switch checked={f.registration_open} onCheckedChange={(v) => setF({ ...f, registration_open: v })} /></label>
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border p-3 text-sm">
            <span>Draw: <strong>{data.allocation_locked ? 'locked' : 'open'}</strong></span><span>Reveal: <strong>{data.reveal_enabled ? 'enabled' : 'not yet'}</strong></span><span className="text-xs text-muted-foreground">Managed on the Draw and Reveal pages.</span>
          </div>
          <Button type="submit" size="lg" className="h-11" disabled={save.isPending}>{save.isPending ? <Loader2 className="animate-spin" /> : <Save />}Save settings</Button>
        </form>
      </Card2>
    </div>
  )
}
