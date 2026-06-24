-- Ethiopia Booking Platform — initial schema
-- Apply via Supabase CLI: supabase db push
-- Or paste into Supabase Dashboard → SQL Editor

create extension if not exists "pgcrypto";

-- ─── Profiles (extends auth.users) ─────────────────────────────────────────

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null,
  phone text,
  role text not null check (role in ('guest', 'merchant', 'admin')) default 'guest',
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Users can read own profile"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id);

-- ─── Businesses (properties) ─────────────────────────────────────────────────

create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles (id),
  name text not null,
  description text,
  category text not null check (category in ('stay', 'dine')),
  subcity text not null,
  lat double precision,
  lng double precision,
  thumbnail_url text,
  images text[] default '{}',
  rating numeric(3, 2),
  price_from numeric(12, 2),
  cancellation_policy text not null default 'flexible'
    check (cancellation_policy in ('flexible', 'moderate', 'non_refundable')),
  is_approved boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.businesses enable row level security;

create policy "Anyone can view approved businesses"
  on public.businesses for select
  using (is_approved = true);

create policy "Owners can view own businesses"
  on public.businesses for select
  using (auth.uid() = owner_id);

-- ─── Rooms ───────────────────────────────────────────────────────────────────

create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  zone_id text not null,
  name text not null,
  capacity integer not null default 1,
  price numeric(12, 2) not null,
  amenities text[] default '{}',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_rooms_business on public.rooms (business_id);

alter table public.rooms enable row level security;

create policy "Anyone can view rooms of approved businesses"
  on public.rooms for select
  using (
    exists (
      select 1 from public.businesses b
      where b.id = rooms.business_id and b.is_approved = true
    )
  );

-- ─── Floor plans ─────────────────────────────────────────────────────────────

create table if not exists public.floor_plans (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null default 'Main Floor',
  svg_content text not null,
  created_at timestamptz not null default now()
);

alter table public.floor_plans enable row level security;

create policy "Anyone can view floor plans of approved businesses"
  on public.floor_plans for select
  using (
    exists (
      select 1 from public.businesses b
      where b.id = floor_plans.business_id and b.is_approved = true
    )
  );

-- ─── Reservation locks ───────────────────────────────────────────────────────

create table if not exists public.reservation_locks (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  room_id uuid not null references public.rooms (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  check_in timestamptz not null,
  check_out timestamptz not null,
  guests integer not null default 1,
  expires_at timestamptz not null,
  status text not null default 'active'
    check (status in ('active', 'expired', 'used', 'released')),
  created_at timestamptz not null default now()
);

create index if not exists idx_locks_room_dates
  on public.reservation_locks (room_id, check_in, check_out);

create index if not exists idx_locks_active_expires
  on public.reservation_locks (status, expires_at)
  where status = 'active';

alter table public.reservation_locks enable row level security;

create policy "Users can view own locks"
  on public.reservation_locks for select
  using (auth.uid() = user_id);

-- ─── Payments ────────────────────────────────────────────────────────────────

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  lock_id uuid not null references public.reservation_locks (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  payment_method text not null
    check (payment_method in ('telebirr', 'mpesa', 'ethiopay', 'card')),
  amount numeric(12, 2) not null,
  currency text not null default 'ETB',
  status text not null default 'pending'
    check (status in ('pending', 'completed', 'failed')),
  mode text not null default 'mock' check (mode in ('mock', 'live')),
  external_ref text,
  created_at timestamptz not null default now()
);

alter table public.payments enable row level security;

create policy "Users can view own payments"
  on public.payments for select
  using (auth.uid() = user_id);

-- ─── Bookings ────────────────────────────────────────────────────────────────

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  room_id uuid not null references public.rooms (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  payment_id uuid references public.payments (id),
  check_in timestamptz not null,
  check_out timestamptz not null,
  guests integer not null default 1,
  status text not null default 'confirmed'
    check (status in ('confirmed', 'cancelled')),
  created_at timestamptz not null default now()
);

create index if not exists idx_bookings_room_dates
  on public.bookings (room_id, check_in, check_out);

alter table public.bookings enable row level security;

create policy "Users can view own bookings"
  on public.bookings for select
  using (auth.uid() = user_id);

-- ─── Merchant verification ───────────────────────────────────────────────────

create table if not exists public.merchant_verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  documents jsonb not null default '[]',
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.merchant_verifications enable row level security;

-- ─── Realtime ────────────────────────────────────────────────────────────────

alter publication supabase_realtime add table public.reservation_locks;
alter publication supabase_realtime add table public.bookings;

-- ─── Seed demo property (optional — run after first admin exists) ─────────────
-- See supabase/seed.sql
