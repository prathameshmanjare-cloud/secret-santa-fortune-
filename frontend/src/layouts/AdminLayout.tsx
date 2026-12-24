import { useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { BarChart3, ClipboardList, Dices, Eye, Gift, Heart, LogOut, Megaphone, Menu, PartyPopper, ScrollText, Settings, ShieldAlert, UserCheck, Users, X, Home } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { Brand } from '@/components/illustrations/Logo'
import { useAuth } from '@/features/auth/AuthProvider'
import { adminApi } from '@/services'
import { cn } from '@/lib/utils'

const NAV = [
  { to: '/admin', label: 'Overview', icon: BarChart3, end: true },
  { to: '/admin/registrations', label: 'Approvals', icon: UserCheck, badge: 'pending' as const },
  { to: '/admin/members', label: 'Members', icon: Users },
  { to: '/admin/tracker', label: 'Progress tracker', icon: ClipboardList },
  { to: '/admin/draw', label: 'Draw', icon: Dices },
  { to: '/admin/reveal', label: 'Reveal', icon: Eye },
  { to: '/admin/live-reveal', label: 'Live reveal', icon: PartyPopper },
  { to: '/admin/wishlists', label: 'Wishlists', icon: Heart },
  { to: '/admin/gifts', label: 'Gift progress', icon: Gift },
  { to: '/admin/announcements', label: 'Announcements', icon: Megaphone },
  { to: '/admin/reports', label: 'Message reports', icon: ShieldAlert, badge: 'reports' as const },
  { to: '/admin/settings', label: 'Event settings', icon: Settings },
  { to: '/admin/audit', label: 'Audit logs', icon: ScrollText },
]

export function AdminLayout() {
  const { user, signOut } = useAuth()
  const [open, setOpen] = useState(false)
  const stats = useQuery({ queryKey: ['admin', 'dashboard'], queryFn: adminApi.dashboard, refetchInterval: 30_000 })
  const count = (k?: 'pending' | 'reports') => (k === 'pending' ? stats.data?.pending_registrations : k === 'reports' ? stats.data?.open_reports : 0) ?? 0

  const links = (
    <nav className="space-y-0.5">
      {NAV.map((n) => (
        <NavLink key={n.to} to={n.to} end={n.end} onClick={() => setOpen(false)} className={({ isActive }) => cn(
          'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
          isActive ? 'bg-gold text-burgundy-dark' : 'text-ivory/80 hover:bg-white/10')}>
          <n.icon className="size-[18px]" />{n.label}
          {count(n.badge) > 0 && <span className="ml-auto grid min-w-5 place-items-center rounded-full bg-ivory px-1.5 text-[10px] font-semibold text-burgundy">{count(n.badge)}</span>}
        </NavLink>
      ))}
    </nav>
  )
  const footer = (
    <div className="mt-6 space-y-1 border-t border-white/10 pt-4">
      <Link to="/dashboard" className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-ivory/80 hover:bg-white/10"><Home className="size-[18px]" />Member view</Link>
      <button onClick={signOut} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-ivory/80 hover:bg-white/10"><LogOut className="size-[18px]" />Sign out</button>
      <p className="px-3 pt-2 text-xs text-ivory/50">{user?.full_name} · Admin</p>
    </div>
  )

  return (
    <div className="min-h-dvh bg-app lg:flex">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col overflow-y-auto bg-burgundy-deep p-4 lg:flex">
        <Link to="/admin" className="mb-6 px-1"><Brand light /></Link>
        {links}{footer}
      </aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between bg-burgundy-deep px-4 pt-safe text-ivory lg:hidden">
          <Brand light />
          <button aria-label="Open menu" onClick={() => setOpen(true)} className="grid size-10 place-items-center rounded-lg hover:bg-white/10"><Menu className="size-5" /></button>
        </header>
        <AnimatePresence>
          {open && (
            <>
              <motion.div className="fixed inset-0 z-40 bg-black/50 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
              <motion.aside className="fixed inset-y-0 right-0 z-50 w-72 overflow-y-auto bg-burgundy-deep p-4 lg:hidden" initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'tween', duration: 0.22 }}>
                <button aria-label="Close menu" onClick={() => setOpen(false)} className="mb-3 ml-auto grid size-9 place-items-center rounded-lg text-ivory hover:bg-white/10"><X className="size-5" /></button>
                {links}{footer}
              </motion.aside>
            </>
          )}
        </AnimatePresence>
        <div className="mx-auto max-w-6xl px-4 py-6 lg:px-8 lg:py-10"><Outlet /></div>
      </div>
    </div>
  )
}

export { ClipboardList }
