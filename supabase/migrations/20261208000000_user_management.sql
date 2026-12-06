-- User management: email verification, password reset, sign-in lockout, suspension, admin two-step
-- codes, and the profile details collected at registration.
-- Everything here is read and written only by the API (service role); RLS is on with no policies.

alter table public.profiles
  add column if not exists email_verified_at timestamptz,
  add column if not exists preferred_language text not null default 'en' check (preferred_language in ('en', 'am')),
  add column if not exists business_type text check (business_type in ('hotel', 'pension', 'restaurant', 'cafe', 'both')),
  add column if not exists signup_subcity text,
  add column if not exists suspended_at timestamptz,
  add column if not exists suspended_reason text;

-- Accounts that existed before verification was introduced count as verified.
update public.profiles set email_verified_at = coalesce(created_at, now()) where email_verified_at is null;

-- One-time codes: 6-digit email verification codes and password-reset link tokens (hashed, never stored raw).
create table if not exists public.auth_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  purpose text not null check (purpose in ('verify_email', 'reset_password')),
  code_hash text not null,
  attempts integer not null default 0,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists auth_codes_user_purpose_idx on public.auth_codes (user_id, purpose, created_at desc);
create index if not exists auth_codes_hash_idx on public.auth_codes (code_hash);
alter table public.auth_codes enable row level security;

-- Failed sign-ins per email: 5 in a row lock the account for 15 minutes.
create table if not exists public.auth_lockouts (
  email text primary key,
  failed_count integer not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.auth_lockouts enable row level security;

-- Admin sign-in step 2: the session from step 1 is parked here until the authenticator code checks out.
create table if not exists public.mfa_challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  refresh_token text not null,
  attempts integer not null default 0,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table public.mfa_challenges enable row level security;

-- Admin authenticator secrets live apart from profiles, which signed-in users can read for themselves.
create table if not exists public.admin_mfa (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  secret text not null,
  enabled_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.admin_mfa enable row level security;
