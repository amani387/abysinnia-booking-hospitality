# Specification Files

Machine-readable contracts and behavioral specs for the Ethiopia Booking Platform.

## Contents

| Path | Purpose |
|------|---------|
| `openapi/api.yaml` | REST API contract (OpenAPI 3.1) — **source of truth** |
| `asyncapi/floorplan.yaml` | Realtime event contract (Supabase Realtime) |
| `features/*.feature` | Gherkin scenarios for core business flows |

## Spec-Driven Workflow

1. **Change the spec first** — edit `openapi/api.yaml` before touching API or web code.
2. **Validate** — `npm run spec:validate`
3. **Generate types** — `npm run spec:generate` → `packages/api-types/src/generated.ts`
4. **Implement** — Express handlers in `apps/api` must match the spec.
5. **Test** — execute `.feature` files manually or via Cucumber (future CI step).

## Rules

- Never add a public endpoint without updating `api.yaml` first.
- Payment gateways are placeholder (`mode: mock`) until real integration.
- Realtime events follow `asyncapi/floorplan.yaml`; clients subscribe via Supabase Realtime.
