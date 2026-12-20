import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Pencil, Plus, Save, Star, Trash2, ExternalLink } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Progress } from '@/components/ui/progress'
import { Switch } from '@/components/ui/switch'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Card2, ErrorState, Field, PageHeader, PageLoader } from '@/components/common'
import { TagInput } from '@/features/wishlist/TagInput'
import { wishlistApi } from '@/services'
import { apiError } from '@/services/api'
import { usePageTitle } from '@/hooks'
import type { Wishlist, WishlistItem } from '@/types'

type Draft = { title: string; description: string; product_url: string; priority: boolean }
const blank: Draft = { title: '', description: '', product_url: '', priority: false }

function ItemDialog({ open, item, onClose }: { open: boolean; item: WishlistItem | null; onClose: () => void }) {
  const qc = useQueryClient()
  const [d, setD] = useState<Draft>(blank)
  const [err, setErr] = useState<Record<string, string>>({})
  useEffect(() => { if (open) { setD(item ? { title: item.title, description: item.description ?? '', product_url: item.product_url ?? '', priority: item.priority } : blank); setErr({}) } }, [open, item])
  const save = useMutation({
    mutationFn: () => {
      const body = { title: d.title.trim(), description: d.description.trim() || null, product_url: d.product_url.trim() || null, priority: d.priority }
      return item ? wishlistApi.editItem(item.id, body) : wishlistApi.addItem(body)
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['wishlist'] }); qc.invalidateQueries({ queryKey: ['dashboard'] }); toast.success(item ? 'Gift idea updated' : 'Gift idea added'); onClose() },
    onError: (e) => { const x = apiError(e); setErr({ ...x.fields, _: x.message }) },
  })
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{item ? 'Edit gift idea' : 'Add a gift idea'}</DialogTitle><DialogDescription>Keep it within the club budget. Add a link if you have one.</DialogDescription></DialogHeader>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
          <Field label="What would you love?" error={err.title}><Input value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} required minLength={2} maxLength={160} /></Field>
          <Field label="Details (size, colour, edition…)" error={err.description}><Textarea value={d.description} onChange={(e) => setD({ ...d, description: e.target.value })} maxLength={1000} rows={3} /></Field>
          <Field label="Shopping link (optional)" error={err['product_url']}><Input type="url" inputMode="url" placeholder="https://" value={d.product_url} onChange={(e) => setD({ ...d, product_url: e.target.value })} /></Field>
          <label className="flex items-center justify-between rounded-xl bg-sand p-3 text-sm"><span className="flex items-center gap-2"><Star className="size-4 fill-gold text-gold" />Mark as high priority</span><Switch checked={d.priority} onCheckedChange={(v) => setD({ ...d, priority: v })} /></label>
          {err._ && !Object.keys(err).some((k) => k !== '_') && <p role="alert" className="text-sm text-destructive">{err._}</p>}
          <DialogFooter><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" disabled={save.isPending}>{save.isPending && <Loader2 className="animate-spin" />}Save idea</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export default function WishlistPage() {
  usePageTitle('My wishlist')
  const qc = useQueryClient()
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['wishlist'], queryFn: wishlistApi.mine })
  const [form, setForm] = useState<Wishlist | null>(null)
  const [dialog, setDialog] = useState<{ open: boolean; item: WishlistItem | null }>({ open: false, item: null })
  useEffect(() => { if (data && !form) setForm(data) }, [data, form])

  const saveProfile = useMutation({
    mutationFn: (w: Wishlist) => wishlistApi.saveProfile({ favourite_colours: w.favourite_colours, hobbies: w.hobbies, favourite_snacks: w.favourite_snacks, favourite_brands: w.favourite_brands, interests: w.interests, preferences: w.preferences, dislikes: w.dislikes }),
    onSuccess: (w) => { qc.setQueryData(['wishlist'], w); setForm(w); qc.invalidateQueries({ queryKey: ['dashboard'] }); toast.success('Wishlist saved ✨') },
    onError: (e) => toast.error(apiError(e).message),
  })
  const del = useMutation({
    mutationFn: (id: number) => wishlistApi.deleteItem(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['wishlist'] }); qc.invalidateQueries({ queryKey: ['dashboard'] }); toast.success('Removed') },
    onError: (e) => toast.error(apiError(e).message),
  })

  if (isLoading || !form) return error ? <ErrorState error={error} retry={refetch} /> : <PageLoader />
  const items = data?.items ?? []
  const pct = data?.completion_percent ?? 0
  const set = <K extends keyof Wishlist>(k: K, v: Wishlist[K]) => setForm({ ...form, [k]: v })

  return (
    <div className="space-y-5">
      <PageHeader title="My wishlist" subtitle="Help your Secret Santa choose something you’ll truly love." />
      <Card2>
        <div className="flex items-end justify-between"><p className="font-display text-lg text-burgundy">Wishlist completion</p><span className="font-display text-3xl text-burgundy">{pct}%</span></div>
        <Progress value={pct} className="mt-2" />
        <p className="mt-2 text-xs text-muted-foreground">Add 3–5 gift ideas and fill in your tastes to reach 100%.</p>
      </Card2>

      <Card2>
        <div className="mb-3 flex items-center justify-between">
          <div><h2 className="font-display text-lg text-burgundy">Gift ideas <span className="text-sm text-muted-foreground">({items.length}/5)</span></h2></div>
          <Button size="sm" disabled={items.length >= 5} onClick={() => setDialog({ open: true, item: null })}><Plus className="size-4" />Add idea</Button>
        </div>
        {items.length === 0 ? <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">No ideas yet. Add at least three so your Santa has options.</p> : (
          <ul className="space-y-2">
            {items.map((i) => (
              <li key={i.id} className="flex items-start gap-3 rounded-xl border border-border p-3">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 font-medium">{i.priority && <Star className="size-4 shrink-0 fill-gold text-gold" aria-label="High priority" />}<span className="truncate">{i.title}</span></p>
                  {i.description && <p className="text-sm text-muted-foreground">{i.description}</p>}
                  {i.product_url && <a href={i.product_url} target="_blank" rel="noopener noreferrer nofollow" className="mt-1 inline-flex items-center gap-1 text-xs text-burgundy underline underline-offset-4"><ExternalLink className="size-3" />Link</a>}
                </div>
                <Button size="icon" variant="ghost" aria-label={`Edit ${i.title}`} onClick={() => setDialog({ open: true, item: i })}><Pencil className="size-4" /></Button>
                <Button size="icon" variant="ghost" aria-label={`Delete ${i.title}`} onClick={() => del.mutate(i.id)}><Trash2 className="size-4 text-destructive" /></Button>
              </li>
            ))}
          </ul>
        )}
      </Card2>

      <Card2 className="space-y-4">
        <h2 className="font-display text-lg text-burgundy">About my tastes</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <TagInput label="Favourite colours" value={form.favourite_colours} onChange={(v) => set('favourite_colours', v)} placeholder="Burgundy, gold…" />
          <TagInput label="Hobbies" value={form.hobbies} onChange={(v) => set('hobbies', v)} placeholder="Reading, trekking…" />
          <TagInput label="Favourite snacks" value={form.favourite_snacks} onChange={(v) => set('favourite_snacks', v)} placeholder="Dark chocolate…" />
          <TagInput label="Favourite brands" value={form.favourite_brands} onChange={(v) => set('favourite_brands', v)} />
          <TagInput label="Interests" value={form.interests} onChange={(v) => set('interests', v)} placeholder="Music, art, tech…" />
        </div>
        <Field label="Gift preferences" hint="Practical or sentimental? Handmade or branded?"><Textarea rows={3} maxLength={2000} value={form.preferences ?? ''} onChange={(e) => set('preferences', e.target.value)} /></Field>
        <Field label="Things I dislike" hint="Allergies, scents, colours to avoid…"><Textarea rows={3} maxLength={2000} value={form.dislikes ?? ''} onChange={(e) => set('dislikes', e.target.value)} /></Field>
        <Button size="lg" className="h-11" disabled={saveProfile.isPending} onClick={() => saveProfile.mutate(form)}>{saveProfile.isPending ? <Loader2 className="animate-spin" /> : <Save />}Save changes</Button>
      </Card2>
      <ItemDialog open={dialog.open} item={dialog.item} onClose={() => setDialog({ open: false, item: null })} />
    </div>
  )
}
