export type Role = 'MEMBER' | 'ADMIN'
export type RegistrationStatus = 'PENDING' | 'APPROVED' | 'REJECTED'
export type GiftStatus = 'PLANNING' | 'PURCHASED' | 'WRAPPED' | 'DELIVERED'
export type EventStatus = 'REGISTRATION' | 'DRAWN' | 'LOCKED' | 'REVEALED'

export interface User {
  id: number
  full_name: string
  email: string
  profile_image: string | null
  childhood_photo?: string | null
  membership_info: string | null
  role: Role
  registration_status: RegistrationStatus
  is_active: boolean
  created_at: string
}

export interface TokenResponse { access_token: string; token_type: string; expires_in: number; user: User }
export interface OtpResponse { message: string; resend_after_seconds: number; expires_in_seconds: number; debug_otp?: string | null }

export interface PublicEvent {
  club_name: string; tagline: string; event_name: string; description: string | null
  event_date: string | null; venue: string | null; gift_budget: string | number; currency: string
  registration_open: boolean; registration_close: string | null; participant_count: number; event_status: EventStatus
}

export interface Recipient { full_name: string; profile_image: string | null }

export interface Dashboard {
  user: User
  event: { event_name: string; event_date: string | null; venue: string | null; gift_budget: string | number; currency: string
    allocation_locked: boolean; reveal_enabled: boolean; event_status: EventStatus }
  my_secret_santa: { state: 'not_drawn' | 'locked' | 'revealed' | 'unassigned'; recipient: Recipient | null; opened: boolean }
  wishlist_completion: number
  gift_status: GiftStatus
  unread_messages: number
  unread_notifications: number
  announcements: Announcement[]
}

export interface Announcement { id: number; title: string; content: string; created_at: string; updated_at?: string }

export interface WishlistItem { id: number; title: string; description: string | null; product_url: string | null; priority: boolean }
export interface Wishlist {
  favourite_colours: string[]; hobbies: string[]; favourite_snacks: string[]; favourite_brands: string[]; interests: string[]
  preferences: string | null; dislikes: string | null; items: WishlistItem[]; completion_percent: number
}

export interface MyAssignment {
  reveal_enabled: boolean; has_assignment: boolean; revealed: boolean; opened: boolean
  conversation_id: number | null; recipient: Recipient | null
}

export interface Conversation {
  id: number; my_role: 'santa' | 'recipient'; counterpart_label: string; counterpart_image: string | null
  unread_count: number; last_message: string | null; last_message_at: string | null
}
export interface ChatMessage {
  id: number; conversation_id: number; message: string; kind: 'text' | 'hint'; created_at: string
  read_at: string | null; is_mine: boolean; sender_label: string; removed: boolean
}

export interface Gift {
  status: GiftStatus; notes: string | null; progress_percent: number; updated_at: string | null
  gift_photo: string | null; gift_photo_at: string | null; gift_photo_deadline: string | null; deadline_passed: boolean
  history: { status: GiftStatus; notes: string | null; created_at: string }[]
}


export interface AppNotification { id: number; title: string; message: string; type: string; link: string | null; is_read: boolean; created_at: string }
export interface Page<T> { items: T[]; total: number; page: number; page_size: number }

export interface AdminMember extends User { is_eligible: boolean }
export interface AdminDashboard {
  total_members: number; approved_members: number; pending_registrations: number; eligible_participants: number
  draw: { event_status: EventStatus; has_allocation: boolean; locked: boolean; reveal_enabled: boolean }
  wishlists: WishlistStats
  gifts_purchased: number; gifts_delivered: number; gift_progress: GiftProgress; open_reports: number
}
export interface WishlistStats { participants: number; average_completion: number; complete: number; in_progress: number; not_started: number }
export interface GiftProgress { total_givers: number; counts: Record<GiftStatus, number>; purchased_or_later: number; delivered: number; overall_percent: number }
export interface DrawStatus {
  event_status: EventStatus; eligible_count: number; min_required: number; pending_registrations: number
  has_allocation: boolean; batch_id: string | null; allocation_locked: boolean; reveal_enabled: boolean
  validation: { has_allocation: boolean; valid: boolean; checks: { rule: string; passed: boolean }[]; stale: boolean; stale_reasons: string[] }
  can_generate: boolean; can_lock: boolean; can_reveal: boolean; can_reassign: boolean
  history: { batch_id: string; participants: number; created_at: string; active: boolean; superseded_at: string | null; reason: string | null }[]
}
export interface ReassignPreview {
  dry_run: boolean; revealed: boolean; participants_after: number; removed: number; message: string; required_confirmation_text: string | null
}
export interface EventAdmin {
  id: number; event_name: string; description: string | null; event_date: string | null; venue: string | null
  gift_budget: string | number; currency: string; registration_open: boolean; registration_close: string | null
  invitation_code: string; allocation_locked: boolean; reveal_enabled: boolean; gift_photo_deadline: string | null; event_status: EventStatus
}
export interface AuditLog { id: number; admin_user_id: number | null; admin_name: string | null; action: string; entity_type: string
  entity_id: string | null; metadata: Record<string, unknown> | null; created_at: string }
export interface Report { id: number; message_id: number; message: string; message_kind: string; message_hidden: boolean
  message_sent_at: string; reason: string; status: 'OPEN' | 'DISMISSED' | 'ACTIONED'; action: string | null
  resolution_note: string | null; created_at: string; reviewed_at: string | null; identity_disclosed: boolean }
export interface ImportResult { created: number; skipped: { row: number; email: string; reason: string }[]; errors: { row: number; error: string }[] }

export interface TrackerPerson { id: number; full_name: string; profile_image: string | null }
export interface TrackerRow {
  id: number; full_name: string; email: string; profile_image: string | null
  has_profile_photo: boolean; has_childhood_photo: boolean; last_login_at: string | null; is_eligible: boolean
  wishlist_percent: number; wishlist_complete: boolean
  gives_to: TrackerPerson | null; receives_from: TrackerPerson | null
  reveal_opened: boolean; reveal_opened_at: string | null
  gift_status: GiftStatus | null; gift_purchased: boolean; gift_photo: boolean; gift_notes: string | null; gift_updated_at: string | null
  completed: boolean
}
export interface Tracker {
  has_allocation: boolean; locked: boolean; reveal_enabled: boolean
  summary: { members: number; completed: number; wishlists_complete: number; gifts_purchased: number; gifts_delivered: number; reveals_opened: number }
  members: TrackerRow[]
}
