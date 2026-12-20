import { useState } from 'react'
import { Download, Share, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useInstallPrompt } from '@/hooks'

export function InstallBanner() {
  const { canInstall, showIosHint, install } = useInstallPrompt()
  const [hidden, setHidden] = useState(() => localStorage.getItem('ss-install-dismissed') === '1')
  if (hidden || (!canInstall && !showIosHint)) return null
  const dismiss = () => { localStorage.setItem('ss-install-dismissed', '1'); setHidden(true) }
  return (
    <div className="mb-5 flex items-center gap-3 rounded-2xl border border-gold/50 bg-white p-3 pr-2 shadow-soft">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-burgundy text-gold"><Download className="size-5" /></span>
      <p className="min-w-0 flex-1 text-sm">
        <span className="font-medium text-burgundy">Install Secret Santa</span>
        <span className="block text-xs text-muted-foreground">
          {canInstall ? 'Add it to your home screen for one-tap access.' : <>Tap <Share className="inline size-3.5" /> Share, then “Add to Home Screen”.</>}
        </span>
      </p>
      {canInstall && <Button size="sm" onClick={install}>Install</Button>}
      <button aria-label="Dismiss" onClick={dismiss} className="grid size-8 place-items-center rounded-full text-stone hover:bg-sand"><X className="size-4" /></button>
    </div>
  )
}
