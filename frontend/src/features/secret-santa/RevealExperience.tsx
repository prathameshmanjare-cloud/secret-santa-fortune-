import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Gift, Heart, Sparkles } from 'lucide-react'
import { GiftBox } from '@/components/illustrations/GiftBox'
import { LinkButton, UserAvatar } from '@/components/common'
import { Button } from '@/components/ui/button'
import type { Recipient } from '@/types'

function Sparks() {
  const bits = useMemo(() => Array.from({ length: 26 }, (_, i) => ({
    x: Math.cos((i / 26) * Math.PI * 2) * (90 + (i % 5) * 28), y: Math.sin((i / 26) * Math.PI * 2) * (70 + (i % 4) * 26) - 40,
    s: 6 + (i % 4) * 3, c: ['#D6B56D', '#EAD9AC', '#641E2B', '#FFFFFF'][i % 4], d: (i % 7) * 0.04,
  })), [])
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center">
      {bits.map((b, i) => (
        <motion.span key={i} className="absolute rounded-sm" style={{ width: b.s, height: b.s, background: b.c }}
          initial={{ x: 0, y: 0, opacity: 1, scale: 0.4, rotate: 0 }} animate={{ x: b.x, y: b.y, opacity: 0, scale: 1, rotate: 240 }}
          transition={{ duration: 1.3, delay: b.d, ease: 'easeOut' }} />
      ))}
    </div>
  )
}

/** Locked mystery card shown until the server enables the reveal. */
export function LockedMystery({ headline = 'The Secret Is Almost Out!', sub = 'Your Christmas mystery is waiting!' }: { headline?: string; sub?: string }) {
  return (
    <div className="bg-burgundy-deep relative overflow-hidden rounded-3xl p-8 text-center text-ivory shadow-lift">
      <div className="bob mx-auto w-52"><GiftBox locked tone="gold" /></div>
      <h2 className="mt-4 font-display text-3xl">{headline}</h2>
      <p className="mt-1 text-gold-soft">{sub}</p>
      <p className="mx-auto mt-4 max-w-sm text-sm text-ivory/70">The admins will unseal the names soon. Until then, polish your wishlist and start thinking of something thoughtful.</p>
    </div>
  )
}

export function RecipientCard({ recipient, compact = false }: { recipient: Recipient; compact?: boolean }) {
  return (
    <div className="flex items-center gap-4">
      <UserAvatar name={recipient.full_name} src={recipient.profile_image} className={compact ? 'size-14' : 'size-24 ring-4'} />
      <div><p className="text-xs uppercase tracking-widest text-gold">You are gifting</p><p className="font-display text-2xl text-burgundy">{recipient.full_name}</p></div>
    </div>
  )
}

/** Gift-opening animation. The recipient comes from the server; this only presents it. */
export function GiftOpening({ recipient, alreadyOpened, onOpened }: { recipient: Recipient; alreadyOpened: boolean; conversationId?: number | null; onOpened: () => void }) {
  const [open, setOpen] = useState(alreadyOpened)
  const [shown, setShown] = useState(alreadyOpened)
  const doOpen = () => { setOpen(true); setTimeout(() => { setShown(true); onOpened() }, 1500) }

  return (
    <div className="bg-burgundy-deep relative overflow-hidden rounded-3xl px-5 py-10 text-center text-ivory shadow-lift sm:px-10">
      {open && !alreadyOpened && <Sparks />}
      <AnimatePresence mode="wait">
        {!shown ? (
          <motion.div key="closed" exit={{ opacity: 0, y: -10 }}>
            <p className="font-display text-2xl">Your gift has arrived 🎁</p>
            <motion.button onClick={doOpen} disabled={open} className="mx-auto mt-4 block w-60 cursor-pointer rounded-3xl outline-none focus-visible:ring-4 focus-visible:ring-gold/60" aria-label="Open your gift"
              whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }} animate={open ? {} : { rotate: [0, -2, 2, -2, 0] }} transition={open ? {} : { repeat: Infinity, duration: 2.4, repeatDelay: 1.2 }}>
              <GiftBox open={open} tone="gold" />
            </motion.button>
            {!open && <Button onClick={doOpen} size="lg" className="mt-6 h-11 bg-gold px-8 text-burgundy-dark hover:bg-gold/90"><Gift />Open your gift</Button>}
          </motion.div>
        ) : (
          <motion.div key="open" initial={{ opacity: 0, y: 16, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 120, damping: 16 }}>
            <Sparkles className="mx-auto size-6 text-gold" />
            <p className="mt-2 font-display text-2xl">Your Christmas mission begins! 🎄</p>
            <p className="mt-1 text-ivory/80">You are the Secret Santa for</p>
            <div className="mx-auto mt-5 inline-flex flex-col items-center rounded-3xl bg-white/10 px-10 py-6 ring-1 ring-gold/50">
              <UserAvatar name={recipient.full_name} src={recipient.profile_image} className="size-24 ring-4 ring-gold" />
              <p className="mt-3 font-display text-3xl">{recipient.full_name}</p>
            </div>
            <p className="mt-5 font-display text-lg italic text-gold-soft">Make their Christmas magical!</p>
            <div className="mt-6 flex flex-wrap justify-center gap-2.5">
              <LinkButton to="/recipient-wishlist" className="h-10 bg-gold px-5 text-burgundy-dark hover:bg-gold/90"><Heart className="size-4" />View Wishlist</LinkButton>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
