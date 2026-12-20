import { useQuery } from '@tanstack/react-query'
import { Navigate } from 'react-router-dom'
import { Hourglass, LogOut, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { landingFor } from '@/features/auth/guards'
import { authApi } from '@/services'
import { api } from '@/services/api'
import { usePageTitle } from '@/hooks'
import { AuthShell } from '@/features/auth/components'

export default function Pending() {
  usePageTitle('Awaiting approval')
  const { user, setUser, signOut } = useAuth()
  const q = useQuery({
    queryKey: ['reg-status'],
    queryFn: async () => { const s = (await api.get<{ registration_status: string; message: string }>('/registrations/status')).data; if (s.registration_status !== user?.registration_status) setUser(await authApi.me()); return s },
    refetchInterval: 20_000,
  })
  if (user?.registration_status === 'APPROVED') return <Navigate to={landingFor(user)} replace />
  const rejected = user?.registration_status === 'REJECTED'
  return (
    <div className="min-h-dvh bg-festive">
      <AuthShell title={rejected ? 'Registration not approved' : 'You’re on the list!'} subtitle={`Hello ${user?.full_name.split(' ')[0] ?? ''}`}>
        <div className="flex flex-col items-center gap-4 text-center">
          <span className="grid size-16 place-items-center rounded-full bg-sand text-burgundy"><Hourglass className="size-7" /></span>
          <p className="text-sm text-muted-foreground">{q.data?.message ?? 'Checking your registration…'}</p>
          <p className="text-xs text-muted-foreground">We’ll notify you as soon as an admin approves your spot. This page updates automatically.</p>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => q.refetch()}><RefreshCw className="size-4" />Check again</Button>
            <Button variant="ghost" onClick={signOut}><LogOut className="size-4" />Sign out</Button>
          </div>
        </div>
      </AuthShell>
    </div>
  )
}
