import { motion } from 'framer-motion'
import { cn } from '@/lib/utils'

interface Props { className?: string; open?: boolean; locked?: boolean; tone?: 'burgundy' | 'gold' }

/** Hand-drawn SVG gift box. The lid lifts when `open` is true. */
export function GiftBox({ className, open = false, locked = false, tone = 'burgundy' }: Props) {
  const body = tone === 'burgundy' ? '#641E2B' : '#D6B56D'
  const bodyDark = tone === 'burgundy' ? '#4A1520' : '#B8964F'
  const ribbon = tone === 'burgundy' ? '#D6B56D' : '#FAF6EF'
  const ribbonDark = tone === 'burgundy' ? '#B8964F' : '#CDBE9F'
  return (
    <svg viewBox="0 0 220 220" className={cn('w-full h-auto', className)} role="img" aria-label={open ? 'An opened gift box' : locked ? 'A locked gift box' : 'A wrapped gift box'}>
      <ellipse cx="110" cy="206" rx="72" ry="8" fill="#292525" opacity="0.1" />
      {/* box */}
      <rect x="40" y="100" width="140" height="102" rx="6" fill={body} />
      <rect x="40" y="100" width="140" height="102" rx="6" fill={bodyDark} opacity="0.18" />
      <rect x="40" y="100" width="22" height="102" fill="#000" opacity="0.08" />
      <rect x="96" y="100" width="28" height="102" fill={ribbon} />
      <rect x="96" y="100" width="9" height="102" fill={ribbonDark} opacity="0.35" />
      {open && (
        <motion.g initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.25 }}>
          <ellipse cx="110" cy="100" rx="66" ry="7" fill="#FAF6EF" opacity="0.9" />
          <g fill="#D6B56D">
            <path d="M110 40 l4 12 12 4 -12 4 -4 12 -4 -12 -12 -4 12 -4z" />
            <path d="M62 62 l2.5 7 7 2.5 -7 2.5 -2.5 7 -2.5 -7 -7 -2.5 7 -2.5z" opacity="0.8" />
            <path d="M162 58 l2.5 7 7 2.5 -7 2.5 -2.5 7 -2.5 -7 -7 -2.5 7 -2.5z" opacity="0.8" />
          </g>
        </motion.g>
      )}
      {/* lid + bow */}
      <motion.g animate={open ? { y: -46, rotate: -14 } : { y: 0, rotate: 0 }} style={{ originX: '50px', originY: '100px' }}
        transition={{ type: 'spring', stiffness: 90, damping: 11 }}>
        <rect x="32" y="78" width="156" height="30" rx="6" fill={body} />
        <rect x="32" y="78" width="156" height="30" rx="6" fill="#fff" opacity="0.06" />
        <rect x="96" y="78" width="28" height="30" fill={ribbon} />
        <path d="M110 78 C 84 40, 52 54, 70 76 C 80 86, 100 82, 110 78z" fill={ribbon} />
        <path d="M110 78 C 136 40, 168 54, 150 76 C 140 86, 120 82, 110 78z" fill={ribbon} />
        <path d="M110 78 C 90 56, 74 64, 82 74" fill="none" stroke={ribbonDark} strokeWidth="2" opacity="0.5" />
        <path d="M110 78 C 130 56, 146 64, 138 74" fill="none" stroke={ribbonDark} strokeWidth="2" opacity="0.5" />
        <circle cx="110" cy="78" r="9" fill={ribbonDark} />
        <circle cx="110" cy="78" r="6" fill={ribbon} />
      </motion.g>
      {locked && (
        <g transform="translate(110 150)">
          <circle r="19" fill="#FAF6EF" stroke="#D6B56D" strokeWidth="2.5" />
          <rect x="-8" y="-3" width="16" height="12" rx="2.5" fill="#641E2B" />
          <path d="M-5 -3 v-5 a5 5 0 0 1 10 0 v5" fill="none" stroke="#641E2B" strokeWidth="2.5" strokeLinecap="round" />
        </g>
      )}
    </svg>
  )
}
