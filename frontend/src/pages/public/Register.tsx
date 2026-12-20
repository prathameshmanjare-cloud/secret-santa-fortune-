import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Camera, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { AuthShell, OtpStep, EmailInput } from '@/features/auth/components'
import { Field, UserAvatar } from '@/components/common'
import { useAuth } from '@/features/auth/AuthProvider'
import { authApi, memberApi, publicApi } from '@/services'
import { apiError } from '@/services/api'
import { usePageTitle } from '@/hooks'
import type { OtpResponse } from '@/types'

const schema = z.object({
  full_name: z.string().trim().min(2, 'Enter your full name'),
  email: z.string().trim().email('Enter a valid email address'),
  membership_info: z.string().max(255).optional(),
  invitation_code: z.string().trim().min(3, 'Enter the invitation code from your club'),
})
type Values = z.infer<typeof schema>

export default function Register() {
  usePageTitle('Join Secret Santa')
  const nav = useNavigate()
  const { signIn } = useAuth()
  const { data: ev } = useQuery({ queryKey: ['public-event'], queryFn: publicApi.event })
  const [values, setValues] = useState<Values | null>(null)
  const [otpInfo, setOtpInfo] = useState<OtpResponse | null>(null)
  const [otpErr, setOtpErr] = useState<string>()
  const [photo, setPhoto] = useState<File | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const preview = photo ? URL.createObjectURL(photo) : null

  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { full_name: '', email: '', membership_info: '', invitation_code: '' } })
  const { register, handleSubmit, setValue, watch, setError, formState: { errors } } = form

  const sendOtp = useMutation({
    mutationFn: (email: string) => authApi.requestOtp(email.trim(), 'register'),
    onSuccess: setOtpInfo,
    onError: (e) => { const err = apiError(e); setError('email', { message: err.message }); toast.error(err.message) },
  })

  const finish = useMutation({
    mutationFn: async (otp: string) => {
      const v = values!
      const res = await authApi.register({ full_name: v.full_name, email: v.email.trim(), membership_info: v.membership_info || undefined, invitation_code: v.invitation_code, otp })
      signIn(res)
      if (photo) { try { signIn({ ...res, user: await memberApi.uploadAvatar(photo) }) } catch { toast.message('Registered! Your photo could not be uploaded - add it later from your profile.') } }
      return res
    },
    onSuccess: () => { toast.success('Registration received 🎄'); nav('/pending', { replace: true }) },
    onError: (e) => {
      const err = apiError(e)
      if (['invalid_invitation_code', 'registration_closed', 'already_registered'].includes(err.code ?? '')) { setOtpInfo(null); toast.error(err.message); if (err.code === 'invalid_invitation_code') setError('invitation_code', { message: err.message }) }
      else setOtpErr(err.message)
    },
  })

  if (ev && !ev.registration_open) {
    return <AuthShell title="Registration closed" subtitle="This year's Secret Santa is no longer accepting new members." footer={<Link to="/login" className="text-burgundy underline">Member login</Link>}><p className="text-sm text-muted-foreground">Please contact the club admin if you think this is a mistake.</p></AuthShell>
  }

  return (
    <AuthShell title="Join the Circle" subtitle="Tell us who you are. An admin will approve your spot." footer={<>Already registered? <Link to="/login" className="text-burgundy underline underline-offset-4">Sign in</Link></>}>
      {!otpInfo || !values ? (
        <form className="space-y-4" noValidate onSubmit={handleSubmit((v) => { setValues(v); sendOtp.mutate(v.email) })}>
          <div className="flex items-center gap-4">
            <button type="button" onClick={() => fileRef.current?.click()} className="group relative" aria-label="Add a profile photo">
              <UserAvatar name={watch('full_name') || 'You'} src={preview} className="size-16" />
              <span className="absolute -bottom-1 -right-1 grid size-6 place-items-center rounded-full bg-gold text-burgundy-dark"><Camera className="size-3.5" /></span>
            </button>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f && f.size > 2 * 1024 * 1024) toast.error('Photo must be under 2 MB'); else setPhoto(f ?? null) }} />
            <p className="text-xs text-muted-foreground">Profile photo (optional). Only your Secret Santa recipient ever sees it - and only after the reveal.</p>
          </div>
          <Field label="Full name" error={errors.full_name?.message}><Input autoComplete="name" {...register('full_name')} aria-invalid={!!errors.full_name} /></Field>
          <Field label="Email" hint="We’ll send your sign-in codes here" error={errors.email?.message}>
            <EmailInput id="reg-email" value={watch('email')} onChange={(v) => setValue('email', v, { shouldValidate: !!errors.email })} />
          </Field>
          <Field label="Rotaract membership (optional)" hint="e.g. Member ID, designation or year joined" error={errors.membership_info?.message}><Input {...register('membership_info')} /></Field>
          <Field label="Event invitation code" error={errors.invitation_code?.message}><Input autoCapitalize="characters" className="uppercase tracking-widest" {...register('invitation_code')} /></Field>
          <Button type="submit" size="lg" className="h-12 w-full rounded-xl text-base font-semibold" disabled={sendOtp.isPending}>{sendOtp.isPending && <Loader2 className="animate-spin" />}Verify my email</Button>
        </form>
      ) : (
        <OtpStep email={values.email.trim()} debugOtp={otpInfo.debug_otp} resendAfter={otpInfo.resend_after_seconds} busy={finish.isPending} error={otpErr}
          submitLabel="Complete registration" onSubmit={(o) => { setOtpErr(undefined); finish.mutate(o) }} onResend={() => sendOtp.mutate(values.email)} onBack={() => setOtpInfo(null)} />
      )}
    </AuthShell>
  )
}
