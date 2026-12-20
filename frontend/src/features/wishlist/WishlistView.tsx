import { ExternalLink, Star } from 'lucide-react'
import type { Wishlist } from '@/types'

const SECTIONS: [keyof Wishlist, string][] = [
  ['favourite_colours', 'Favourite colours'], ['hobbies', 'Hobbies'], ['favourite_snacks', 'Favourite snacks'],
  ['favourite_brands', 'Favourite brands'], ['interests', 'Interests'],
]

export function WishlistView({ wishlist }: { wishlist: Wishlist }) {
  const empty = !wishlist.items.length && !SECTIONS.some(([k]) => (wishlist[k] as string[]).length) && !wishlist.preferences && !wishlist.dislikes
  if (empty) return <p className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">They haven’t filled in their wishlist yet. A little hint via anonymous chat might help! 🎁</p>
  return (
    <div className="space-y-5">
      {wishlist.items.length > 0 && (
        <section>
          <h2 className="mb-2 font-display text-lg text-burgundy">Gift ideas</h2>
          <ul className="space-y-2">
            {wishlist.items.map((i) => (
              <li key={i.id} className="rounded-2xl border border-border bg-card p-4 shadow-soft">
                <div className="flex items-start justify-between gap-3">
                  <p className="font-medium">{i.title}</p>
                  {i.priority && <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gold/25 px-2 py-0.5 text-xs font-medium text-burgundy-dark"><Star className="size-3 fill-gold text-gold" />High priority</span>}
                </div>
                {i.description && <p className="mt-1 text-sm text-muted-foreground">{i.description}</p>}
                {i.product_url && <a href={i.product_url} target="_blank" rel="noopener noreferrer nofollow" className="mt-2 inline-flex items-center gap-1 text-sm text-burgundy underline underline-offset-4"><ExternalLink className="size-3.5" />View product</a>}
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {SECTIONS.map(([k, label]) => (wishlist[k] as string[]).length > 0 && (
          <section key={k} className="rounded-2xl border border-border bg-card p-4">
            <h3 className="text-xs font-medium uppercase tracking-wide text-stone">{label}</h3>
            <div className="mt-2 flex flex-wrap gap-1.5">{(wishlist[k] as string[]).map((t) => <span key={t} className="rounded-full bg-sand px-2.5 py-1 text-xs">{t}</span>)}</div>
          </section>
        ))}
        {wishlist.preferences && <section className="rounded-2xl border border-border bg-card p-4"><h3 className="text-xs font-medium uppercase tracking-wide text-stone">Gift preferences</h3><p className="mt-1 text-sm">{wishlist.preferences}</p></section>}
        {wishlist.dislikes && <section className="rounded-2xl border border-destructive/20 bg-destructive/5 p-4"><h3 className="text-xs font-medium uppercase tracking-wide text-destructive">Please avoid</h3><p className="mt-1 text-sm">{wishlist.dislikes}</p></section>}
      </div>
    </div>
  )
}
