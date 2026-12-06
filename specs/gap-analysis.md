# Gap analysis — AbyssiniaBooking (December 2026)

Scope: the whole system as it stands on `feat/easy-floor-setup` — Supabase schema and RLS, the Express API,
the Next.js guest site, the merchant portal and the admin console. Each finding has a severity, what was
done about it in this branch, and what is still open.

Severity: **Critical** = data loss, money or privilege at risk now · **High** = wrong behaviour users will hit ·
**Medium** = missing product capability or scaling limit · **Low** = polish.

## Before you deploy: apply the migrations

Three migrations in `supabase/migrations/` are not applied yet. Several fixes below only take effect once they are:

| Migration | What it does |
|---|---|
| `20261205000000_bookable_beds.sql` | Bookable beds / table layout columns used by the floor builder |
| `20261206000000_merchant_review_flow.sql` | Review notes, submission dates and history for applications and listings; private `merchant-documents` bucket |
| `20261206120000_security_hardening.sql` | Drops the unsafe RLS policies, adds `floor_activity`, the no-double-booking constraint and the one-booking-per-payment index |

Apply them with `supabase db push` (or paste them in the SQL editor in that order). The hardening migration
prints a warning instead of failing if existing confirmed bookings already overlap; fix those rows and re-run it.

## 1. Security

| # | Sev | Finding | Status |
|---|---|---|---|
| S1 | Critical | **Anyone could make themselves admin.** The browser holds the anon key and the user's JWT, so every RLS policy is reachable directly. "Users can update own profile" let a user set `role = 'admin'`. | **Fixed** — policy dropped (hardening migration). Profile writes go through the API. |
| S2 | Critical | **Merchants could approve themselves.** Owner policies on `businesses` and `merchant_verifications` allowed setting `is_approved = true` or inserting an approved verification. Owner policies on `rooms` / `floor_plans` allowed editing live listings without review. | **Fixed** — policies dropped; all writes go through the API's service role, which enforces ownership and status. |
| S3 | Critical | **Booking data was public.** `bookings` (confirmed) and `reservation_locks` were readable by anyone: guest ids, payment ids, dates. They were only public so the floor map could listen for changes. | **Fixed** — policies dropped; the floor now listens to a new `floor_activity` table (property, spot, time only) filled by a trigger. |
| S4 | Critical | **Price was set by the client.** `POST /payments/initiate` stored whatever `amount` the browser sent. | **Fixed** — the server prices the stay from the locked room (`lib/pricing.ts`: nights × rate, 7% service fee, 15% VAT) and ignores the client amount; the response returns the breakdown. |
| S5 | High | Sign-in on the shared service-role Supabase client replaced its session, so later "service" queries ran as the last user who logged in (this is what hid applications from the admin queue). | **Fixed** — `createAuthClient()` gives each sign-in its own client. |
| S6 | High | No rate limit on register / login. | **Fixed** — 30 requests per 15 minutes per IP on register, login and refresh. **Open:** the limiter is in memory; use Redis or the gateway once there is more than one API instance. |
| S7 | High | Mock payment confirmation was on by default everywhere, including production. | **Fixed** — off by default when `NODE_ENV=production`. |
| S8 | High | Payment callback endpoint accepts anything and does nothing. | **Open** — must verify the gateway signature and confirm the booking when real gateways are wired. |
| S9 | Medium | No email verification: accounts are created with `email_confirm: true`. | **Open** — send a confirmation link before a merchant can apply. |
| S10 | Medium | Merchant documents (licence, TIN, ID) were URLs typed by the merchant. | **Fixed** — real uploads to a private bucket; admins see them through 10-minute signed links. |
| S11 | Low | Access tokens expired after an hour and the user was silently signed out mid-flow. | **Fixed** — refresh token stored; the client refreshes once on a 401 and retries (`POST /v1/auth/refresh`). |

## 2. Booking integrity

| # | Sev | Finding | Status |
|---|---|---|---|
| B1 | Critical | **Double booking.** Two guests could confirm the same room for overlapping dates (the check and the insert were separate; the lock check ignored dates). | **Fixed** — date-aware lock check, re-check at confirmation, and a database exclusion constraint `bookings_no_overlap` as the backstop (hardening migration). Conflicts return 409. |
| B2 | High | One payment could confirm several bookings (replayed confirm call). | **Fixed** — payment must be pending (conditional update) and a unique index `bookings_payment_once`. |
| B3 | High | Locks could be taken on unapproved properties, inactive rooms, rooms of another property, past dates, check-out before check-in, or more guests than the room holds. | **Fixed** — all validated in `createLock`; stays capped at 60 nights. |
| B4 | High | Unapproved properties were visible and bookable by id. | **Fixed** — property detail returns 404 unless approved. |
| B5 | Medium | Guests could cancel a stay that had already started; two cancel calls raced. | **Fixed** — refused once started; conditional update. |
| B6 | Medium | "Upcoming" and "past" bookings were split on check-in, so a current stay showed as past. | **Fixed** — split on check-out. |
| B7 | Medium | Refunds are reported as `processed` but nothing is recorded or paid back. | **Open** — needs a `refunds` table and the gateway refund call. |
| B8 | Low | Expired locks are released by a timer inside the API process. | **Open** — move to a `pg_cron` job so it runs with zero or many API instances. |
| B9 | Low | The checkout page showed the nightly rate as the total for multi-night stays. | **Fixed** — shows rate × nights, matching the server. |

## 3. Merchant onboarding and review

| # | Sev | Finding | Status |
|---|---|---|---|
| M1 | Critical | Applications never reached the admin queue (ambiguous PostgREST embed + S5). | **Fixed.** |
| M2 | High | No rejection reasons, no history, an application could be decided twice, rejected merchants were stuck on "pending". | **Fixed** — reason required (≥ 3 characters), history timeline, pending-only conditional decisions, rejected merchants return to the form with answers and the reason. |
| M3 | High | Listings had no review states besides approved/not; no way to send a listing back. | **Fixed** — `pending → live` or `changes_requested` with a note the merchant sees; resubmission allowed. |
| M4 | Medium | Live listings cannot be edited (by design: edits would bypass review), but their floor plans can. | **Open** — decide one rule: either edits to a live listing go back to review as a draft copy, or floor edits are blocked too. |
| M5 | Medium | No admin user management: cannot suspend a merchant, unpublish a listing or change roles from the console. | **Open.** |
| M6 | Medium | No notifications: merchants learn about decisions only by opening the portal (it re-checks every 20 s). | **Open** — email on submit / approve / reject. |

## 4. Merchant tools

| # | Sev | Finding | Status |
|---|---|---|---|
| T1 | Medium | Dashboard occupancy was a hard-coded 68%. | **Fixed** — booked room-nights ÷ (active rooms × days elapsed this month). |
| T2 | Medium | Analytics and payouts pages are placeholders. | **Open.** |
| T3 | Low | Floor map was flat tiles. | **Fixed** — rooms separated by walls with door gaps, tiled floors, a garden plinth with planters around the building. |

## 5. Performance

| # | Sev | Finding | Status |
|---|---|---|---|
| P1 | Medium | Search ran 3 queries per property (N+1). | **Fixed** — rooms, bookings and locks fetched in one query each. |
| P2 | Medium | Merchant property list counted rooms per property. | **Fixed** — one batched query. |
| P3 | Low | API responses were cached by Next's fetch. | **Fixed** — client uses `cache: 'no-store'`. |

## 6. Engineering

| # | Sev | Finding | Status |
|---|---|---|---|
| E1 | High | No tests and no CI. | **Partly fixed** — first unit tests (`apps/api/test`: pricing, rate limiter; `npm test -w @ethiopia-booking/api`) and `.github/workflows/ci.yml` (spec validation, generated types up to date, type-checks, tests). **Open:** API integration tests against a local Supabase, and the scenarios in `specs/features/*.feature` as end-to-end tests. |
| E2 | Low | Database errors surfaced as bare 500s when a migration was missing. | **Fixed** — "column does not exist" errors name the migration to apply. |
| E3 | Low | Admin and merchant screens are mostly English in `am.json`. | **Open** — needs translation. |

## Suggested order for what is open

1. Apply the three migrations (unblocks S1–S3, B1–B2, M2–M3).
2. Real payment gateway with signed callbacks (S8) and recorded refunds (B7) — required before taking money.
3. Email verification and decision emails (S9, M6).
4. Rule for editing live listings (M4) and admin suspension / unpublish (M5).
5. Integration and end-to-end tests (E1), shared rate-limit store and `pg_cron` lock expiry (S6, B8) before running more than one API instance.
6. Analytics, payouts and Amharic translations (T2, E3).
