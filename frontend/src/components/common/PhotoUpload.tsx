import { useRef } from 'react'
import { Camera, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'

/** Square photo picker with preview. Validates size client-side; the server re-validates type and size. */
export function PhotoUpload({ src, label, busy, disabled, onPick, className = '' }: {
  src?: string | null; label: string; busy?: boolean; disabled?: boolean; onPick: (f: File) => void; className?: string
}) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <div className={`flex items-center gap-4 ${className}`}>
      <button type="button" disabled={disabled || busy} onClick={() => ref.current?.click()} aria-label={label}
        className="relative grid size-28 shrink-0 place-items-center overflow-hidden rounded-2xl border-2 border-dashed border-gold/70 bg-sand text-stone transition-colors hover:border-burgundy disabled:opacity-60">
        {src ? <img src={src} alt="" className="size-full object-cover" /> : <Camera className="size-7" />}
        {busy && <span className="absolute inset-0 grid place-items-center bg-white/70"><Loader2 className="size-6 animate-spin text-burgundy" /></span>}
      </button>
      <div className="space-y-2">
        <Button type="button" variant={src ? 'outline' : 'default'} disabled={disabled || busy} onClick={() => ref.current?.click()}><Camera className="size-4" />{src ? 'Replace photo' : label}</Button>
        <p className="text-xs text-muted-foreground">JPG, PNG or WebP · under 2 MB</p>
      </div>
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" hidden
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; if (f.size > 2 * 1024 * 1024) toast.error('Photo must be under 2 MB'); else onPick(f) }} />
    </div>
  )
}
