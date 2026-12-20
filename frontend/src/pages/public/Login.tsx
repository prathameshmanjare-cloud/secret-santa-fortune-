import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { Loader2, Send } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { AuthShell, OtpStep, EmailInput } from '@/features/auth/components'
import { useAuth } from '@/features/auth/AuthProvider'
import { landingFor } from '@/features/auth/guards'
import { authApi } from '@/services'
import { apiError } from '@/services/api'
import { usePageTitle } from '@/hooks'
import type { OtpResponse } from '@/types'

export default function Login() {
  usePageTitle('Member login')
  const nav = useNavigate()
  const loc = useLocation()
  const { signIn } = useAuth()
  const [email, setEmail] = useState('')
  const [emailErr, setEmailErr] = useState<string>()
  const [otpInfo, setOtpInfo] = useState<OtpResponse | null>(null)
  const [verifyErr, setVerifyErr] = useState<string>()

  const request = useMutation({
    mutationFn: () => authApi.requestOtp(email.trim(), 'login'),
    onSuccess: (r) => { setOtpInfo(r); setVerifyErr(undefined) },
    onError: (e) => { const m = apiError(e).message; setEmailErr(m); toast.error(m) },
  })
  const verify = useMutation({
    mutationFn: (otp: string) => authApi.verifyOtp(email.trim(), otp),
    onSuccess: (res) => {
      signIn(res)
      const from = (loc.state as { from?: string } | null)?.from
      nav(from && res.user.registration_status === 'APPROVED' ? from : landingFor(res.user), { replace: true })
    },
    onError: (e) => setVerifyErr(apiError(e).message),
  })

  const submitEmail = (e: React.FormEvent) => {
    e.preventDefault()
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setEmailErr('Enter a valid email address.')
    setEmailErr(undefined)
    request.mutate()
  }

  return (
    <AuthShell music snow santa title="Welcome Back!" subtitle="Sign in with a one-time code sent to your email." footer={<>New to Secret Santa? <Link to="/register" className="font-medium text-burgundy underline underline-offset-4">Join the Circle →</Link></>}>
      {!otpInfo ? (
        <form onSubmit={submitEmail} className="space-y-4" noValidate>
          <div className="space-y-1.5"><Label htmlFor="email" className="text-[1.05em] font-semibold">Email</Label><EmailInput value={email} onChange={setEmail} error={emailErr} /></div>
          <Button type="submit" size="lg" className="h-12 w-full rounded-xl text-base font-semibold" disabled={request.isPending}>{request.isPending ? <Loader2 className="animate-spin" /> : <Send />}Send Code</Button>
        </form>
      ) : (
        <OtpStep email={email.trim()} debugOtp={otpInfo.debug_otp} resendAfter={otpInfo.resend_after_seconds} busy={verify.isPending} error={verifyErr}
          submitLabel="Verify & sign in" onSubmit={(o) => verify.mutate(o)} onResend={() => request.mutate()} onBack={() => setOtpInfo(null)} />
      )}
    </AuthShell>
  )
}
