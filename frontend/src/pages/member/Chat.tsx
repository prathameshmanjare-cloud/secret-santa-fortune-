import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Check, CheckCheck, Flag, Lock, MessageCircleHeart, Send, Smile, Eye } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { EmptyState, ErrorState, LinkButton, PageLoader, UserAvatar, timeAgo } from '@/components/common'
import { useChatSocket } from '@/features/messaging/useChatSocket'
import { messageApi } from '@/services'
import { apiError } from '@/services/api'
import { asDate } from '@/utils/format'
import { usePageTitle } from '@/hooks'
import { cn } from '@/lib/utils'
import type { ChatMessage, Conversation } from '@/types'

const EMOJI = ['🎄', '🎁', '⭐', '❄️', '☃️', '🎅', '🕯️', '🍪', '🥂', '😊', '😂', '😍', '🤔', '🙈', '❤️', '👏']
const HINTS = ['A little hint: it’s something you’ll use every day 🎁', 'I think we share a favourite colour 🎨', 'You’ve definitely made my list this year 🎅', 'Hint: it fits in a small box 📦']

function Bubble({ m, onReport }: { m: ChatMessage; onReport: (m: ChatMessage) => void }) {
  const time = asDate(m.created_at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
  return (
    <div className={cn('group flex', m.is_mine ? 'justify-end' : 'justify-start')}>
      <div className={cn('max-w-[82%] rounded-2xl px-3.5 py-2 text-[15px] shadow-sm', m.is_mine ? 'rounded-br-md bg-burgundy text-ivory' : 'rounded-bl-md border border-border bg-white', m.removed && 'italic opacity-70')}>
        {!m.is_mine && <p className="mb-0.5 text-[11px] font-medium text-gold">{m.sender_label === 'Secret Santa' ? '🎅 Secret Santa' : m.sender_label}</p>}
        {m.kind === 'hint' && !m.removed && <p className={cn('mb-0.5 flex items-center gap-1 text-[11px] font-medium', m.is_mine ? 'text-gold-soft' : 'text-burgundy')}><Eye className="size-3" />Hint</p>}
        <p className="whitespace-pre-wrap break-words">{m.message}</p>
        <p className={cn('mt-1 flex items-center justify-end gap-1 text-[10px]', m.is_mine ? 'text-ivory/70' : 'text-stone')}>
          {time}
          {m.is_mine && (m.read_at ? <CheckCheck className="size-3.5 text-gold" aria-label="Read" /> : <Check className="size-3.5" aria-label="Sent" />)}
          {!m.is_mine && !m.removed && <button aria-label="Report message" title="Report" onClick={() => onReport(m)} className="ml-1 opacity-0 transition-opacity focus:opacity-100 group-hover:opacity-100 max-md:opacity-60"><Flag className="size-3" /></button>}
        </p>
      </div>
    </div>
  )
}

function Thread({ id }: { id: number }) {
  const qc = useQueryClient()
  const nav = useNavigate()
  const [msgs, setMsgs] = useState<ChatMessage[]>([])
  const [text, setText] = useState('')
  const [asHint, setAsHint] = useState(false)
  const [emoji, setEmoji] = useState(false)
  const [report, setReport] = useState<ChatMessage | null>(null)
  const [reason, setReason] = useState('')
  const endRef = useRef<HTMLDivElement>(null)

  const { data, error, isLoading } = useQuery({ queryKey: ['thread', id], queryFn: () => messageApi.thread(id), retry: false, refetchOnWindowFocus: false })
  useEffect(() => { if (data) { setMsgs(data.messages); qc.invalidateQueries({ queryKey: ['conversations'] }); qc.invalidateQueries({ queryKey: ['dashboard'] }) } }, [data, qc])

  const socket = useChatSocket(id, {
    onMessage: (m) => {
      setMsgs((cur) => (cur.some((x) => x.id === m.id) ? cur : [...cur, m]))
      if (!m.is_mine) { socket.send({ type: 'read' }); qc.invalidateQueries({ queryKey: ['conversations'] }) }
    },
    onRead: (ids) => setMsgs((cur) => cur.map((m) => (ids.includes(m.id) ? { ...m, read_at: new Date().toISOString() } : m))),
  })
  useLayoutEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [msgs.length])

  const rest = useMutation({
    mutationFn: ({ message, kind }: { message: string; kind: 'text' | 'hint' }) => messageApi.send(id, message, kind),
    onSuccess: (m) => setMsgs((cur) => (cur.some((x) => x.id === m.id) ? cur : [...cur, m])),
    onError: (e) => toast.error(apiError(e).message),
  })
  const doReport = useMutation({
    mutationFn: () => messageApi.report(report!.id, reason.trim()),
    onSuccess: () => { toast.success('Reported. The admins will review this message.'); setReport(null); setReason('') },
    onError: (e) => toast.error(apiError(e).message),
  })

  if (isLoading) return <div className="p-6"><PageLoader /></div>
  if (error || !data) return <div className="p-6"><ErrorState error={error} /></div>
  const conv = data.conversation
  const santa = conv.my_role === 'santa'

  const submit = () => {
    const message = text.trim()
    if (!message) return
    const kind = santa && asHint ? 'hint' : 'text'
    if (!socket.send({ type: 'message', message, kind })) rest.mutate({ message, kind })
    setText(''); setEmoji(false); setAsHint(false)
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex items-center gap-3 border-b border-border bg-white/80 px-3 py-3 backdrop-blur">
        <button aria-label="Back to chats" onClick={() => nav('/chat')} className="grid size-9 place-items-center rounded-full hover:bg-sand md:hidden"><ArrowLeft className="size-5" /></button>
        {santa ? <UserAvatar name={conv.counterpart_label} src={conv.counterpart_image} className="size-10" /> : <span className="grid size-10 place-items-center rounded-full bg-burgundy text-lg">🎅</span>}
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{conv.counterpart_label}</p>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><span className={cn('size-1.5 rounded-full', socket.status === 'open' ? 'bg-emerald-500' : 'bg-stone/50')} />{santa ? 'You are their Secret Santa — they can’t see who you are' : 'Your identity-hidden conversation'}</p>
        </div>
        <Lock className="size-4 text-gold" aria-label="Anonymous" />
      </header>

      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto bg-[radial-gradient(circle_at_20%_10%,rgba(214,181,109,0.12),transparent_40%)] px-3 py-4">
        {msgs.length === 0 && <p className="mx-auto mt-10 max-w-xs text-center text-sm text-muted-foreground">{santa ? 'Say hello — or drop a gentle hint. They’ll never know it’s you. 🎅' : 'Your Secret Santa may write to you here. You can reply anytime. 🎁'}</p>}
        {msgs.map((m) => <Bubble key={m.id} m={m} onReport={setReport} />)}
        <div ref={endRef} />
      </div>

      <div className="border-t border-border bg-white p-3 pb-safe">
        {santa && (
          <div className="mb-2 flex gap-1.5 overflow-x-auto pb-1">
            {HINTS.map((h) => <button key={h} onClick={() => { setText(h); setAsHint(true) }} className="shrink-0 rounded-full border border-gold/50 bg-accent/40 px-3 py-1 text-xs text-burgundy-dark hover:bg-accent">{h}</button>)}
          </div>
        )}
        {emoji && <div className="mb-2 flex flex-wrap gap-1 rounded-xl bg-sand p-2">{EMOJI.map((e) => <button key={e} onClick={() => setText((t) => t + e)} className="grid size-9 place-items-center rounded-lg text-xl hover:bg-white" aria-label={`Insert ${e}`}>{e}</button>)}</div>}
        <div className="flex items-end gap-2">
          <Button type="button" variant="ghost" size="icon-lg" aria-label="Emoji" onClick={() => setEmoji((v) => !v)}><Smile className="size-5" /></Button>
          <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={1} maxLength={1000} placeholder={asHint ? 'Write a hint…' : 'Write a message…'} aria-label="Message"
            className="max-h-32 min-h-10 resize-none rounded-2xl" onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit() } }} />
          <Button size="icon-lg" aria-label="Send" disabled={!text.trim()} onClick={submit}><Send className="size-4" /></Button>
        </div>
        {santa && <label className="mt-2 flex items-center gap-2 text-xs text-muted-foreground"><input type="checkbox" checked={asHint} onChange={(e) => setAsHint(e.target.checked)} className="accent-burgundy" />Send as a hint</label>}
      </div>

      <Dialog open={!!report} onOpenChange={(o) => !o && setReport(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Report this message</DialogTitle><DialogDescription>Admins can only read reported messages. They can reveal the sender only to investigate a policy violation, and that action is logged.</DialogDescription></DialogHeader>
          <p className="rounded-xl bg-sand p-3 text-sm italic">“{report?.message}”</p>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="What’s wrong with it?" rows={3} maxLength={500} />
          <DialogFooter><Button variant="ghost" onClick={() => setReport(null)}>Cancel</Button><Button disabled={reason.trim().length < 3 || doReport.isPending} onClick={() => doReport.mutate()}>Send report</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function ConversationList({ list, activeId }: { list: Conversation[]; activeId?: number }) {
  return (
    <ul className="divide-y divide-border">
      {list.map((c) => (
        <li key={c.id}>
          <Link to={`/chat/${c.id}`} className={cn('flex items-center gap-3 px-4 py-3.5 hover:bg-sand/70', activeId === c.id && 'bg-sand')}>
            {c.my_role === 'santa' ? <UserAvatar name={c.counterpart_label} src={c.counterpart_image} /> : <span className="grid size-10 place-items-center rounded-full bg-burgundy text-lg">🎅</span>}
            <div className="min-w-0 flex-1">
              <p className="flex items-center justify-between gap-2"><span className="truncate font-medium">{c.counterpart_label}</span><span className="shrink-0 text-[11px] text-muted-foreground">{c.last_message_at ? timeAgo(c.last_message_at) : ''}</span></p>
              <p className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
                <span className="truncate">{c.last_message ?? (c.my_role === 'santa' ? 'You’re their Secret Santa' : 'Waiting to hear from your Santa')}</span>
                {c.unread_count > 0 && <span className="grid min-w-5 place-items-center rounded-full bg-burgundy px-1.5 text-[11px] text-ivory">{c.unread_count}</span>}
              </p>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  )
}

export default function Chat() {
  usePageTitle('Anonymous chat')
  const { id } = useParams()
  const activeId = id ? Number(id) : undefined
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['conversations'], queryFn: messageApi.conversations, refetchInterval: 20_000 })
  if (isLoading) return <PageLoader />
  if (error) return <ErrorState error={error} retry={refetch} />
  if (!data || data.length === 0) return <EmptyState icon={MessageCircleHeart} title="Chats open after the reveal" text="Once the admin reveals the names you’ll be able to message your recipient and hear from your own Secret Santa — all anonymously." action={<LinkButton to="/dashboard" variant="outline">Back home</LinkButton>} />
  return (
    <div className="-mx-4 -my-6 flex h-[calc(100dvh-8.5rem)] overflow-hidden border-border bg-card md:mx-0 md:my-0 md:h-[calc(100dvh-7rem)] md:rounded-3xl md:border md:shadow-soft">
      <aside className={cn('w-full shrink-0 overflow-y-auto border-r border-border md:block md:w-80', activeId && 'hidden')}>
        <h1 className="border-b border-border px-4 py-4 font-display text-xl text-burgundy">Anonymous chat</h1>
        <ConversationList list={data} activeId={activeId} />
      </aside>
      <section className={cn('min-w-0 flex-1', !activeId && 'hidden md:block')}>
        {activeId ? <Thread key={activeId} id={activeId} /> : <div className="grid h-full place-items-center p-6 text-center text-sm text-muted-foreground"><div><MessageCircleHeart className="mx-auto mb-2 size-8 text-gold" />Pick a conversation to start.</div></div>}
      </section>
    </div>
  )
}
