# Secret Santa 2026 🎄
**Rotaract Club of Pune City Fortune** · *A Little Mystery, A Lot of Magic.*

A private Secret Santa app for club members: email-OTP sign-in, wishlists, a cryptographically random draw, an admin-controlled reveal, anonymous real-time chat and a gift tracker. React + FastAPI + PostgreSQL, installable as a PWA.

```
secret-santa/
├─ frontend/   React 19 · TypeScript · Vite · Tailwind v4 · shadcn/ui · Framer Motion · TanStack Query · RHF + Zod
├─ backend/    FastAPI · SQLAlchemy 2 · Alembic · PyJWT · WebSockets · pytest (130 tests)
├─ render.yaml docker-compose.yml .env.example
```

## Run it locally

**Backend** (Python 3.11+)
```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
cp ../.env.example .env          # edit; set ADMIN_BOOTSTRAP_EMAIL to your own email
docker compose -f ../docker-compose.yml up -d db     # PostgreSQL (or point DATABASE_URL at your own)
alembic upgrade head
uvicorn app.main:app --reload --port 8000            # Swagger UI: http://localhost:8000/api/docs
```
SQLite also works for a quick look: `DATABASE_URL=sqlite:///./dev.db`.

**Frontend** (Node 22+)
```bash
cd frontend && npm install && npm run dev            # http://localhost:5173  (proxies /api → :8000)
```

**First admin.** Set `ADMIN_BOOTSTRAP_EMAIL` before first start; an admin is created only when none exists. Sign in with that email. With `EMAIL_PROVIDER=console` the code is printed in the server log and shown on the login screen (never in production — the server refuses to boot in production with the console provider).

**Tests:** `cd backend && pytest` · **Build:** `cd frontend && npm run build`

## How a season runs
1. **Admin → Event settings:** event date (27 Dec, offline gift handover), **gift photo deadline** (24 Dec 23:59), venue, budget, invitation code.
2. Members self-register (email OTP + invitation code) → admin **Approvals**; or admins add / CSV-import members.
3. Members add a **wishlist** and upload a **childhood photo** (Profile).
4. **Draw:** *Generate* → automatic validation → *Lock*.
5. **Reveal, stage 1:** givers learn whom they gift. They buy the gift and upload a **gift photo** before the deadline.
6. **Event day (27 Dec), live reveal:** an admin opens **Live reveal**, picks a member, and that member's Santa's **childhood photo** appears with a 5-second countdown. The member guesses out loud; the admin presses Yes/No. Yes → celebration, No → "wrong one"; the Santa's **name is never shown** either way. Members cannot see their Santa in the app.
7. Gifts are handed over offline at the event.

The anonymous chat and gift-status tracker still exist in the API but are hidden from the UI to keep the app simple.

## Privacy model (enforced on the server)
- No member API returns the allocation. Admins can see pairings and gift status only via `GET /admin/tracker` (page: Progress tracker); each view is audit-logged without the pairs.
- (Older note) The draw endpoints below still return counts only. `GET /admin/draw/status` returns counts and rule checks only; the audit log stores counts and batch ids, never pairs.
- A member can only query *their own* assignment, and only when `events.reveal_enabled` is true. Reveal state lives in the database, not in the frontend.
- Live reveal: `POST /admin/draw/live-reveal/{member}/start` returns only `{childhood_photo, gift_photo}` (admin only); the audit log records the member and the result, never the Santa. Photo files get random names (no user id in URLs). Photos are not EXIF-stripped; Cloudinary or a client-side step can do that.
- Chat (API only, hidden in UI): messages are keyed to one assignment; both parties are checked on every REST call and every WebSocket frame. The recipient sees “Secret Santa”; no ids, names, photos or numbers of the sender are ever serialised for them.
- Moderation: admins see **only reported messages**, without identity. Disclosing a sender needs a written justification and is audit-logged. The policy text is shown to members and admins (`/api/public/moderation-policy`).
- Locked allocation: no regeneration. Removing a member afterwards uses the **exceptional reassignment** workflow (dry-run consequences → explicit confirm → reason; after reveal also a typed phrase). It creates a *complete new* allocation and archives the old one (`is_active=false`) — nothing is edited in place.

## Allocation engine
`backend/app/services/allocation.py` — Fisher–Yates shuffle on `secrets.randbelow` with rejection of fixed points (uniform over derangements; Sattolo fallback). `draw_service.py` builds, validates (5 rules) and stores a batch in **one transaction**. The database backs this with partial unique indexes (`WHERE is_active`) on `(event, giver)` and `(event, recipient)` plus `CHECK (giver <> recipient)`.

## Configuration
All secrets are environment variables — see [.env.example](.env.example).

| Area | Variables |
|---|---|
| Core | `ENVIRONMENT`, `DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGINS`, `COOKIE_SECURE`, `COOKIE_SAMESITE` |
| OTP email | `EMAIL_PROVIDER` (`smtp`\|`resend`\|`console`), `EMAIL_FROM`, `OTP_*` limits |
| SMTP | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_STARTTLS` / `SMTP_SSL` |
| Resend | `RESEND_API_KEY` |
| Images | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` |

**Email setup.** Everything — sign-in, registration, identity — is the member's email address (stored lowercase, unique). Codes are sent by email. Pick one: *SMTP* (e.g. Brevo/SendGrid/Zoho/SES, or Gmail with an app password) or *Resend*. Use a sender on a domain you control with SPF/DKIM set up, or codes will land in spam. In production the app **refuses to start** unless a real provider, a strong `JWT_SECRET`, `COOKIE_SECURE=true` and explicit CORS origins are configured.

**Auth design.** Short-lived JWT access token (15 min) kept in memory; opaque refresh token in an `httpOnly` cookie, stored hashed, rotated on every use, with replay detection (a reused token revokes all of that user’s sessions). OTPs are HMAC-hashed, expire (5 min), are single-use, limited to 5 attempts, 30 s resend cooldown, 5/hour per number, plus per-IP limits. Unknown emails get the same response as known ones and nothing is sent.

## Deploy
**Backend → Render:** New → Blueprint → this repo (uses [render.yaml](render.yaml): runs `alembic upgrade head` before each deploy). Fill the `sync: false` variables. Keep **one instance** (rate limiter + WebSocket hub are in-process).

**Frontend → Vercel:** root directory `frontend`. In [frontend/vercel.json](frontend/vercel.json) replace `YOUR-API.onrender.com` with your Render host — `/api/*` is proxied so cookies are same-site. Set `VITE_WS_URL=wss://YOUR-API.onrender.com/api/ws` (WebSockets connect directly) and add the Vercel origin to the backend’s `CORS_ORIGINS` (also checked on the WS handshake).

## PWA
Manifest, maskable icons, service worker (Workbox) and an install banner (Android/desktop prompt; iOS “Add to Home Screen” hint). The service worker precaches the **static app shell only**; `/api/*` and image CDN are `NetworkOnly`, so assignments, OTP and messages are never cached. The API also sends `Cache-Control: no-store`.

## API
Swagger at `/api/docs`. Auth, registrations, members, wishlist, secret-santa, messages (+ `WS /api/ws/chat/{id}`, first frame `{"type":"auth","token":…}` so tokens never appear in URLs), gifts, notifications, announcements, and `/api/admin/*` (members, CSV import/export, approvals, draw, event settings, announcements/reminders, reports, gift & wishlist stats, audit logs). Errors are always `{"error": {"code", "message", "details"}}`; lists are paginated.

## Tests (`backend/app/tests`, 130)
Allocation (no self-assignment, unique recipients, odd/even/minimum, DB constraints, lock, reveal restrictions, reassignment incl. post-reveal) · Auth (valid/invalid/expired OTP, attempt limit, cooldown, single use, duplicates, refresh rotation + replay, CSRF origin) · Authorisation (member vs admin API, assignment hidden pre-reveal, no leak of giver identity through any member API, wishlist ownership) · Messaging (membership, anonymity, WebSocket rejection cases, realtime delivery, read receipts, moderation) · Gift tracker.

## Honest status & known limits
- **Verified here:** 130 backend tests (SQLite); the Alembic migration (up/down, `alembic check`, PostgreSQL SQL rendering inspected); frontend type-check + production build; manual browser run of registration → OTP → approval, draw → lock → reveal → gift-opening animation, and live chat with a second WebSocket client.
- **Not verified:** a live PostgreSQL instance (none was available in the build environment — run `alembic upgrade head` + `pytest` against Postgres once before launch), real SMTP / Resend / Cloudinary calls (the code follows their documented APIs; send yourself a test code before launch), installing the PWA on a physical phone, and automated browser/E2E tests.
- Rate limiting and the chat hub are in-memory → single API instance. Swap `core/ratelimit.py` for Redis to scale out.
- Notifications are in-app only; `services/notifications.py` has a channel registry ready for more channels.
- Event reminders are sent manually from Admin → Announcements → “Send reminder” (no scheduler).
