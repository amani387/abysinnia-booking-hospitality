-- Security hardening (gap analysis, Dec 2026)
--
-- 1. Privilege escalation: browsers hold a Supabase access token and the public anon key, so every RLS
--    policy is reachable directly through PostgREST. "Users can update own profile" let anyone set
--    role = 'admin'; owner policies let a merchant set is_approved = true on their own listing or insert
--    an 'approved' verification. All writes go through the API (service role), so these are dropped.
-- 2. Data exposure: bookings and reservation locks were readable by anyone (guest ids, payment ids,
--    dates). The floor only needs "something changed on this property", which now comes from a small
--    floor_activity table that holds no personal data.
-- 3. Double booking: two confirmations for overlapping dates on one room are rejected by the database,
--    and one payment can confirm at most one booking.

-- ─── 1. Client-side writes ───────────────────────────────────────────────────
drop policy if exists "Users can update own profile" on public.profiles;
drop policy if exists "Owners can insert own businesses" on public.businesses;
drop policy if exists "Owners can update own businesses" on public.businesses;
drop policy if exists "Owners can manage own rooms" on public.rooms;
drop policy if exists "Owners can manage own floor plans" on public.floor_plans;
drop policy if exists "Merchants can insert own verification" on public.merchant_verifications;

-- ─── 2. Public reads of bookings and locks ───────────────────────────────────
drop policy if exists "Anyone can view active reservation locks" on public.reservation_locks;
drop policy if exists "Anyone can view confirmed bookings" on public.bookings;

create table if not exists public.floor_activity (
  business_id uuid not null references public.businesses (id) on delete cascade,
  room_id uuid not null references public.rooms (id) on delete cascade,
  changed_at timestamptz not null default now(),
  primary key (business_id, room_id)
);

alter table public.floor_activity enable row level security;

drop policy if exists "Anyone can watch floor activity" on public.floor_activity;
create policy "Anyone can watch floor activity"
  on public.floor_activity for select
  using (true);

create or replace function public.touch_floor_activity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.floor_activity (business_id, room_id, changed_at)
  values (new.business_id, new.room_id, now())
  on conflict (business_id, room_id) do update set changed_at = excluded.changed_at;
  return new;
end;
$$;

drop trigger if exists bookings_touch_floor on public.bookings;
create trigger bookings_touch_floor
  after insert or update on public.bookings
  for each row execute function public.touch_floor_activity();

drop trigger if exists locks_touch_floor on public.reservation_locks;
create trigger locks_touch_floor
  after insert or update on public.reservation_locks
  for each row execute function public.touch_floor_activity();

do $$
begin
  alter publication supabase_realtime add table public.floor_activity;
exception when duplicate_object then null;
end $$;

-- ─── 3. Double booking and payment replay ────────────────────────────────────
create extension if not exists btree_gist;

do $$
begin
  alter table public.bookings
    add constraint bookings_no_overlap
    exclude using gist (room_id with =, tstzrange(check_in, check_out, '[)') with &&)
    where (status = 'confirmed');
exception
  when duplicate_object then null;
  when exclusion_violation then
    raise warning 'bookings_no_overlap not added: existing confirmed bookings overlap. Resolve them and re-run.';
end $$;

create unique index if not exists bookings_payment_once
  on public.bookings (payment_id)
  where payment_id is not null;

alter table public.bookings
  drop constraint if exists bookings_dates_order;
alter table public.bookings
  add constraint bookings_dates_order check (check_out > check_in);
