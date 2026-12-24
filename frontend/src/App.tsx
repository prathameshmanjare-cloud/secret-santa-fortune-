import { lazy, Suspense, useEffect, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { WifiOff } from 'lucide-react'
import { GuestOnly, RequireAdmin, RequireAuth, RequireMember } from '@/features/auth/guards'
import { PublicLayout } from '@/layouts/PublicLayout'
import { MemberLayout } from '@/layouts/MemberLayout'
import { AdminLayout } from '@/layouts/AdminLayout'
import { PageLoader } from '@/components/common'
import Landing from '@/pages/public/Landing'
import EventInfo from '@/pages/public/EventInfo'
import Login from '@/pages/public/Login'
import Pending from '@/pages/member/Pending'

const Dashboard = lazy(() => import('@/pages/member/Dashboard'))
const Profile = lazy(() => import('@/pages/member/Profile'))
const Wishlist = lazy(() => import('@/pages/member/Wishlist'))
const MySecretSanta = lazy(() => import('@/pages/member/MySecretSanta'))
const RecipientWishlist = lazy(() => import('@/pages/member/RecipientWishlist'))
const Notifications = lazy(() => import('@/pages/member/Notifications'))
const MemberAnnouncements = lazy(() => import('@/pages/member/Announcements'))

const Overview = lazy(() => import('@/pages/admin/Overview'))
const Members = lazy(() => import('@/pages/admin/Members'))
const Registrations = lazy(() => import('@/pages/admin/Registrations'))
const Draw = lazy(() => import('@/pages/admin/Draw'))
const Reveal = lazy(() => import('@/pages/admin/Reveal'))
const LiveReveal = lazy(() => import('@/pages/admin/LiveReveal'))
const AdminAnnouncements = lazy(() => import('@/pages/admin/Announcements'))
const Reports = lazy(() => import('@/pages/admin/Reports'))
const Settings = lazy(() => import('@/pages/admin/Settings'))
const Audit = lazy(() => import('@/pages/admin/Audit'))
const Tracker = lazy(() => import('@/pages/admin/Tracker'))
const WishlistStatsPage = lazy(() => import('@/pages/admin/Stats').then((m) => ({ default: m.WishlistStatsPage })))
const GiftProgressPage = lazy(() => import('@/pages/admin/Stats').then((m) => ({ default: m.GiftProgressPage })))

function OfflineBanner() {
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    const up = () => setOnline(true), down = () => setOnline(false)
    window.addEventListener('online', up); window.addEventListener('offline', down)
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down) }
  }, [])
  if (online) return null
  return <div role="status" className="fixed inset-x-0 top-0 z-[100] flex items-center justify-center gap-2 bg-ink px-3 py-2 text-xs text-ivory pt-safe"><WifiOff className="size-3.5" />You’re offline — showing what’s already loaded.</div>
}

export default function App() {
  return (
    <>
      <OfflineBanner />
      <Suspense fallback={<div className="p-6"><PageLoader /></div>}>
        <Routes>
          <Route element={<PublicLayout />}>
            <Route index element={<Landing />} />
            <Route path="event" element={<EventInfo />} />
            <Route element={<GuestOnly />}>
              <Route path="login" element={<Login />} />
              <Route path="register" element={<Navigate to="/login" replace />} />
            </Route>
          </Route>

          <Route element={<RequireAuth />}>
            <Route path="pending" element={<Pending />} />
            <Route element={<RequireMember />}>
              <Route element={<MemberLayout />}>
                <Route path="dashboard" element={<Dashboard />} />
                <Route path="profile" element={<Profile />} />
                <Route path="wishlist" element={<Wishlist />} />
                <Route path="secret-santa" element={<MySecretSanta />} />
                <Route path="recipient-wishlist" element={<RecipientWishlist />} />
                <Route path="my-santa" element={<Navigate to="/dashboard" replace />} />
                <Route path="chat/*" element={<Navigate to="/dashboard" replace />} />
                <Route path="gifts" element={<Navigate to="/secret-santa" replace />} />
                <Route path="notifications" element={<Notifications />} />
                <Route path="announcements" element={<MemberAnnouncements />} />
              </Route>
              <Route element={<RequireAdmin />}>
                <Route path="admin" element={<AdminLayout />}>
                  <Route index element={<Overview />} />
                  <Route path="members" element={<Members />} />
                  <Route path="registrations" element={<Registrations />} />
                  <Route path="draw" element={<Draw />} />
                  <Route path="reveal" element={<Reveal />} />
                  <Route path="live-reveal" element={<LiveReveal />} />
                  <Route path="tracker" element={<Tracker />} />
                  <Route path="wishlists" element={<WishlistStatsPage />} />
                  <Route path="gifts" element={<GiftProgressPage />} />
                  <Route path="announcements" element={<AdminAnnouncements />} />
                  <Route path="reports" element={<Reports />} />
                  <Route path="settings" element={<Settings />} />
                  <Route path="audit" element={<Audit />} />
                </Route>
              </Route>
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </>
  )
}
