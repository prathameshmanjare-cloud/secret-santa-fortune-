import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Bell, Gift, Home, LayoutDashboard, LogOut, Megaphone, UserRound, Heart, ShieldCheck } from 'lucide-react'
import { Brand } from '@/components/illustrations/Logo'
import { UserAvatar } from '@/components/common'
import { useAuth } from '@/features/auth/AuthProvider'
import { notificationApi } from '@/services'
import { cn } from '@/lib/utils'
import { InstallBanner } from '@/components/common/InstallBanner'

const NAV = [
  { to: '/dashboard', label: 'Home', icon: Home },
  { to: '/wishlist', label: 'Wishlist', icon: Heart },
  { to: '/secret-santa', label: 'My Gift', icon: Gift },
]
const MORE = [
  { to: '/announcements', label: 'Announcements', icon: Megaphone },
  { to: '/notifications', label: 'Notifications', icon: Bell, badge: 'notif' as const },
  { to: '/profile', label: 'My Profile', icon: UserRound },
]

export function MemberLayout() {
  const { user, signOut } = useAuth()
  const loc = useLocation()
  const notif = useQuery({ queryKey: ['notifications', 'count'], queryFn: () => notificationApi.list(1), refetchInterval: 30_000, select: (d) => d.unread_count })
  const badge = (k?: 'notif') => (k === 'notif' ? notif.data ?? 0 : 0)

  const item = (n: (typeof NAV)[number] | (typeof MORE)[number], mobile = false) => {
    const count = badge('badge' in n ? n.badge : undefined)
    return (
      <NavLink key={n.to} to={n.to} className={({ isActive }) => cn(
        mobile ? 'relative flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px]' : 'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
        isActive ? (mobile ? 'text-gold' : 'btn-gold') : (mobile ? 'text-ivory/60' : 'text-ivory/80 hover:bg-white/10'))}>
        <n.icon className={mobile ? 'size-5' : 'size-[18px]'} />
        <span>{n.label}</span>
        {count > 0 && <span className={cn('grid min-w-5 place-items-center rounded-full bg-gold px-1.5 text-[10px] font-semibold text-burgundy-dark', mobile ? 'absolute right-[22%] top-1' : 'ml-auto')}>{count}</span>}
      </NavLink>
    )
  }

  return (
    <div className="min-h-dvh bg-app md:flex">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-gold/20 bg-[#2a070d]/75 p-4 backdrop-blur-md md:flex">
        <Link to="/dashboard" className="mb-6 px-1"><Brand light /></Link>
        <nav className="space-y-1">{NAV.map((n) => item(n))}</nav>
        <div className="my-4 gold-rule" />
        <nav className="space-y-1">{MORE.map((n) => item(n))}</nav>
        <div className="mt-auto space-y-1">
          {user?.role === 'ADMIN' && (
            <Link to="/admin" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-gold hover:bg-white/10"><ShieldCheck className="size-[18px]" />Admin console</Link>
          )}
          <button onClick={signOut} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-ivory/70 hover:bg-white/10"><LogOut className="size-[18px]" />Sign out</button>
          {user && (
            <Link to="/profile" className="mt-2 flex items-center gap-3 rounded-xl border border-border bg-card p-2.5">
              <UserAvatar name={user.full_name} src={user.profile_image} className="size-9" />
              <span className="min-w-0 text-sm"><span className="block truncate font-medium">{user.full_name}</span><span className="block truncate text-xs text-muted-foreground">{user.email}</span></span>
            </Link>
          )}
        </div>
      </aside>

      <div className="min-w-0 flex-1 pb-24 md:pb-10">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-gold/20 bg-[#2a070d]/80 px-4 pt-safe backdrop-blur-md md:hidden">
          <Link to="/dashboard"><Brand light className="[&>span:last-child>span:last-child]:hidden" /></Link>
          <div className="flex items-center gap-1">
            <Link to="/notifications" aria-label="Notifications" className="relative grid size-10 place-items-center rounded-full hover:bg-white/10">
              <Bell className="size-5 text-gold" />
              {(notif.data ?? 0) > 0 && <span className="absolute right-1.5 top-1.5 grid min-w-4 place-items-center rounded-full bg-burgundy px-1 text-[10px] text-ivory">{notif.data}</span>}
            </Link>
            <Link to="/profile" aria-label="Profile">{user && <UserAvatar name={user.full_name} src={user.profile_image} className="size-8" />}</Link>
          </div>
        </header>
        <div className="mx-auto max-w-5xl px-4 py-6 md:px-8 md:py-10">
          <InstallBanner />
          <Outlet key={loc.pathname.split('/')[1]} />
        </div>
      </div>

      <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-30 flex border-t border-gold/20 bg-[#2a070d]/90 pb-safe backdrop-blur-md md:hidden">{NAV.map((n) => item(n, true))}</nav>
    </div>
  )
}

export { LayoutDashboard }
