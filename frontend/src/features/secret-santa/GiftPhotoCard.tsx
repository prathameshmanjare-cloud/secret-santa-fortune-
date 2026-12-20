import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Clock } from 'lucide-react'
import { toast } from 'sonner'
import { Card2, ErrorState, PageLoader } from '@/components/common'
import { PhotoUpload } from '@/components/common/PhotoUpload'
import { giftApi } from '@/services'
import { apiError } from '@/services/api'
import { formatDate } from '@/utils/format'

/** The giver's photo of the gift they bought; shown to the recipient (anonymously) on Santa reveal day. */
export function GiftPhotoCard() {
  const qc = useQueryClient()
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['gift'], queryFn: giftApi.mine })
  const up = useMutation({
    mutationFn: giftApi.uploadPhoto,
    onSuccess: (g) => { qc.setQueryData(['gift'], g); toast.success('Gift photo saved 🎁') },
    onError: (e) => toast.error(apiError(e).message),
  })
  if (isLoading) return <PageLoader />
  if (error || !data) return <ErrorState error={error} retry={refetch} />
  return (
    <Card2>
      <h2 className="font-display text-lg text-burgundy">Your gift photo 🎁</h2>
      <p className="mb-1 mt-1 text-sm text-muted-foreground">Take a photo of the gift you bought. Your recipient sees it on reveal day — without your name.</p>
      {data.gift_photo_deadline && (
        <p className={`mb-4 flex items-center gap-1.5 text-xs font-medium ${data.deadline_passed ? 'text-destructive' : 'text-burgundy'}`}><Clock className="size-3.5" />{data.deadline_passed ? 'Deadline passed' : 'Upload before'} · {formatDate(data.gift_photo_deadline)}</p>
      )}
      <PhotoUpload src={data.gift_photo} label="Upload gift photo" busy={up.isPending} disabled={data.deadline_passed} onPick={(f) => up.mutate(f)} />
    </Card2>
  )
}
