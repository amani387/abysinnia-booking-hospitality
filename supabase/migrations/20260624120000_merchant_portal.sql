-- Merchant portal: application metadata + property submission workflow

alter table public.merchant_verifications
  add column if not exists application jsonb not null default '{}';

create unique index if not exists idx_merchant_verifications_user
  on public.merchant_verifications (user_id);

alter table public.businesses
  add column if not exists submitted_for_review boolean not null default false;

alter table public.businesses
  add column if not exists specific_area text;

-- Merchants may manage their own businesses (API uses service role; policies for future direct client access)
create policy "Owners can insert own businesses"
  on public.businesses for insert
  with check (auth.uid() = owner_id);

create policy "Owners can update own businesses"
  on public.businesses for update
  using (auth.uid() = owner_id);

create policy "Owners can view own rooms"
  on public.rooms for select
  using (
    exists (
      select 1 from public.businesses b
      where b.id = rooms.business_id and b.owner_id = auth.uid()
    )
  );

create policy "Owners can manage own rooms"
  on public.rooms for all
  using (
    exists (
      select 1 from public.businesses b
      where b.id = rooms.business_id and b.owner_id = auth.uid()
    )
  );

create policy "Owners can manage own floor plans"
  on public.floor_plans for all
  using (
    exists (
      select 1 from public.businesses b
      where b.id = floor_plans.business_id and b.owner_id = auth.uid()
    )
  );

create policy "Merchants can view own verification"
  on public.merchant_verifications for select
  using (auth.uid() = user_id);

create policy "Merchants can insert own verification"
  on public.merchant_verifications for insert
  with check (auth.uid() = user_id);

-- Realtime floor-map updates (anon clients need read access for postgres_changes)
create policy "Anyone can view active reservation locks"
  on public.reservation_locks for select
  using (true);

create policy "Anyone can view confirmed bookings"
  on public.bookings for select
  using (status = 'confirmed');
