import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from './AuthProvider'
import { Spinner } from '@/components/common'

function Splash() {
  return <div className="grid min-h-dvh place-items-center bg-festive"><Spinner className="size-8" /></div>
}

export function RequireAuth() {
  const { user, loading } = useAuth()
  const loc = useLocation()
  if (loading) return <Splash />
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname }} />
  return <Outlet />
}

export function RequireMember() {
  const { user } = useAuth()
  if (user?.registration_status !== 'APPROVED') return <Navigate to="/pending" replace />
  return <Outlet />
}

export function RequireAdmin() {
  const { user } = useAuth()
  if (user?.role !== 'ADMIN') return <Navigate to="/dashboard" replace />
  return <Outlet />
}

export function GuestOnly() {
  const { user, loading } = useAuth()
  if (loading) return <Splash />
  if (user) return <Navigate to={landingFor(user)} replace />
  return <Outlet />
}

export const landingFor = (u: { role: string; registration_status: string }) =>
  u.registration_status !== 'APPROVED' ? '/pending' : u.role === 'ADMIN' ? '/admin' : '/dashboard'
