import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { PartyPopper } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ErrorState, LinkButton, PageHeader, PageLoader } from '@/components/common'
import { ConfirmDialog } from '@/components/common/Confirm'
import { GiftBox } from '@/components/illustrations/GiftBox'
import { Snowfall } from '@/components/illustrations/Snowfall'
import { adminApi } from '@/services'
import { apiError } from '@/services/api'
import { usePageTitle } from '@/hooks'

export default function Reveal() {
  usePageTitle('Reveal Secret Santa')
  const qc = useQueryClient()
  const [ask, setAsk] = useState(false)
  const { data: s, isLoading, error, refetch } = useQuery({ queryKey: ['admin', 'draw'], queryFn: adminApi.drawStatus })
  const reveal = useMutation({
    mutationFn: adminApi.reveal,
    onSuccess: (r) => { toast.success(r.message); setAsk(false); qc.invalidateQueries({ queryKey: ['admin'] }) },
    onError: (e) => { toast.error(apiError(e).message); setAsk(false) },
  })
  if (isLoading) return <PageLoader />
  if (error || !s) return <ErrorState error={error} retry={refetch} />
  const state = s.reveal_enabled ? 'revealed' : s.allocation_locked ? 'ready' : 'waiting'
  return (
    <div>
      <PageHeader title="Mystery reveal" subtitle="Givers learn their recipient here. Secret Santas are revealed in person on event day with Live reveal." />
      <section className="bg-burgundy-deep relative overflow-hidden rounded-3xl p-8 text-center text-ivory shadow-lift">
        <Snowfall count={12} />
        <div className="relative">
          <div className="bob mx-auto w-48"><GiftBox open={state === 'revealed'} locked={state !== 'revealed'} tone="gold" /></div>
          {state === 'waiting' && <><h2 className="mt-4 font-display text-2xl">Not ready yet</h2><p className="mt-1 text-sm text-ivory/75">Generate and lock the draw first.</p><LinkButton to="/admin/draw" className="mt-5 bg-gold text-burgundy-dark hover:bg-gold/90">Go to draw management</LinkButton></>}
          {state === 'ready' && <><h2 className="mt-4 font-display text-2xl">The allocation is locked and sealed</h2><p className="mx-auto mt-1 max-w-md text-sm text-ivory/75">Pressing reveal lets every participant open their gift and see their recipient. Everyone gets a notification. This cannot be undone.</p>
            <Button size="lg" className="mt-6 h-12 bg-gold px-8 text-base text-burgundy-dark hover:bg-gold/90" onClick={() => setAsk(true)}><PartyPopper />Reveal Secret Santa</Button></>}
          {state === 'revealed' && <><h2 className="mt-4 font-display text-2xl">The secret is out! 🎉</h2><p className="mt-1 text-sm text-ivory/75">Givers can now open their gifts and upload gift photos.</p></>}
        </div>
      </section>
      <ConfirmDialog open={ask} onClose={() => setAsk(false)} title="Reveal to everyone now?" confirmLabel="Yes, reveal" busy={reveal.isPending} onConfirm={() => reveal.mutate()}
        description={`${s.eligible_count} participants will be notified and can immediately see their recipient. This is permanent.`} />
    </div>
  )
}
