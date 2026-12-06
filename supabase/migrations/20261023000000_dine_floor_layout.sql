-- Isometric dine floors. Stay floors stay scene = 'svg' and layout is null.
-- Apply after 20260624000000_initial_schema.sql.

alter table public.floor_plans
  add column if not exists scene text not null default 'svg',
  add column if not exists width_m numeric(6, 2),
  add column if not exists depth_m numeric(6, 2);

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'floor_plans_scene_check'
  ) then
    alter table public.floor_plans
      add constraint floor_plans_scene_check check (scene in ('svg', 'isometric'));
  end if;
end $$;

alter table public.rooms
  add column if not exists layout jsonb;

alter table public.rooms drop constraint if exists rooms_layout_shape_check;

alter table public.rooms
  add constraint rooms_layout_shape_check check (
    layout is null
    or (
      layout ? 'x'
      and layout ? 'z'
      and layout ? 'shape'
      and layout ? 'seats'
      and layout->>'shape' in ('square', 'rect', 'round')
      and (layout->>'seats')::numeric between 1 and 12
    )
  );

-- Demo restaurant. Idempotent so re-applying the migration is safe.
insert into public.businesses (
  id, name, description, category, subcity, rating, price_from, cancellation_policy, is_approved
) values (
  '44444444-4444-4444-4444-444444444444',
  'Bole Kitchen',
  'Reserve a table on the floor. Blue tables are free.',
  'dine',
  'Bole',
  4.7,
  900,
  'flexible',
  true
) on conflict (id) do nothing;

insert into public.floor_plans (id, business_id, name, svg_content, scene, width_m, depth_m) values (
  '55555555-5555-5555-5555-555555555555',
  '44444444-4444-4444-4444-444444444444',
  'Dining Room',
  '<svg xmlns="http://www.w3.org/2000/svg"/>',
  'isometric',
  11,
  8
) on conflict (id) do nothing;

insert into public.rooms (id, business_id, zone_id, name, capacity, price, amenities, layout) values
  ('66666666-6666-6666-6666-666666666661', '44444444-4444-4444-4444-444444444444', 'table-t1', 'T1', 8, 2500, array['Window'], '{"x":-0.4,"z":0.5,"rotation":12,"shape":"rect","seats":8}'::jsonb),
  ('66666666-6666-6666-6666-666666666662', '44444444-4444-4444-4444-444444444444', 'table-t2', 'T2', 4, 1800, array[]::text[], '{"x":2.7,"z":-1.7,"rotation":0,"shape":"square","seats":4}'::jsonb),
  ('66666666-6666-6666-6666-666666666663', '44444444-4444-4444-4444-444444444444', 'table-t3', 'T3', 4, 1800, array[]::text[], '{"x":2.8,"z":1.7,"rotation":0,"shape":"square","seats":4}'::jsonb),
  ('66666666-6666-6666-6666-666666666664', '44444444-4444-4444-4444-444444444444', 'table-t4', 'T4', 2, 900, array[]::text[], '{"x":-3.5,"z":2.1,"rotation":0,"shape":"round","seats":2}'::jsonb),
  ('66666666-6666-6666-6666-666666666665', '44444444-4444-4444-4444-444444444444', 'table-t5', 'T5', 2, 900, array[]::text[], '{"x":-3.6,"z":-2.0,"rotation":0,"shape":"round","seats":2}'::jsonb),
  ('66666666-6666-6666-6666-666666666666', '44444444-4444-4444-4444-444444444444', 'table-t6', 'T6', 4, 1600, array[]::text[], '{"x":0.3,"z":-2.3,"rotation":0,"shape":"square","seats":4}'::jsonb),
  ('66666666-6666-6666-6666-666666666667', '44444444-4444-4444-4444-444444444444', 'table-t7', 'T7', 4, 1800, array[]::text[], '{"x":-1.8,"z":-0.6,"rotation":-8,"shape":"square","seats":4}'::jsonb)
on conflict (id) do nothing;
