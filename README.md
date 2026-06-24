# Ethiopia Booking Platform

Interactive floor-map booking for hotels, guest houses, and restaurants in Ethiopia.

**Stack:** Express API (VPS) · Supabase Cloud (Postgres + Auth + Realtime) · Next.js (frontend)

## Architecture

```
apps/web (Next.js)  ──REST /v1──►  apps/api (Express on VPS)
       │                                    │
       └── Supabase Auth + Realtime ◄──────┘
                    │
              Supabase Cloud Postgres
```

- **Spec-first:** all API changes start in `specs/openapi/api.yaml`
- **Payments:** UI + mock flow only until real gateway onboarding
- **Mobile:** will consume the same Express `/v1` API later

## Project structure

```
├── apps/
│   ├── api/          Express REST API
│   └── web/          Next.js frontend
├── packages/
│   └── api-types/    Generated TypeScript types from OpenAPI
├── specs/
│   ├── openapi/      REST contract (source of truth)
│   ├── asyncapi/     Realtime event contract
│   └── features/     Gherkin business scenarios
└── supabase/
    ├── migrations/   Database schema + RLS
    └── seed.sql      Demo property (Bole Hotel)
```

## Prerequisites

- Node.js 20+
- Supabase Cloud project ([supabase.com](https://supabase.com))
- (Optional) Supabase CLI for local migrations

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Configure Supabase

1. Create a project on Supabase Cloud
2. Run `supabase/migrations/20260624000000_initial_schema.sql` in **SQL Editor**
3. Run `supabase/seed.sql` for demo data
4. Copy keys from **Project Settings → API**

### 3. Configure API

```bash
cp apps/api/.env.example apps/api/.env
# Fill in SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, DATABASE_URL
```

### 4. Configure Web

```bash
cp apps/web/.env.example apps/web/.env.local
# Fill in NEXT_PUBLIC_API_URL, NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY
```

### 5. Run locally

```bash
# Terminal 1 — API
npm run dev:api

# Terminal 2 — Web
npm run dev:web

# Or both
npm run dev
```

- API: http://localhost:4000
- Web: http://localhost:3000
- Health: http://localhost:4000/health

## Spec-driven workflow

```bash
# 1. Edit specs/openapi/api.yaml first
# 2. Validate
npm run spec:validate

# 3. Regenerate shared types
npm run spec:generate

# 4. Implement handlers in apps/api
# 5. Use types in apps/web via @ethiopia-booking/api-types
```

## Deployment

| Service | Target |
|---------|--------|
| **Express API** | Your VPS (Node 20, PM2/Docker, Nginx + HTTPS) |
| **Next.js** | Vercel / Netlify / VPS |
| **Database** | Supabase Cloud (migrate to self-hosted Supabase on VPS later) |

### VPS API checklist

- Set `NODE_ENV=production`, `PAYMENT_MOCK_ENABLED=false` when going live
- Configure `CORS_ORIGIN` to your frontend domain
- Use Supabase **transaction pooler** connection string
- Reverse proxy with HTTPS (Let's Encrypt)

## Demo flow

1. Open http://localhost:3000/en
2. Search subcity **Bole** → click **Bole Hotel**
3. Click green room **101** on the floor map
4. Log in, book room → payment placeholder UI
5. Mock payment confirms booking end-to-end

## License

Private — not for public distribution.
