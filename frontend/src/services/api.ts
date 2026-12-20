import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import type { TokenResponse } from '@/types'

export const API_BASE = import.meta.env.VITE_API_URL ?? '/api'

let accessToken: string | null = null
export const getAccessToken = () => accessToken
export const setAccessToken = (t: string | null) => { accessToken = t }

export const api = axios.create({ baseURL: API_BASE, withCredentials: true, timeout: 20000 })

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (accessToken) config.headers.set('Authorization', `Bearer ${accessToken}`)
  return config
})

let refreshing: Promise<TokenResponse | null> | null = null
type AuthListener = (res: TokenResponse | null) => void
let listener: AuthListener = () => {}
export const onAuthChange = (fn: AuthListener) => { listener = fn }

export function refreshSession(): Promise<TokenResponse | null> {
  // single-flight: concurrent 401s share one refresh call
  refreshing ??= axios
    .post<TokenResponse>(`${API_BASE}/auth/refresh`, null, { withCredentials: true })
    .then((r) => { setAccessToken(r.data.access_token); return r.data })
    .catch(() => { setAccessToken(null); return null })
    .finally(() => { refreshing = null })
  return refreshing
}

api.interceptors.response.use(
  (r) => r,
  async (error: AxiosError) => {
    const original = error.config as (InternalAxiosRequestConfig & { _retried?: boolean }) | undefined
    const url = original?.url ?? ''
    if (error.response?.status === 401 && original && !original._retried && !url.includes('/auth/')) {
      original._retried = true
      const res = await refreshSession()
      if (res) { listener(res); return api(original) }
      listener(null)
    }
    return Promise.reject(error)
  },
)

export interface ApiErrorInfo { message: string; code?: string; fields: Record<string, string>; status?: number }

export function apiError(e: unknown): ApiErrorInfo {
  if (axios.isAxiosError(e)) {
    const err = e.response?.data?.error
    const fields: Record<string, string> = {}
    if (Array.isArray(err?.details)) for (const d of err.details) if (d?.field) fields[d.field] = d.message
    if (err?.message) return { message: err.message, code: err.code, fields, status: e.response?.status }
    if (e.code === 'ECONNABORTED' || !e.response) return { message: 'Cannot reach the server. Check your connection.', fields, status: 0 }
  }
  return { message: 'Something went wrong. Please try again.', fields: {} }
}
