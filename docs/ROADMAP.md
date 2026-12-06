# Roadmap

Two horizons: shipping the Mexico validation beta **now**, and technical work **later**.

The authoritative bug list is [`BUGS.md`](../BUGS.md); the open `CR-*` items are the security review at the bottom of that file.

---

# Part 1 — Now: Validation Beta (Mexico)

We're a small team. Goal: put Nenichat in the hands of a few friends/customers in Mexico, free, and learn whether the WhatsApp → order loop is actually useful. We onboard testers by hand; signup is not closed yet (bug 33).

**The loop that matters:**
invite → login → connect WhatsApp → chat → add product → make order → find it later.

If it's not on that loop, it waits.

_Last verified against the repo: 2026-12-06._

## Before the first tester

- [x] Production build passes
- [x] `pnpm run lint` exits 0 — 0 errors, 63 warnings (last run 2026-12-06)
- [x] Jest suite runs (`pnpm test`, 27 files) and Playwright specs exist (8) — see [`testing.md`](./testing.md)
- [x] `/api/profile` reads/creates the real profile row instead of returning the fake "Daniel" object (the separate `/profile` page does not exist yet)
- [ ] WhatsApp connect works on prod: create → scan QR → connected → send a message
- [ ] Order flow works end to end: create, see it later, `payment_status` doesn't flip on save (bug 5)
- [ ] Contact names show correctly in chats and orders (bugs 3, 4)
- [ ] Container/WhatsApp routes take `business_id` from the session, not the client (CR-1)
- [ ] `/api/messages` requires auth and only returns your business's messages (CR-3)
- [ ] Spanish (MX) copy, MXN amounts, Mexico timezone (bug 34)
- [ ] Simple privacy note + consent checkbox at signup
- [ ] Basic error logging (Sentry free tier or plain logs — enough to debug; bug 28)
- [ ] Deploy works from a clean checkout

## Later (not now)

Billing, dashboards/charts, BI, campaigns, audiences, templates, expenses, profitability, product images, delivery, shipments, public signup, teams, scaling, **invite allowlist (bug 33)** — `/signup` stays open for now; testers are onboarded by us directly.

These screens are still reachable today — `/expenses`, `/profitability`, `/templates`, `/campaigns`, `/audiences`, `/bi`, `/delivery`, `/shipments`, and `/checkout` all have pages and sidebar links, the `/plans` directory is empty but linked (bug 29), and `/api/suggestions/*` is still enabled. Cut hygiene is not done: hide the deferred sidebar items and disable `/api/suggestions/*` before testers land on half-built screens.

## How we'll learn

- Onboard each tester ourselves: one call to connect WhatsApp, add 2–3 products, make one order.
- Put them in a WhatsApp group for feedback.
- Track by hand: who connected, who made an order, who came back, what they got stuck on.
- After the first order, ask one question: *"¿Qué fue lo más difícil?"*

No dashboards, event pipelines, or formal runbooks needed at this size.

## Rules of thumb

- If it's not on the loop, defer it.
- Friends aren't a security boundary — one business must never see another's data.
- Ship small; fix what actually blocks a tester.

## Deploy

```bash
rm -rf node_modules && pnpm install --frozen-lockfile
pnpm run build
pnpm run deploy
```

## Verify before each tester wave

```bash
pnpm run lint          # exits 0 — 0 errors, 63 warnings (2026-12-06)
npx tsc --noEmit       # ESLint can pass while types fail
npx next build --webpack
pnpm test              # Jest — see docs/testing.md
pnpm run test:e2e      # Playwright — needs .env.test with E2E_EMAIL/E2E_PASSWORD
```

---

# Part 2 — Later: Technical Roadmap

## Request-Scoped Caching for Auth and Business Lookups

**Status:** Not started
**Priority:** P3 (performance, no user-visible bug yet)
**Files:** `lib/auth.ts`, `lib/user-auth.ts`, `lib/supabase/server.ts`, `app/(app)/layout.tsx`, `app/(app)/home/page.tsx`

### Problem

A single `/home` request resolves the session and the tenant more than once:

- `middleware.ts` calls `supabase.auth.getUser()` to gate the route.
- `app/(app)/layout.tsx:18` calls `requireAuth()` → another `getUser()`.
- `app/(app)/layout.tsx:24` calls `getBusinessFromUser(supabase)` → a third
  `getUser()` plus a `business` query.
- `app/(app)/home/page.tsx` calls `requireAuth()` and `getBusinessFromUser()`
  again → two more `getUser()` calls and a second `business` query.

So the layout and the page independently fetch the same tenant, and every
consumer of `requireAuth()` pays for its own auth round-trip.

### Goal

One `auth.getUser()` and one `business` query per request, shared by every
server component and helper in that render pass.

### Approach

Wrap the three functions in React's `cache()`:

```ts
// lib/auth.ts
export const getUser = cache(async () => { /* ... */ });
```

```ts
// lib/supabase/server.ts
export const createServerSupabaseClient = cache(async () => { /* ... */ });
```

```ts
// lib/user-auth.ts
export const getBusinessFromUser = cache(async (supabase: SupabaseClient) => { /* ... */ });
```

Caching the **client** matters: `cache()` keys on argument identity, so
`getBusinessFromUser` only dedupes if every caller receives the same
`SupabaseClient` instance. Caching the factory is what makes that true.

### Things to verify before shipping

- `cache()` is per-request in React Server Components, not global — confirm the
  behaviour matches expectations for the Next 16 / React 19 versions in use.
- `cache()` only works in a React render pass. `middleware.ts` runs outside it
  (and on the edge runtime), so the middleware's `getUser()` stays uncached
  unless the middleware itself is restructured. Do not expect the middleware
  round-trip to disappear from this change alone.
- Any helper called from a route handler still gets its own cache scope per
  request, which is correct — but confirm no code relies on a *fresh* client
  per call (e.g. cookie mutation after `setAll`).
- Add a test asserting `getBusinessFromUser` is invoked from both layout and
  page while the underlying Supabase `from('business')` builder runs once. A
  spy on the client is enough; no network.

### Out of Scope

- Removing the middleware auth call (separate restructure; the redirect logic
  needs the user before the render pass).
- A cross-request cache layer (Redis/`unstable_cache`). This is strictly
  intra-request deduplication, which cannot serve stale data.

---

## WhatsApp Container Image Updates

**Status:** Partially complete (version bumped to v9.8.0, batch update system still planned)
**Priority:** P2 (post-launch)

### Problem

The `go-whatsapp-web-multidevice` image tag is hardcoded in
`Nenichat/Containers/Infrastructure/Dokploy/templates.ts`. When a new version
ships, there is no way to update containers without manually editing code and
recreating each one.

Volumes are also commented out — no container has persistent storage, so any
update destroys the WhatsApp session.

### Completed

- **2026-08-31:** Bumped image from `v9.0.1` → `v9.2.1` in both templates.
  Added `--ui-enabled=false` and `--mcp-enabled=false` flags.
  See [v9.2.1 migration notes](#version-bump-v901--v921) below.

### Goal

Admin-triggered batch update that:
1. Updates all active containers to a target image version
2. Enables persistent volumes so future updates preserve sessions
3. Auto-regenerates QR codes for sessions that break on the first update

### Architecture

```
Admin UI  →  POST /api/infra/containers/update  →  update-all-containers use case
                                                      ↓
                                              For each active container:
                                                1. compose.update (new image + volumes)
                                                2. compose.deploy
                                                3. fetchAndStoreQrCode()
                                                4. update image_version in DB
```

### Implementation Steps

#### 1. Version Configuration

- Add `WAPP_IMAGE_VERSION=v9.8.0` to `.env.example`
- Read it in `DokployContainerService` constructor
- Default fallback to `v9.8.0` if not set

#### 2. Template Updates — Volumes + Version Placeholder

**File:** `Nenichat/Containers/Infrastructure/Dokploy/templates.ts`

- Replace hardcoded image with `{image_version}` placeholder
- Uncomment volumes section
- Add top-level `volumes:` declaration

```yaml
services:
  whatsapp:
    image: aldinokemal2104/go-whatsapp-web-multidevice:{image_version}
    volumes:
      - whatsapp_data:/app
    # ... rest unchanged

volumes:
  whatsapp_data:
```

Both `INITIAL_COMPOSE_FILE` and `COMPOSE_FILE_WITH_PHONE` get the same treatment.

#### 3. DokployService — Version-Aware Configuration

**File:** `Nenichat/Containers/Infrastructure/Dokploy/DokployContainerService.ts`

- Modify `renderComposeFile()` to also substitute `{image_version}`
- Add optional `version` param to `updateContainerConfiguration()`
- Uses configured env var version when param is omitted

#### 4. SupabaseContainerRepository — Version Tracking

**File:** `Nenichat/Containers/Infrastructure/Supabase/SupabaseContainerRepository.ts`

**Supabase migration:** Add `image_version` (text, nullable) column to
`whatsapp-containers`.

New methods:
- `updateImageVersion(businessId, version)` — sets the column
- `getActiveContainers()` — returns containers with status IN (`deployed`, `connected`)
- `getContainersWithVersion()` — returns all containers with version for admin UI

#### 5. Update Use Case

**New file:** `Nenichat/Containers/app/update-all-containers.ts`

```
updateAllContainers(targetVersion, supabase):
  1. Get all active containers from Supabase
  2. Filter out containers already on targetVersion
  3. For each container (sequential):
     a. containerService.updateContainerConfiguration(composeId, businessId, targetVersion)
     b. containerService.deployContainer(composeId)
     c. Update state → 'deployed'
     d. Wait 6s (container startup)
     e. fire-and-forget: fetchAndStoreQrCode()
     f. containerRepo.updateImageVersion(businessId, targetVersion)
  4. Return results: { businessId, success, error? }
```

Sequential to avoid Docker/Traefik overload. ~10-15s per container.

#### 6. API Route

**New file:** `app/(app)/api/infra/containers/update/route.ts`

```
POST /api/infra/containers/update
Body: { target_version?: string }   // optional, defaults to env var

1. Authenticate
2. Resolve target version (body || env WAPP_IMAGE_VERSION)
3. Call updateAllContainers(targetVersion, supabase)
4. Return { success, updated, results }
```

#### 7. Admin UI

**New file:** `components/admin/container-update.tsx`

- Target version input
- Table: business_id, current version, status, last updated
- "Update All" button → calls POST `/api/infra/containers/update`
- Progress/results display

### Files Summary

| File | Action | Purpose |
|------|--------|---------|
| `.env.example` | Edit | Add `WAPP_IMAGE_VERSION` |
| `Nenichat/Containers/Infrastructure/Dokploy/templates.ts` | Edit | Volumes + version placeholder |
| `Nenichat/Containers/Infrastructure/Dokploy/DokployContainerService.ts` | Edit | Version-aware rendering |
| `Nenichat/Containers/Infrastructure/Supabase/SupabaseContainerRepository.ts` | Edit | Version tracking + queries |
| `Nenichat/Containers/app/update-all-containers.ts` | **Create** | Batch update use case |
| `app/(app)/api/infra/containers/update/route.ts` | **Create** | API endpoint |
| `components/admin/container-update.tsx` | **Create** | Admin UI |
| Supabase migration | **Create** | Add `image_version` column |

### Session Behavior

- **First update:** Session breaks for all (no volumes yet), QR auto-regenerated,
  users re-scan once
- **Future updates:** Volumes preserve sessions, no re-scan needed

### Risks

| Risk | Mitigation |
|------|------------|
| Session loss on first update | Auto QR regeneration + messaging |
| Dokploy API rate limiting | Sequential updates with delays |
| Partial failure | Per-container error handling + report |
| GoWapp version incompatibility | Test one container before batch |
| Container stuck after update | Existing `RecreateButton` as fallback |

### Out of Scope

- Automatic updates on new release (manual trigger only)
- Per-business user-initiated updates (admin only)
- Rollback mechanism
- Post-update health polling (existing mechanisms handle this)

---

## Version Bump: v9.0.1 → v9.2.1

**Date:** 2026-08-31
**File:** `Nenichat/Containers/Infrastructure/Dokploy/templates.ts`

### Changes Made

- Image tag: `v9.0.1` → `v9.2.1` (both `INITIAL_COMPOSE_FILE` and `COMPOSE_FILE_WITH_PHONE`)
- Added `--ui-enabled=false` — disables built-in gowa-ui dashboard (Nenichat has its own UI)
- Added `--mcp-enabled=false` — disables MCP endpoint (Nenichat doesn't use it)

### What Changed in v9.0.1 → v9.2.1

| Version | Changes | Impact |
|---------|---------|--------|
| v9.1.0 | MCP unified into `rest` command | None — Nenichat already uses `rest` |
| v9.2.0 | OAuth 2.1 for MCP (opt-in), HD media, Chatwoot webhook fix | None — features not used |
| v9.2.1 | Revoked messages cleaned up, pagination scoped per device, display names from contacts | Positive — better data accuracy |

### API Compatibility

All endpoints Nenichat uses are unchanged:
- `POST /devices`, `GET /devices`, `GET /devices/{id}/login`
- `GET /app/info`, `GET /app/devices`, `GET /app/reconnect`
- `GET /chats`, `GET /chat/{jid}/messages`, `POST /send/message`
- `GET /user/check`

### Post-Upgrade Benefits

1. Chat names resolved from synced contacts (not raw phone numbers)
2. Message pagination counts scoped per device
3. Revoked/deleted messages removed from local storage
4. ~50MB less memory (UI dashboard disabled)
5. Latest whatsmeow protocol support

### Migration

Existing containers must be **recreated** (DELETE + POST) to pick up the new
image. This destroys WhatsApp sessions — users must re-scan QR codes. The
batch update system (described above) will automate this in the future.
