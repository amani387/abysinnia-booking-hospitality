-- Floor-map builder
--   * a floor map keeps its walled areas, fixed features (doors, stairs, reception…) and floor names
--   * a live listing is edited through a draft version; the live map keeps serving guests until an
--     administrator approves the draft, which then replaces it and bumps the version
--   * spots can be closed for maintenance on a date range (stored on the spot's layout)

alter table public.floor_plans
  add column if not exists extras jsonb not null default '{}',
  add column if not exists draft jsonb,
  add column if not exists version integer not null default 1;

comment on column public.floor_plans.extras is 'Builder data: { floors: string[], areas: FloorArea[], features: FloorFeature[] }';
comment on column public.floor_plans.draft is 'Pending FloorPlanUpsertRequest for a live listing (null when there is none)';

-- Listing review trail shown to administrators (submitted / approved / rejected events with the
-- floor-map version they refer to), oldest first.
alter table public.businesses
  add column if not exists review_history jsonb not null default '[]';
