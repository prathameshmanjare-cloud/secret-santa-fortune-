import type { ReactNode } from 'react'
import { Loader2, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Skeleton } from '@/components/ui/skeleton'
import { apiError } from '@/services/api'

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-2xl font-semibold text-ivory text-gold-glow sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-ivory/75">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn('size-5 animate-spin text-burgundy', className)} aria-label="Loading" />
}

export function PageLoader() {
  return (
    <div className="space-y-4" aria-busy>
      <Skeleton className="h-9 w-56" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => <Skeleton key={i} className="h-36 rounded-2xl" />)}
      </div>
    </div>
  )
}

export function ErrorState({ error, retry }: { error: unknown; retry?: () => void }) {
  const e = apiError(error)
  return (
    <div role="alert" className="card-3d rounded-2xl border-destructive/40 p-5 text-sm">
      <p className="font-medium text-destructive">{e.message}</p>
      {retry && <button onClick={retry} className="mt-2 text-burgundy underline underline-offset-4">Try again</button>}
    </div>
  )
}

export function EmptyState({ icon: Icon, title, text, action }: { icon: LucideIcon; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center card-3d rounded-2xl px-6 py-12 text-center">
      <span className="mb-3 grid size-12 place-items-center rounded-full bg-sand text-burgundy"><Icon className="size-5" /></span>
      <p className="font-display text-lg text-burgundy">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function StatCard({ label, value, hint, icon: Icon, accent = false }: { label: string; value: ReactNode; hint?: string; icon?: LucideIcon; accent?: boolean }) {
  return (
    <div className={cn('card-3d rounded-2xl p-4', accent && 'bg-gradient-to-br from-white to-accent/60')}>
      <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wide text-stone">
        {label}{Icon && <Icon className="size-4 text-gold" />}
      </div>
      <div className="mt-2 font-display text-3xl font-semibold text-burgundy">{value}</div>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('')
}

export function UserAvatar({ name, src, className }: { name: string; src?: string | null; className?: string }) {
  return (
    <Avatar className={cn('size-10 ring-2 ring-gold/50', className)}>
      {src && <AvatarImage src={src} alt={name} />}
      <AvatarFallback className="bg-burgundy font-display text-ivory">{initials(name)}</AvatarFallback>
    </Avatar>
  )
}

export function Card2({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('card-3d rounded-2xl p-5', className)}>{children}</div>
}

export function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-ink">{label}</span>
      {children}
      {hint && !error && <span className="block text-xs text-muted-foreground">{hint}</span>}
      {error && <span role="alert" className="block text-xs text-destructive">{error}</span>}
    </label>
  )
}

export function timeAgo(iso: string | null) {
  if (!iso) return ''
  const diff = (Date.now() - new Date(iso.endsWith('Z') || iso.includes('+') ? iso : iso + 'Z').getTime()) / 1000
  if (diff < 60) return 'just now'
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}

import { Link, type LinkProps } from 'react-router-dom'
import { buttonVariants } from '@/components/ui/button'
import type { VariantProps } from 'class-variance-authority'

export function LinkButton({ className, variant, size, ...props }: LinkProps & VariantProps<typeof buttonVariants>) {
  return <Link className={cn(buttonVariants({ variant, size }), className)} {...props} />
}
