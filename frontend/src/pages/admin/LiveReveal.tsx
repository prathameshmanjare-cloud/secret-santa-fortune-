import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, PartyPopper, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card2, ErrorState, PageHeader, PageLoader, UserAvatar } from '@/components/common'
import { Snowfall } from '@/components/illustrations/Snowfall'
import { adminApi } from '@/services'
import { apiError } from '@/services/api'
import { usePageTitle } from '@/hooks'
import { JingleToggle } from '@/components/common/JingleToggle'
import { cn } from '@/lib/utils'

type Member = { user_id: number; full_name: string; profile_image: string | null; result: 'correct' | 'wrong' | null }
type Phase = 'counting' | 'judging' | 'correct' | 'wrong'

const COUNT = 5

/** Full-screen stage for the in-room reveal. Shows the Santa's childhood photo only — never a name. */
function Stage({ member, photo, onDone }: { member: Member; photo: string | null; onDone: () => void }) {
  const qc = useQueryClient()
  const [phase, setPhase] = useState<Phase>('counting')
  const [n, setN] = useState(COUNT)

  useEffect(() => {
    if (phase !== 'counting') return
    if (n === 0) { setPhase('judging'); return }
    const t = setTimeout(() => setN((x) => x - 1), 1000)
    return () => clearTimeout(t)
  }, [phase, n])

  const result = useMutation({
    mutationFn: (correct: boolean) => adminApi.liveResult(member.user_id, correct),
    onSuccess: (_d, correct) => { setPhase(correct ? 'correct' : 'wrong'); qc.invalidateQueries({ queryKey: ['admin', 'live-members'] }) },
    onError: (e) => toast.error(apiError(e).message),
  })

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[#2a070d]/97 text-ivory backdrop-blur-sm">
      <Snowfall count={30} />
      <JingleToggle className="fixed right-4 top-4 z-10" />
      <div className="relative mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center px-5 py-10 text-center">
        <p className="text-xs uppercase tracking-[0.25em] text-gold-soft">Secret Santa of</p>
        <h2 className="mt-1 font-display text-4xl text-gold-glow">{member.full_name}</h2>

        <motion.div key={phase === 'wrong' ? 'hidden' : 'photo'} initial={{ scale: 0.85, opacity: 0, rotateY: 40 }} animate={{ scale: 1, opacity: 1, rotateY: 0 }} transition={{ type: 'spring', stiffness: 120, damping: 14 }}
          className="mt-6 w-full max-w-sm" style={{ perspective: 900 }}>
          {phase === 'wrong' ? (
            <div className="grid aspect-square place-items-center rounded-3xl bg-white/10 text-7xl ring-4 ring-gold/40">🤫</div>
          ) : photo ? (
            <img src={photo} alt="Secret Santa as a child" className={cn('aspect-square w-full rounded-3xl object-cover ring-4 ring-gold shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)]', phase === 'correct' && 'shadow-[0_0_80px_rgba(214,181,109,0.7)]')} />
          ) : (
            <div className="grid aspect-square place-items-center rounded-3xl bg-white/10 px-6 text-sm text-ivory/70 ring-4 ring-gold/40">This Santa did not share a childhood photo.</div>
          )}
        </motion.div>

        <div className="mt-8 min-h-40">
          {phase === 'counting' && (
            <>
              <p className="font-display text-xl text-ivory/90">Who is this little one? 🧸</p>
              <AnimatePresence mode="wait">
                <motion.div key={n} initial={{ scale: 1.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }} className="mt-2 font-display text-8xl font-semibold text-gold text-gold-glow">{n}</motion.div>
              </AnimatePresence>
            </>
          )}
          {phase === 'judging' && (
            <>
              <p className="font-display text-2xl">Time’s up! Did {member.full_name.split(' ')[0]} guess right?</p>
              <div className="mt-5 flex justify-center gap-4">
                <Button size="lg" className="btn-gold h-14 px-8 text-lg" disabled={result.isPending} onClick={() => result.mutate(true)}><Check />Yes</Button>
                <Button size="lg" variant="outline" className="h-14 border-gold/60 bg-white/5 px-8 text-lg text-ivory hover:bg-white/15 hover:text-ivory" disabled={result.isPending} onClick={() => result.mutate(false)}><X />No</Button>
              </div>
            </>
          )}
          {phase === 'correct' && (
            <motion.div initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 12 }}>
              <p className="font-display text-4xl text-gold text-gold-glow">🎉 Bingo! 🎉</p>
              <p className="mt-2 text-ivory/85">Correctly guessed by the childhood face!</p>
            </motion.div>
          )}
          {phase === 'wrong' && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
              <p className="font-display text-3xl">Oh sorry, the wrong one! 🙈</p>
              <p className="mt-2 text-ivory/80">Your Secret Santa stays a secret.</p>
            </motion.div>
          )}
        </div>

        {(phase === 'correct' || phase === 'wrong') && <Button size="lg" className="btn-gold mt-4 h-12 px-8" onClick={onDone}>Next member</Button>}
        {(phase === 'counting' || phase === 'judging') && <button type="button" onClick={onDone} className="mt-6 text-xs text-ivory/50 underline underline-offset-4 hover:text-ivory">Cancel</button>}
      </div>
    </div>
  )
}

export default function LiveReveal() {
  usePageTitle('Live reveal')
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['admin', 'live-members'], queryFn: adminApi.liveMembers })
  const [stage, setStage] = useState<{ member: Member; photo: string | null; run: number } | null>(null)
  const start = useMutation({
    mutationFn: (m: Member) => adminApi.liveStart(m.user_id).then((r) => ({ member: m, photo: r.childhood_photo, run: Date.now() })),
    onSuccess: setStage,
    onError: (e) => toast.error(apiError(e).message),
  })
  if (isLoading) return <PageLoader />
  if (error || !data) return <ErrorState error={error} retry={refetch} />
  const done = data.filter((m) => m.result).length
  return (
    <div>
      <PageHeader title="Live reveal" subtitle="For the event: pick a member, their Santa’s childhood photo appears with a 5-second countdown. Names are never shown." />
      <Card2>
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 font-display text-lg text-burgundy"><PartyPopper className="size-[18px] text-gold" />Who’s next?</h2>
          <span className="text-sm text-muted-foreground">{done}/{data.length} done</span>
        </div>
        {data.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">No members in the draw yet.</p> : (
          <ul className="mt-3 divide-y divide-border">
            {data.map((m) => (
              <li key={m.user_id} className="flex items-center gap-3 py-2.5">
                <UserAvatar name={m.full_name} src={m.profile_image} />
                <span className="min-w-0 flex-1 truncate font-medium">{m.full_name}</span>
                {m.result === 'correct' && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-800">guessed ✓</span>}
                {m.result === 'wrong' && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">missed</span>}
                <Button size="sm" variant={m.result ? 'outline' : 'default'} disabled={start.isPending} onClick={() => start.mutate(m)}>{m.result ? 'Again' : 'Reveal'}</Button>
              </li>
            ))}
          </ul>
        )}
      </Card2>
      {stage && <Stage key={stage.run} member={stage.member} photo={stage.photo} onDone={() => setStage(null)} />}
    </div>
  )
}
