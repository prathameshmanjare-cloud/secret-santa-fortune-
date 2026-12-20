import { useRef } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useMutation } from '@tanstack/react-query'
import { Camera, Loader2, LogOut, Mail } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card2, Field, PageHeader, UserAvatar } from '@/components/common'
import { PhotoUpload } from '@/components/common/PhotoUpload'
import { useAuth } from '@/features/auth/AuthProvider'
import { memberApi } from '@/services'
import { apiError } from '@/services/api'
import { usePageTitle } from '@/hooks'

const schema = z.object({
  full_name: z.string().trim().min(2, 'Enter your full name').max(120),
    membership_info: z.string().max(255),
})
type V = z.infer<typeof schema>

export default function Profile() {
  usePageTitle('My profile')
  const { user, setUser, signOut } = useAuth()
  const fileRef = useRef<HTMLInputElement>(null)
  const { register, handleSubmit, formState: { errors, isDirty }, reset } = useForm<V>({
    resolver: zodResolver(schema),
    defaultValues: { full_name: user?.full_name ?? '', membership_info: user?.membership_info ?? '' },
  })
  const save = useMutation({
    mutationFn: (v: V) => memberApi.update({ full_name: v.full_name, membership_info: v.membership_info || null }),
    onSuccess: (u) => { setUser(u); reset({ full_name: u.full_name, membership_info: u.membership_info ?? '' }); toast.success('Profile updated') },
    onError: (e) => toast.error(apiError(e).message),
  })
  const upload = useMutation({
    mutationFn: memberApi.uploadAvatar,
    onSuccess: (u) => { setUser(u); toast.success('Photo updated') },
    onError: (e) => toast.error(apiError(e).message),
  })
  const childhood = useMutation({
    mutationFn: memberApi.uploadChildhoodPhoto,
    onSuccess: (u) => { setUser(u); toast.success('Childhood photo saved 🧸') },
    onError: (e) => toast.error(apiError(e).message),
  })
  if (!user) return null
  return (
    <div className="space-y-5">
      <PageHeader title="My profile" />
      <Card2>
        <div className="flex items-center gap-4">
          <button onClick={() => fileRef.current?.click()} className="relative" aria-label="Change photo">
            <UserAvatar name={user.full_name} src={user.profile_image} className="size-20 ring-4" />
            <span className="absolute -bottom-1 -right-1 grid size-7 place-items-center rounded-full bg-gold text-burgundy-dark">{upload.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <Camera className="size-3.5" />}</span>
          </button>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { const f = e.target.files?.[0]; if (!f) return; if (f.size > 2 * 1024 * 1024) toast.error('Photo must be under 2 MB'); else upload.mutate(f); e.target.value = '' }} />
          <div><p className="font-display text-xl text-burgundy">{user.full_name}</p><p className="flex items-center gap-1.5 text-sm text-muted-foreground"><Mail className="size-3.5" />{user.email}</p></div>
        </div>
      </Card2>
      <Card2>
        <h2 className="font-display text-lg text-burgundy">Your childhood photo 🧸</h2>
        <p className="mb-4 mt-1 text-sm text-muted-foreground">On reveal day, the person you gift sees this photo instead of your name. Choose one that’s fun but not too obvious!</p>
        <PhotoUpload src={user.childhood_photo} label="Upload childhood photo" busy={childhood.isPending} onPick={(f) => childhood.mutate(f)} />
      </Card2>
      <Card2>
        <form className="space-y-4" onSubmit={handleSubmit((v) => save.mutate(v))} noValidate>
          <Field label="Full name" error={errors.full_name?.message}><Input {...register('full_name')} /></Field>
          <Field label="Email (login)"><Input value={user.email} readOnly disabled /></Field>
          <Field label="Rotaract membership" hint="Member ID, designation, year joined…"><Input {...register('membership_info')} /></Field>
          <p className="text-xs text-muted-foreground">Your email is your login and can’t be changed here. Contact an admin if it must change.</p>
          <Button type="submit" disabled={!isDirty || save.isPending}>{save.isPending && <Loader2 className="animate-spin" />}Save changes</Button>
        </form>
      </Card2>
      <Button variant="outline" onClick={signOut}><LogOut className="size-4" />Sign out</Button>
    </div>
  )
}
