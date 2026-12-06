-- Demo data for local development and UI testing
-- Run manually after migrations: psql or Supabase SQL Editor
-- Bole Kitchen, the isometric dine floor, is inserted by
-- supabase/migrations/20261023000000_dine_floor_layout.sql

insert into public.businesses (
  id, name, description, category, subcity, thumbnail_url, rating, price_from,
  cancellation_policy, is_approved
) values (
  '11111111-1111-1111-1111-111111111111',
  'Bole Hotel',
  'Boutique hotel near Bole International Airport with interactive floor map booking.',
  'stay',
  'Bole',
  null,
  4.5,
  1200,
  'flexible',
  true
) on conflict (id) do nothing;

insert into public.floor_plans (id, business_id, name, svg_content) values (
  '22222222-2222-2222-2222-222222222222',
  '11111111-1111-1111-1111-111111111111',
  'Ground Floor',
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200"><rect id="room-101" x="20" y="20" width="160" height="160" fill="#22c55e" rx="8"/><text x="100" y="105" text-anchor="middle" fill="white" font-size="14">101 Deluxe</text><rect id="room-102" x="220" y="20" width="160" height="160" fill="#ef4444" rx="8"/><text x="300" y="105" text-anchor="middle" fill="white" font-size="14">102 Standard</text></svg>'
) on conflict (id) do nothing;

insert into public.rooms (id, business_id, zone_id, name, capacity, price, amenities) values
  ('33333333-3333-3333-3333-333333333331', '11111111-1111-1111-1111-111111111111', 'room-101', 'Deluxe', 2, 1500, array['WiFi', 'AC', 'Breakfast']),
  ('33333333-3333-3333-3333-333333333332', '11111111-1111-1111-1111-111111111111', 'room-102', 'Standard', 2, 1200, array['WiFi', 'AC'])
on conflict (id) do nothing;

-- Promote a user to admin (run after they register):
-- update public.profiles set role = 'admin' where email = 'you@example.com';
