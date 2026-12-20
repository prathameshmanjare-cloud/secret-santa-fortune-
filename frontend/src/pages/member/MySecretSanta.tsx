import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Heart, Sparkles } from 'lucide-react'
import { ErrorState, LinkButton, PageHeader, PageLoader } from '@/components/common'
import { GiftOpening, LockedMystery } from '@/features/secret-santa/RevealExperience'
import { santaApi } from '@/services'
import { usePageTitle } from '@/hooks'
import { Card2 } from '@/components/common'
import { GiftPhotoCard } from '@/features/secret-santa/GiftPhotoCard'

export default function MySecretSanta() {
  usePageTitle('My Secret Santa')
  const qc = useQueryClient()
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['my-assignment'], queryFn: santaApi.mine })
  const opened = useMutation({ mutationFn: santaApi.open, onSuccess: () => { qc.invalidateQueries({ queryKey: ['my-assignment'] }); qc.invalidateQueries({ queryKey: ['dashboard'] }) } })
  if (isLoading) return <PageLoader />
  if (error || !data) return <ErrorState error={error} retry={refetch} />

  return (
    <div>
      <PageHeader title="My Secret Santa" subtitle="Your private Christmas mission." />
      {!data.reveal_enabled ? <LockedMystery /> : !data.has_assignment || !data.recipient ? (
        <Card2 className="text-center"><Sparkles className="mx-auto size-6 text-gold" /><p className="mt-2 font-display text-xl text-burgundy">No assignment for you yet</p><p className="mt-1 text-sm text-muted-foreground">You may have joined after the draw. Please contact the club admin.</p></Card2>
      ) : (
        <>
          <GiftOpening recipient={data.recipient} alreadyOpened={data.opened} onOpened={() => !data.opened && opened.mutate()} />
          <div className="mt-5 space-y-5">
            <LinkButton to="/recipient-wishlist" variant="outline" className="h-auto w-full justify-start gap-3 rounded-2xl bg-card p-4 text-left whitespace-normal">
              <Heart className="size-5 text-gold" /><span><span className="block font-display text-base text-burgundy">Their wishlist</span><span className="text-xs font-normal text-muted-foreground">Ideas and favourites to guide your gift</span></span>
            </LinkButton>
            <GiftPhotoCard />
          </div>
        </>
      )}
    </div>
  )
}
