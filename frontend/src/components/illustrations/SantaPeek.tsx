/** Santa peeks in from the left edge with a speech bubble (animated GIF). Decorative; sized per screen in CSS. */
export function SantaPeek() {
  return (
    <div aria-hidden className="santa-peek pointer-events-none fixed bottom-0 left-0 z-[15]">
      <img src="/santa-peek.gif" alt="" width={724} height={241} draggable={false} />
    </div>
  )
}
