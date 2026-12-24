import { api } from './api'
import type * as T from '@/types'

const d = <X,>(p: Promise<{ data: X }>) => p.then((r) => r.data)

export const publicApi = {
  event: () => d(api.get<T.PublicEvent>('/public/event')),
  policy: () => d(api.get<{ policy: string }>('/public/moderation-policy')),
}

export const authApi = {
  requestOtp: (email: string, purpose: 'login' | 'register') => d(api.post<T.OtpResponse>('/auth/request-otp', { email, purpose })),
  verifyOtp: (email: string, otp: string) => d(api.post<T.TokenResponse>('/auth/verify-otp', { email, otp })),
  register: (body: { full_name: string; email: string; membership_info?: string; invitation_code: string; otp: string }) =>
    d(api.post<T.TokenResponse>('/registrations', body)),
  logout: () => d(api.post('/auth/logout')),
  me: () => d(api.get<T.User>('/auth/me')),
}

export const memberApi = {
  dashboard: () => d(api.get<T.Dashboard>('/members/me/dashboard')),
  update: (body: { full_name?: string; email?: string | null; membership_info?: string | null }) => d(api.put<T.User>('/members/me', body)),
  uploadAvatar: (file: File) => { const f = new FormData(); f.append('file', file); return d(api.post<T.User>('/members/me/avatar', f)) },
  uploadChildhoodPhoto: (file: File) => { const f = new FormData(); f.append('file', file); return d(api.post<T.User>('/members/me/childhood-photo', f)) },
  announcements: () => d(api.get<T.Announcement[]>('/announcements')),
}

export const wishlistApi = {
  mine: () => d(api.get<T.Wishlist>('/wishlist/me')),
  saveProfile: (body: Partial<T.Wishlist>) => d(api.put<T.Wishlist>('/wishlist/me', body)),
  addItem: (body: Pick<T.WishlistItem, 'title' | 'description' | 'priority'> & { product_url: string | null }) => d(api.post<T.WishlistItem>('/wishlist/items', body)),
  editItem: (id: number, body: Pick<T.WishlistItem, 'title' | 'description' | 'priority'> & { product_url: string | null }) => d(api.put<T.WishlistItem>(`/wishlist/items/${id}`, body)),
  deleteItem: (id: number) => d(api.delete(`/wishlist/items/${id}`)),
  recipient: () => d(api.get<{ recipient_name: string; wishlist: T.Wishlist | null }>('/recipients/wishlist')),
}

export const santaApi = {
  mine: () => d(api.get<T.MyAssignment>('/secret-santa/my-assignment')),
  open: () => d(api.post('/secret-santa/open')),
}

export const messageApi = {
  conversations: () => d(api.get<T.Conversation[]>('/messages/conversations')),
  thread: (id: number) => d(api.get<{ conversation: T.Conversation; messages: T.ChatMessage[] }>(`/messages/${id}`)),
  send: (id: number, message: string, kind: 'text' | 'hint') => d(api.post<T.ChatMessage>(`/messages/${id}`, { message, kind })),
  report: (message_id: number, reason: string) => d(api.post('/messages/report', { message_id, reason })),
}

export const giftApi = {
  mine: () => d(api.get<T.Gift>('/gifts/me')),
  uploadPhoto: (file: File) => { const f = new FormData(); f.append('file', file); return d(api.post<T.Gift>('/gifts/me/photo', f)) },
  update: (status: T.GiftStatus, notes: string | null) => d(api.put<T.Gift>('/gifts/me', { status, notes })),
}

export const notificationApi = {
  list: (page = 1) => d(api.get<{ items: T.AppNotification[]; total: number; unread_count: number }>('/notifications', { params: { page, page_size: 30 } })),
  read: (id: number) => d(api.put(`/notifications/${id}/read`)),
  readAll: () => d(api.put('/notifications/read-all')),
}

export const adminApi = {
  dashboard: () => d(api.get<T.AdminDashboard>('/admin/dashboard')),
  members: (params: Record<string, unknown>) => d(api.get<T.Page<T.AdminMember>>('/admin/members', { params })),
  registrations: () => d(api.get<T.Page<T.AdminMember>>('/admin/registrations')),
  createMember: (body: { full_name: string; email: string; membership_info?: string; role?: T.Role }) => d(api.post<T.AdminMember>('/admin/members', body)),
  updateMember: (id: number, body: Record<string, unknown>) => d(api.put<T.AdminMember>(`/admin/members/${id}`, body)),
  deactivate: (id: number) => d(api.delete(`/admin/members/${id}`)),
  approve: (id: number) => d(api.post(`/admin/registrations/${id}/approve`)),
  reject: (id: number) => d(api.post(`/admin/registrations/${id}/reject`, {})),
  importCsv: (file: File) => { const f = new FormData(); f.append('file', file); return d(api.post<T.ImportResult>('/admin/members/import', f)) },
  exportCsv: () => api.get('/admin/members/export', { responseType: 'blob' }).then((r) => r.data as Blob),
  drawStatus: () => d(api.get<T.DrawStatus>('/admin/draw/status')),
  generate: (confirm_regenerate: boolean) => d(api.post<{ message: string }>('/admin/draw/generate', { confirm_regenerate })),
  lock: () => d(api.post<{ message: string }>('/admin/draw/lock')),
  reveal: () => d(api.post<{ message: string }>('/admin/draw/reveal')),
  liveMembers: () => d(api.get<{ user_id: number; full_name: string; profile_image: string | null; result: 'correct' | 'wrong' | null }[]>('/admin/draw/live-reveal/members')),
  liveStart: (id: number) => d(api.post<{ childhood_photo: string | null; gift_photo: string | null }>(`/admin/draw/live-reveal/${id}/start`)),
  liveResult: (id: number, correct: boolean) => d(api.post<void>(`/admin/draw/live-reveal/${id}/result`, { correct })),
  reassign: (body: { remove_user_ids: number[]; reason: string; confirm: boolean; confirmation_text?: string; dry_run: boolean }) => d(api.post<T.ReassignPreview>('/admin/draw/reassign', body)),
  settings: () => d(api.get<T.EventAdmin>('/admin/events/settings')),
  saveSettings: (body: Record<string, unknown>) => d(api.put<T.EventAdmin>('/admin/events/settings', body)),
  announcements: () => d(api.get<T.Announcement[]>('/admin/announcements')),
  createAnnouncement: (body: { title: string; content: string; notify: boolean }) => d(api.post<T.Announcement>('/admin/announcements', body)),
  editAnnouncement: (id: number, body: { title: string; content: string }) => d(api.put<T.Announcement>(`/admin/announcements/${id}`, body)),
  deleteAnnouncement: (id: number) => d(api.delete(`/admin/announcements/${id}`)),
  reminder: (body: { title: string; content: string }) => d(api.post('/admin/reminders', { ...body, notify: true })),
  wishlistStats: () => d(api.get<T.WishlistStats>('/admin/wishlist-stats')),
  tracker: () => d(api.get<T.Tracker>('/admin/tracker')),
  giftProgress: () => d(api.get<T.GiftProgress>('/admin/gift-progress')),
  audit: (params: Record<string, unknown>) => d(api.get<T.Page<T.AuditLog>>('/admin/audit-logs', { params })),
  reports: (status?: string) => d(api.get<T.Page<T.Report>>('/admin/reports', { params: { status } })),
  actOnReport: (id: number, action: string, note?: string) => d(api.put(`/admin/reports/${id}`, { action, note })),
  disclose: (id: number, justification: string) => d(api.post<{ sender_name: string; sender_email: string }>(`/admin/reports/${id}/disclose`, { justification })),
}
