import { Link, Outlet, useLocation } from 'react-router-dom'
import { Brand } from '@/components/illustrations/Logo'
import { LinkButton } from '@/components/common'
import { useAuth } from '@/features/auth/AuthProvider'
import { landingFor } from '@/features/auth/guards'

export function PublicLayout() {
  const { user } = useAuth()
  const { pathname } = useLocation()
  if (pathname === '/login' || pathname === '/register') return <Outlet />  // full-bleed artwork screens
  return (
    <div className="flex min-h-dvh flex-col bg-festive">
      <header className="sticky top-0 z-30 border-b border-gold/20 bg-[#2a070d]/85 text-ivory backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <Link to="/" aria-label="Secret Santa 2026 home"><Brand light /></Link>
          <nav className="flex items-center gap-1.5 text-sm">
            <Link to="/event" className="hidden rounded-lg px-3 py-2 text-ivory/85 hover:bg-white/10 sm:block">The Event</Link>
            {user ? (
              <LinkButton to={landingFor(user)}>Open app</LinkButton>
            ) : (
              <>
                <LinkButton variant="ghost" to="/login" className="text-ivory hover:bg-white/10 hover:text-ivory">Member login</LinkButton>
                <LinkButton to="/register">Join</LinkButton>
              </>
            )}
          </nav>
        </div>
      </header>
      <main className="flex-1"><Outlet /></main>
      <footer className="border-t border-border/70 py-6 text-center text-xs text-muted-foreground">
        <p className="font-display text-sm text-burgundy">A Little Mystery, A Lot of Magic.</p>
        <p className="mt-1">Rotaract Club of Pune City Fortune · Secret Santa 2026</p>
      </footer>
    </div>
  )
}
