import { useQuery } from '@tanstack/react-query'
import { Lock } from 'lucide-react'
import { ErrorState, LinkButton, PageHeader, PageLoader, EmptyState } from '@/components/common'
import { WishlistView } from '@/features/wishlist/WishlistView'
import { wishlistApi } from '@/services'
import { apiError } from '@/services/api'
import { usePageTitle } from '@/hooks'

export default function RecipientWishlist() {
  usePageTitle('Recipient wishlist')
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['recipient-wishlist'], queryFn: wishlistApi.recipient, retry: false })
  if (isLoading) return <PageLoader />
  if (error) {
    const e = apiError(error)
    if (e.code === 'reveal_not_enabled' || e.code === 'no_assignment') return <EmptyState icon={Lock} title="Still a mystery" text="Your recipient’s wishlist unlocks when the admin reveals the names." action={<LinkButton to="/dashboard" variant="outline">Back home</LinkButton>} />
    return <ErrorState error={error} retry={refetch} />
  }
  return (
    <div>
      <PageHeader title={`${data!.recipient_name.split(' ')[0]}’s wishlist`} subtitle="Read-only. Only you can see this." actions={<LinkButton to="/chat" variant="outline">Send a hint</LinkButton>} />
      {data!.wishlist ? <WishlistView wishlist={data!.wishlist} /> : <p className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">They haven’t started their wishlist yet.</p>}
    </div>
  )
}
