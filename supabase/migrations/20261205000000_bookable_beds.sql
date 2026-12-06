-- Beds become bookable spots on isometric floors, next to dine tables.
-- Apply after 20261023000000_dine_floor_layout.sql.
--
-- A layout is now { kind?, area?, x, z, rotation?, shape, seats }.
--   kind 'table' (or omitted, for layouts saved before this migration): shape square | rect | round, seats 1..12
--   kind 'bed': shape single | double, seats 1..2 (guests it sleeps)

alter table public.rooms drop constraint if exists rooms_layout_shape_check;

alter table public.rooms
  add constraint rooms_layout_shape_check check (
    layout is null
    or (
      layout ? 'x'
      and layout ? 'z'
      and layout ? 'shape'
      and layout ? 'seats'
      and (
        (
          coalesce(layout->>'kind', 'table') = 'table'
          and layout->>'shape' in ('square', 'rect', 'round')
          and (layout->>'seats')::numeric between 1 and 12
        )
        or (
          layout->>'kind' = 'bed'
          and layout->>'shape' in ('single', 'double')
          and (layout->>'seats')::numeric between 1 and 2
        )
      )
    )
  );

-- The floor editor saves rooms by zone_id, so one property must not hold two rooms with the same zone.
create unique index if not exists rooms_business_zone_unique
  on public.rooms (business_id, zone_id);
