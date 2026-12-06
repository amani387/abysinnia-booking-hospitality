-- Merchant onboarding review flow
--   * an application keeps its review decision, the reason for a rejection, and an audit trail
--   * a listing review can be sent back with a reason instead of only approved
--   * verification documents live in a private storage bucket (read through signed URLs)

alter table public.merchant_verifications
  add column if not exists submitted_at timestamptz,
  add column if not exists review_note text,
  add column if not exists history jsonb not null default '[]';

update public.merchant_verifications set submitted_at = created_at where submitted_at is null;
alter table public.merchant_verifications alter column submitted_at set default now();
alter table public.merchant_verifications alter column submitted_at set not null;

create index if not exists idx_merchant_verifications_status
  on public.merchant_verifications (status, submitted_at desc);

alter table public.businesses
  add column if not exists submitted_at timestamptz,
  add column if not exists review_note text,
  add column if not exists reviewed_at timestamptz,
  -- No foreign key on purpose: a second businesses→profiles link would make PostgREST embeds of profiles ambiguous.
  add column if not exists reviewed_by uuid;

-- Private bucket: only the API (service role) reads and writes; admins get short-lived signed URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'merchant-documents',
  'merchant-documents',
  false,
  5242880,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;
