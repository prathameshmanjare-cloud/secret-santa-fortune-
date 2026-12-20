import { useCallback, useEffect, useRef, useState } from 'react'
import { getAccessToken, refreshSession } from '@/services/api'
import type { ChatMessage } from '@/types'

const WS_BASE = import.meta.env.VITE_WS_URL ?? `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/ws`

interface Handlers { onMessage: (m: ChatMessage) => void; onRead: (ids: number[]) => void }
export type SocketStatus = 'connecting' | 'open' | 'closed'

/** Authenticated WebSocket for one conversation. Auth is the first frame, never the URL. */
export function useChatSocket(conversationId: number | null, handlers: Handlers) {
  const [status, setStatus] = useState<SocketStatus>('closed')
  const ws = useRef<WebSocket | null>(null)
  const h = useRef(handlers)
  h.current = handlers

  useEffect(() => {
    if (!conversationId) return
    let stopped = false
    let attempt = 0
    let reconnect: ReturnType<typeof setTimeout> | undefined
    let ping: ReturnType<typeof setInterval> | undefined

    const connect = () => {
      if (stopped) return
      setStatus('connecting')
      const sock = new WebSocket(`${WS_BASE}/chat/${conversationId}`)
      ws.current = sock
      sock.onopen = () => sock.send(JSON.stringify({ type: 'auth', token: getAccessToken() }))
      sock.onmessage = (ev) => {
        let f: { type: string; message?: ChatMessage; message_ids?: number[] }
        try { f = JSON.parse(ev.data) } catch { return }
        if (f.type === 'ready') { attempt = 0; setStatus('open'); ping = setInterval(() => sock.readyState === 1 && sock.send('{"type":"ping"}'), 25_000) }
        else if (f.type === 'message' && f.message) h.current.onMessage(f.message)
        else if (f.type === 'read' && f.message_ids) h.current.onRead(f.message_ids)
      }
      sock.onclose = (e) => {
        clearInterval(ping)
        setStatus('closed')
        if (stopped || e.code === 4403) return // access removed: do not hammer the server
        const wait = Math.min(15_000, 800 * 2 ** attempt++)
        reconnect = setTimeout(async () => { if (e.code === 4401) await refreshSession(); connect() }, wait)
      }
    }
    connect()
    return () => { stopped = true; clearTimeout(reconnect); clearInterval(ping); ws.current?.close(); ws.current = null }
  }, [conversationId])

  const send = useCallback((payload: object) => {
    if (ws.current?.readyState === WebSocket.OPEN) { ws.current.send(JSON.stringify(payload)); return true }
    return false
  }, [])
  return { status, send }
}
