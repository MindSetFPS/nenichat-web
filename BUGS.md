# Bug Tracker

> **Validation beta status (2026-11-19):** Invite-only beta for selected friends/customers in Mexico, Spanish (MX). Production build is green; lint/tests and shipped-surface items remain open. Billing, public signup, campaigns, audiences, templates, expenses, profitability, BI, delivery, shipments and backoffice are **out of scope**. See [docs/RELEASE.md](./docs/RELEASE.md) for the plan.

## Open Bugs

| ID | Priority | Status | Description | Steps to Reproduce | Expected | Actual | File(s) |
|----|----------|--------|-------------|---------------------|----------|--------|---------|
| 3 | P1 | Open | Recent chats show empty contact names on prod build | **Deterministic (proved in `components/chat/recent-chats.test.tsx`):** 1. Load `/chats` with an empty contact store (cold load / cleared localStorage) 2. Inspect the row `RecentChats` passes to `ChatItem` — it has only `chat`, `chat_jid`, `last_message_time` 3. `getContactName(row, row.chat)` returns `""` and the row renders blank with the `"C"` avatar fallback. Also reproducible by failing `/api/contacts/batch` (including when `business?.id` is undefined and is sent as `business_id: undefined`) | Every chat row shows a name once contacts are available | Confirmed root cause: `chatsToFetch.map(...).filter(({contact}) => !contact?.is_hidden)` keeps rows whose contact is `undefined` because `!undefined?.is_hidden === true`; the next stage then does `{...contact!}`, and spreading `undefined` contributes no fields. The row is still annotated `IContact & {...}`, so the compiler cannot object. `IChat.name` is `""` for 1:1 chats, so `getContactName` falls through to `""`. `ContactInitializer` resolves contacts after first paint, which is why names appear after navigating and returning | `components/chat/recent-chats.tsx:34-52`, `components/chat/chat-item.tsx:17`, `components/contact-initializer.tsx:86-108` |
| 4 | P1 | Open | Orders list shows contact ID instead of name | 1. Production build 2. Load orders list | Contact name displays | Sometimes shows `#123` (contact_id) instead of name | `components/orders/contact-name-cell.tsx` |
| 5 | P1 | Open | Editing an order silently overwrites `payment_status` with `paid` | 1. Open an order whose `amount_paid` equals `total_amount` but is marked `refunded` (or `unpaid`) 2. Open its edit page 3. Save without touching the payment select | Stored payment status is preserved unless the operator changes it | `effectivePaymentStatus` forces `"paid"` when `totalAmount === amountPaid && totalAmount > 0`, so the select shows "Pagado" and the update writes it back | `components/forms/order-form.tsx` |
| 6 | P2 | Open | Paid amount cannot be viewed or edited unless status is "Parcial" | 1. Open an order with `amount_paid > 0` whose status is `unpaid` or `paid` 2. Look for the amount field | Operator can always see and correct the amount paid | "Importe pagado" input only renders when `effectivePaymentStatus === "partial"` | `components/forms/order-form.tsx` |
| 7 | P2 | Open | An order with no items cannot be saved | 1. Open an order with no line items 2. Change status, notes or shipping 3. Try to save | Status/notes/shipping can be saved | Submit is `disabled` when `totalAmount === 0` and no reason is shown | `components/forms/order-form.tsx` |
| 8 | P2 | Open | Contact "Deuda"/"Cobrado" ignore refunds | 1. Refund an order belonging to a contact 2. Open that contact | Debt reflects the refund | `debt = totalPurchased - totalPaid`; `refunded_amount` is never subtracted, while the order page does subtract it | `components/contacts/contact-detail.tsx` |
| 9 | P2 | Open | "Ventas" counts unpaid/cancelled orders and only the last 30 days, but reads as a lifetime total | 1. Open /products 2. Compare the Ventas column against actual paid sales | Column states what it measures | Query filters only `orders.created_at >= now - 1 month`; no `status` or `payment_status` filter, so unpaid, undelivered and cancelled orders all count | `Nenichat/Products/infra/persistance/SupabaseProductRepository.ts` |
| 10 | P2 | Open | Home dashboard displays fabricated trend badges | 1. Open /home 2. Look at the "Ingresos Totales" and "Pedidos Totales" cards | Trend reflects real period-over-period change | `trend="+12.5%"` and `trend="+8.2%"` are hardcoded strings | `components/home/business-summary.tsx` |
| 11 | P2 | Open | Home dashboard issues one contact query per outstanding order | 1. Open /home with many unpaid orders | One batched query | `Promise.all(outstandingOrders.map(...findById))` runs a query per order | `app/(app)/home/page.tsx` |
| 12 | P2 | Open | Product images never render | 1. Have rows in `product_images` for a product 2. Open /products or that product's page | Images display | Every `product_images` join is commented out, so `mapToProduct` always returns `images: []` | `Nenichat/Products/infra/persistance/SupabaseProductRepository.ts` |
| 13 | P2 | Open | "Ir al chat" link is wrong for LID-only contacts | 1. Open a contact that has a `lid` but no `phone_number` 2. Click "Ir al chat" | Opens the correct chat | The phone-or-LID value is passed to `phoneNumberToJid()`, which appends `@s.whatsapp.net` even to a LID (should be `@lid`) | `components/contacts/contact-detail.tsx`, `app/(app)/orders/[orderNumber]/page.tsx` |
| 14 | P3 | Open | Order edit stock validation includes inactive products | 1. Deactivate a product 2. Open an order edit page 3. Select that product | Only active products are selectable, as on create | Create passes active products, edit passes all `products` | `components/forms/order-form.tsx` |
| 15 | P3 | Open | Order edit discards unsaved changes silently | 1. Change fields on the edit page 2. Click Cancelar or navigate away | Warn before discarding | "Cancelar" calls `window.history.back()` with no dirty-state guard | `components/forms/order-form.tsx`, `components/forms/edit-order-form.tsx` |
| 16 | P3 | Open | Home is the only app route without a `layout.tsx` | 1. Compare /home with /products, /orders | Route group provides `Content` via a layout | `app/(app)/home/page.tsx` renders `Content` itself with custom padding and background classes | `app/(app)/home/page.tsx` |
| 17 | P3 | Open | Home "Ventas del día" is fed product aggregates named `ordersToday` | 1. Open /home | Naming matches the data | `getOrdersCountByDate()` returns `{ product_name, count }[]` (products sold), passed down as `ordersToday` | `app/(app)/home/page.tsx`, `components/home/business-summary.tsx`, `components/home/orders-pie-chart.tsx` |
| 18 | P3 | Open | `DailyOrdersChart` mutates a module-level `chartConfig` during render | 1. Render the chart | Config is derived, never mutated | `chartConfig[item.name] = {...}` writes to a module-scope object from inside the component body | `components/home/orders-pie-chart.tsx` |
| 19 | P3 | Open | Contact summary totals (all-time) disagree with its orders table (this month) | 1. Open /contacts/[id] | Tiles and table describe the same period | Tiles sum every order; the table defaults to `selectedDateDefault="this-month"` | `components/contacts/contact-detail.tsx` |
| 20 | P3 | Open | Column visibility dropdown shows raw column ids instead of header labels | 1. Open any table 2. Open the "Columnas" menu | Labels match the table headers | Uses `column.id` ("units sold") rather than the header ("Ventas"), and `replace("_", " ")` only replaces the first underscore | `components/data-table.tsx` |
| 21 | P3 | Open | `middleware` file convention is deprecated | 1. Run `next build` | No deprecation warning | Next 16 warns to rename `middleware.ts` to `proxy.ts` | `middleware.ts` |
| 25 | P1 | Open | Checkout/billing is mock | 1. Open `/checkout` 2. Submit payment | Real provider charge + persisted subscription | Only mutates local `plan-store`; no Stripe/MercadoPago integration anywhere | `app/(app)/checkout/page.tsx`, `components/checkout/payment-form.tsx`, `stores/plan-store.ts` |
| 26 | P1 | Open | `/api/profile` returns hardcoded fake profile | 1. `GET /api/profile` | Authenticated profile data | Returns a fixed "Daniel" object; real logic is commented out | `app/(app)/api/profile/route.ts` |
| 27 | P1 | Open | No ToS/Privacy pages | 1. Browse site | Legal pages exist | No terms/privacy route was found | `app/(marketing)/*` |
| 28 | P1 | Open | No error monitoring | 1. Trigger a runtime error | Error captured with context | No Sentry (or equivalent) integration | repo-wide |
| 29 | P2 | Open | `/plans` route is empty but linked | 1. Open `/checkout` or plans navigation | Plans page renders | `app/(app)/plans/` exists with no `page.tsx` | `app/(app)/plans/`, `app/(app)/checkout/page.tsx` |
| 30 | P2 | Open | Business Intelligence page is hardcoded mock | 1. Open `/bi` 2. Ask a question | Real business data | Hardcoded charts/conversations; submit returns a canned "preview" message | `app/(app)/bi/page.tsx` |
| 31 | P2 | Open | `@nenichat/domain` is unpinned | 1. Fresh clone + install | Reproducible build | Depends on `github:MindSetFPS/nenichat-domain#main`; upstream pushes can break builds | `package.json` |
| 32 | P3 | Partly fixed | `.gitignore` still contains pasted absolute paths; dual lockfiles | 1. Inspect `.gitignore` 2. `git ls-files package-lock.json pnpm-lock.yaml` | Clean ignore list + one lockfile | `.gitignore` still has pasted absolute paths (lines 55-57) and `.codegraph/.gitignore` duplicated 4× (lines 60, 62, 64). **Lockfiles:** `pnpm-lock.yaml` is now tracked (commit `7ff53fd`) and is the maintained one; `package-lock.json` is still tracked and still wins in `Dockerfile:26`, so the Docker image builds with `npm ci` and skips the `pnpm-workspace.yaml` overrides. Remaining work: switch the Dockerfile to pnpm, then drop `package-lock.json` | `.gitignore`, `package-lock.json`, `Dockerfile` |
| 33 | P1 | Open | Signup is open; no invite allowlist | 1. Open `/signup` as an uninvited user | Only selected testers can register | Any visitor can create an account/business; no allowlist check | `app/signup/*`, auth flow |
| 34 | P2 | Open | Es-MX audit needed on tester flows | 1. Walk onboarding, chats, orders, profile | All copy Spanish (MX), MXN, Mexico timezone | English strings remain (e.g., profile "Sign Out"/"Profile Not Found"), and currency/timezone are not verified | `app/(app)/profile/page.tsx`, tester-facing components |
| 35 | P1 | Open | "Editar audiencia" can never save | 1. Open `/audiences/members/[id]` 2. Click "Editar audiencia" 3. Change the name 4. Click "Save changes" | Audience is updated, the dialog closes, and the header shows the new name | The page `PUT`s `/api/audiences/[id]`, but that route exports only `GET` and `DELETE`, so the request returns 405 with an empty body (verified); the page throws and toasts "Failed to update audience." Editing an audience is impossible through the UI | `app/(app)/audiences/members/[id]/page.tsx` (`handleEditAudienceDetails`), `app/(app)/api/audiences/[id]/route.ts`, `domain/src/Audiences/app/update-audience-details-from-api.ts` |
| 36 | P1 | Open | "Guardar cambios" wipes an audience's members | 1. Open `/audiences/members/[id]` for an audience with members 2. Wait for the rows to render 3. Click "Guardar cambios" without touching "Cambiar miembros" | Nothing changes, or the currently selected members are saved | `rowSelection` starts as `{}` and is only filled from `initialMembersIds` when the "Cambiar miembros" toggle runs, so the POST body is `{contactIds:{}}`; `updateAudienceMembers` deletes every `audience_contacts` row for the audience and then inserts nothing, silently emptying it | `app/(app)/audiences/members/[id]/page.tsx` (`onToggleChangeMembers`, `handleSaveMembers`), `app/(app)/api/audiences/[id]/members/route.ts`, `domain/src/Audiences/infra/persistance/SupabaseAudienceContactRepository.ts` |
| 37 | P3 | Open | Chat row's `last_message_time` is a string at runtime but typed `Date \| null` | 1. Load `/chats` 2. Inspect the row `RecentChats` passes to `ChatItem` | Type matches the runtime value | Chats arrive as a JSON string from the server and are `JSON.parse`d, so `last_message_time` is an ISO string; the row is annotated `IContact & { last_message_time: Date \| null }` and the compiler accepts it. Harmless today only because `ChatItem` does `dateToHuman(String(contact.last_message_time))`; any real `Date` method on that field would throw | `components/chat/recent-chats.tsx:34-52`, `components/chat/chat-item.tsx:36` |

---

## Validation Beta Triage (2026-11-19)

Small invite-only, free beta for friends/customers in Mexico. One loop: invite → login → connect WhatsApp → chat → product → order.

**Fix before testers**

- IDs **3, 4, 5** — contact names in chats/orders, `payment_status` overwrite
- ~~ID **23** — lint must run~~ — **done** (2026-11-28: 0 errors, warnings only)
- ID **26** — fake `/api/profile` (fix or hide profile)
- ID **28** — basic error logging
- ID **33** — invite allowlist
- ID **34** — Spanish (MX) pass
- Security: CR-1, CR-3 (`/api/messages` auth; disable suggestions), CR-5, CR-6, CR-8, CR-10

**Later**

- Everything else: billing (25), plans (29), BI (30), product images (12), analytics bugs (9, 10, 11, 17, 19), typed-vs-runtime lies (37)
- ~~broad tests (24)~~ — **no longer accurate** (2026-11-28: Jest runs, 4 suites)
- CR-7, CR-9 (hide profile instead), CR-11/CR-12 (fix if easy), CR-15

**Don't leak** one business's data to another — friends are still separate tenants.

**Cut hygiene:** hide deferred sidebar items; disable `/api/suggestions/*`; make `/checkout` and `/plans` unreachable; pin `@nenichat/domain`; one lockfile.

---

## Fixed Bugs

| ID | Priority | Description | Fixed In | File(s) |
|----|----------|-------------|----------|---------|
| 1 | P1 | Recent chats show wrong contact names | 2026-09-02 | `components/chat/recent-chats.tsx` |
| 2 | P1 | Orders list shows wrong contact names | 2026-09-02 | `app/(app)/orders/page.tsx`, `components/orders/table/columns.tsx` |
| 22 | P0 | Production build failed type-check (137 errors across 18 files) | 2026-11-19 | chart components, `components/ui/chart.tsx`, `components/theme-provider.tsx`, `components/orders/contact-name-cell.tsx`, `components/orders/table/columns.tsx` |
| 23 | P1 | `npm run lint` crashes on a missing babel parser and fails on 30k+ build-output problems | Verified 2026-11-28 — exits 0 with 68 warnings, 0 errors (warnings only). Note `coverage/**` is still not in `globalIgnores`, so the stray `coverage/lcov-report/block-navigation.js` warning remains | `package.json`, `eslint.config.mjs`, `package-lock.json` |
| 24 | P1 | No tests are discovered (Jest found 0 files) | Verified 2026-11-28 — `npm test -- --listTests` finds 4 suites: `components/assign-to-audience-dialog-content.test.tsx`, `components/chat/recent-chats.test.tsx`, `app/(app)/api/orders/route.test.ts`, `app/(app)/api/analytics/profitability/route.test.ts`; `npm test` passes | `jest.config.ts` |

---

# Code Review — Security & Correctness (2026-10-20)

Scope: `web/` plus the `@nenichat/domain` package it imports (local `domain/` directory).
Focus: auth, tenant isolation, API routes, deployment correctness.

> **Re-verification (2026-11-19):** Backoffice code referenced by CR-2, CR-4 and the backoffice part of CR-17 no longer exists here (`lib/backoffice/` and `app/(backoffice)/` are absent) — moot unless restored. All other referenced files still exist and were not re-tested; treat those findings as open. `.gitignore` still has pasted absolute paths (CR-18 open).

## Critical — Broken Access Control

| ID | Priority | Finding | File(s) | Recommended Fix |
|----|----------|---------|---------|-----------------|
| CR-1 | P1 | **Tenant IDOR on container routes.** `DELETE` and `POST` take `business_id` from the client and only check that *some* user is logged in. Any authenticated tenant can create, delete, or reset another tenant's WhatsApp container. Same pattern in `regenerate-qr` and all `api/whatsapp/*` routes. | `app/(app)/api/infra/containers/route.ts:36-64, 96-131`; `api/infra/regenerate-qr/route.ts:23-43`; `api/whatsapp/devices/route.ts:18`; `api/whatsapp/info/route.ts:18`; `api/whatsapp/reconnect/route.ts:18` | Resolve the business from the session (`getBusinessFromUser`) and reject if it doesn't match, or verify `business.owner_id === user.id` before acting. |
| CR-2 | P1 | **Backoffice server actions are unauthenticated.** The `"use server"` actions use the service-role Supabase client and Dokploy. Page-level `requireBackofficeAuth()` does not protect the action endpoints. | `lib/backoffice/container-actions.ts:12, 30, 48, 66`; `app/(backoffice)/backoffice/businesses/[id]/actions.ts:39` | Call `requireBackofficeAuth()` at the top of every action. |
| CR-3 | P1 | **Unauthenticated endpoints.** The suggestion routes have no auth and accept a client-chosen `model` (open LLM proxy / cost abuse). `/api/messages` has no auth and calls `listWithSender()`, which is not business-scoped, leaking every tenant's messages. `/api/profile` returns a hardcoded fake profile. Middleware deliberately skips `/api`, so every route must self-authenticate. | `app/(app)/api/suggestions/generate-text/route.ts`; `api/suggestions/generate-order/route.ts`; `api/messages/route.ts:7-10`; `api/profile/route.ts`; `domain/src/Messages/infra/persistance/MessageRepository.ts:96` | Require auth on all three; scope messages by `business.id`; force the server-side default model; implement or remove `/api/profile`. |
| CR-4 | P1 | **Backoffice token forging fallback.** `SECRET` falls back to `""`, so if `BACKOFFICE_PW` is unset anyone can HMAC-sign `admin` with an empty key and pass `getBackofficeUser()`. The payload also has no expiry/`iat`. | `lib/backoffice/auth.ts:7` | Use a dedicated random secret, fail closed when missing, and embed an expiry. |

## High

| ID | Priority | Finding | File(s) | Recommended Fix |
|----|----------|---------|---------|-----------------|
| CR-5 | P1 | **Middleware misclassifies marketing routes.** It checks `pathname.startsWith('/(app)')` / `'/(marketing)'`, but route-group segments never appear in URLs. The fallback treats `/pricing`, `/error`, and `/sitemap.xml` as protected app routes and redirects logged-out visitors to `/login`. Note `/error` is where failed OTP confirmation lands. | `middleware.ts:35-40`; `app/(app)/api/auth/confirm/route.ts` | Match real URL prefixes (an explicit public allowlist) instead of route-group names. |
| CR-6 | P1 | **Redirect loop for users without a business.** The layout redirects to `/home` when no business exists, but `/home` is inside the same layout, so `CreateBusinessSection` is unreachable (`/home → /home`). | `app/(app)/layout.tsx:24-28`; `app/(app)/home/page.tsx:40` | Redirect to `/setup` (or render the create-business UI from the layout). |
| CR-7 | P1 | **Mass assignment in campaigns.** PUT spreads the raw body into `update`, letting a client overwrite `business_id`/`task_type`/`payload`. The execute route then passes the whole domain `Campaign` (including `message`, `audienceIds`, `interval`, `created_at`) as column updates, which won't match the schema and fails after sending. | `app/(app)/api/campaigns/[id]/route.ts`; `api/campaigns/[id]/execute/route.ts`; `domain/src/Campaigns/infra/persistance/SupabaseCampaignRepository.ts:75-87` | Whitelist updatable columns; map domain fields into `payload` in the repository. |
| CR-8 | P1 | **PostgREST filter injection.** `query` is interpolated into `.or("contact_name.ilike.%${query}%,...")`; a `,`/`)` injects arbitrary filters. | `domain/src/Contacts/infra/persistance/SupabaseContactRepository.ts:548` | Escape/quote the value or use a parameterized RPC. |
| CR-9 | P1 | **Tenant scoping holes in domain writes.** `setMe` updates the `is_user` contact with `.eq("id", userId)` only — no `business_id` — so `/api/profile/set-user` can flag another tenant's contact. `SupabaseAudienceContactRepository`'s add/remove/delete/updateMembers ignore their `businessId` argument, so `POST /api/audiences/[id]/members` can rewrite another tenant's audience if RLS doesn't block it. | `domain/src/Contacts/infra/persistance/SupabaseContactRepository.ts:380-390`; `domain/src/Audiences/infra/persistance/SupabaseAudienceContactRepository.ts` | Add `.eq("business_id", businessId)` to every write; verify audience ownership in the route. |
| CR-10 | P1 | **Filesystem/legacy-PG product route.** Imports `pg` `pool` at module scope and writes uploads to `public/images/products` via `fs`. The app deploys to Cloudflare Workers/OpenNext, where `fs` writes don't persist and a module-scope `pg` pool is unusable. No MIME/size validation. | `app/(app)/api/products/[id]/route.ts:3, 13, 16, 68-75`; `wrangler.jsonc`; `open-next.config.ts` | Move product images to Supabase Storage and use `SupabaseProductRepository` like the rest of the product path. |
| CR-11 | P2 | **QR codes in a public bucket.** The login QR is uploaded to the public `qr` bucket and the public URL is stored. A QR is a session credential. | `domain/src/Containers/app/fetch-and-store-qr-code.ts` | Use a private bucket with short-lived signed URLs. |
| CR-12 | P2 | **Insecure default credentials.** Compose rendering falls back to `admin:admin`, and `checkWappHealth` does the same. | `domain/src/Containers/Infrastructure/Dokploy/DokployContainerService.ts`; `domain/src/Wapp/infra/Wapp.ts` | Fail instead of defaulting. |

## Medium

| ID | Priority | Finding | File(s) | Recommended Fix |
|----|----------|---------|---------|-----------------|
| CR-13 | P2 | `/api/messages` accepts unbounded `pageSize` and doesn't guard `NaN`. Same missing `NaN`/range checks for path params in audience members, contacts, and product active. | `app/(app)/api/messages/route.ts:7`; `api/audiences/[id]/members/route.ts`; `api/contacts/[id]/route.ts`; `api/products/[id]/active/route.ts` | Clamp pagination; validate numeric params. |
| CR-14 | P2 | Container POST blocks the request for 6s and then fires a polling IIFE after the response; on Workers that background task may be killed. | `app/(app)/api/infra/containers/route.ts:124-131` | Use `waitUntil` or a queue. |
| CR-15 | P2 | Audience members POST validates `Object.values(contactIds)` but reads `contactIds.contactIds`, so the shape check and the actual access disagree and valid payloads can 500. | `app/(app)/api/audiences/[id]/members/route.ts` | Validate the actual `contactIds` field and reject non-numeric IDs. |
| CR-16 | P2 | Many catch blocks return `details: error.message`, leaking DB/PostgREST internals. | orders/expenses/products/audiences routes | Log server-side; return a generic message. |
| CR-17 | P2 | `getDashboardStats` sums every order regardless of `payment_status`/`status`; the dashboard page also ships hardcoded "3 subscribers / $4,296 MRR / $847 tokens". | `lib/backoffice/queries.ts`; `app/(backoffice)/backoffice/page.tsx` | Filter to paid/completed orders; compute the headline metrics or label them as placeholders. |
| CR-18 | P2 | `web/.gitignore` is corrupted with pasted absolute paths and git output; it ignores `middleware.ts`, `app/(backoffice)`, `lib/backoffice`, and `components/backoffice`, so new files there are silently untracked. | `web/.gitignore:49-67` | Restore a clean ignore list. |
| CR-19 | P2 | Latent SQL injection: `interval` is interpolated into `INTERVAL '${interval} days'`. Currently commented out, but don't re-enable as-is. | `domain/src/Messages/infra/persistance/MessageRepository.ts:262` | Parameterize; make the interval an integer. |
| CR-20 | P3 | `getBusinessFromUser` uses `.single()` on `business.owner_id`, so multi-business or team/staff accounts break. | `lib/user-auth.ts` | Decide the multi-business model explicitly. |
| CR-21 | P3 | Dead/duplicated code: `/api/profile` stub; legacy `pg` `ContactRepository`/`MessageRepository`/`ProductRepository` mixed with Supabase repos; route-group checks in middleware. | Multiple | Retire the legacy path or document it. |

## What's Good

- Most feature routes correctly derive `business.id` from the session via `getBusinessFromUser` and filter by it — contacts, orders, products, expenses, templates, and audiences reads/writes are mostly solid.
- Repositories are parameterized everywhere they use SQL, and the domain/use-case separation is consistent.
- `orders/[id]` whitelists updatable fields, and the pagination shape is consistent across list endpoints.
- Server/client Supabase clients and the cookie-refresh flow are set up correctly; `.env` is gitignored.

## Recommended Order of Attack

1. Fix the IDOR by deriving business from the session in all `infra`/`whatsapp` routes.
2. Add `requireBackofficeAuth()` to every backoffice server action.
3. Add auth + tenant scoping to `/api/messages` and auth to `/api/suggestions/*`.
4. Fix the `middleware` route-group bug and the `/home` redirect loop.
5. Scope `setMe`, audience writes, and replace the `.or()` interpolation.
6. Move product image handling to Supabase Storage and retire the `pg`/`fs` route.
7. Clean up `.gitignore` and the backoffice secret/token handling.
