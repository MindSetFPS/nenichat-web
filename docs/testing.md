# Testing

This repo has **two independent test suites**:

| Suite | Tool | Runs | Covers |
|-------|------|------|--------|
| Unit / component / API-route | **Jest** (`pnpm test`) | Node, plus jsdom per file | Functions, repositories, route handlers, client components |
| End-to-end | **Playwright** (`pnpm run test:e2e`) | A real browser against `next dev` | Pages, middleware, auth, redirects, server components |

Jest collects `**/*.test.{ts,tsx}` and Playwright collects `e2e/**/*.spec.ts`, so
the two suites stay separate.

If you are new, the short version:

```bash
pnpm test                      # Jest: everything
pnpm test components/audiences # Jest: files whose path matches
pnpm test --watch              # Jest: re-run on save
pnpm test --coverage           # Jest: text table + coverage/lcov-report/

pnpm run test:e2e              # Playwright: headless, list reporter
pnpm run test:e2e:ui           # Playwright: interactive UI mode
```

A change is only "done" when the checks in [Before you call it done](#before-you-call-it-done) are clean.

## Choosing the right suite

| You changed… | Cheapest honest test |
|--------------|----------------------|
| A repository/route's data logic or error handling | API-route test (Jest, node) |
| A client component's props, callbacks, state, or rendered output | Component test (Jest, jsdom) |
| A server component, auth/middleware, redirects, or a full page flow | Playwright e2e |
| Nothing behavioural (rename, formatting, `let`→`const`) | Typecheck + lint; record/replay an e2e baseline if output must be proven identical |

Each behaviour is covered once: unit tests pin a small unit's contract, e2e tests
prove the wired app still works.

---

# Jest (unit, component, API routes)

## How the suite is wired

Everything lives in `jest.config.ts` and `jest.setup.ts`:

| Setting | Value | Why it matters |
|---------|-------|----------------|
| `preset` | `ts-jest` | TypeScript is compiled on the fly; no separate build step. |
| `testEnvironment` | `node` | API-route and `lib/` tests run in plain Node. |
| `@jest-environment jsdom` docblock | per file | Flips a single file to a fake browser. Every `*.test.tsx` that renders React needs it. |
| `setupFiles` | `jest.setup.ts` | Loads `.env.test` once per suite (dotenv). |
| `moduleNameMapper` | `^@/(.*)$` → `<rootDir>/$1` | `@/…` imports resolve the same as in the app. |
| `testMatch` | `<rootDir>/**/*.test.{ts,tsx}` | Collects `*.test.*` only, so Playwright's `*.spec.ts` files are not collected. |
| `testPathIgnorePatterns` | `node_modules`, `.next`, `.open-next`, `.wrangler` | Build output is never collected. |

Two consequences:

1. **A component test must start with the jsdom docblock.** Without it, `document`
   does not exist and the render fails.
2. **Tests start no services.** No dev server, port, browser, or real database;
   each test imports its subject as a normal module and mocks what surrounds it.

## Kinds of test

### API-route tests (node)

A route is just an exported function. Import it, pass a `NextRequest`, assert
the `NextResponse`. Mock the three things it reaches for — the Supabase client,
the session lookup, and the repository — so no service is contacted.

```ts
import { NextRequest } from 'next/server';
import { GET } from './route';

jest.mock('@/lib/supabase/server', () => ({ createServerSupabaseClient: jest.fn() }));
jest.mock('@/lib/user-auth', () => ({ getBusinessFromUser: jest.fn() }));
jest.mock('@nenichat/domain/Orders/infra/persistance/SupabaseOrderRepository', () => ({
  SupabaseOrderRepository: jest.fn(),
}));

it('scopes the query to the logged-in business', async () => {
  // arrange: session + fake repository, act: call GET, assert: status + payload
  const response = await GET(new NextRequest('http://localhost/api/orders?period=today'));
  expect(response.status).toBe(200);
  expect(mockGetAll).toHaveBeenCalledWith(42, 'today');
});
```

Start from `app/(app)/api/orders/route.test.ts` — it is written as a tutorial and
explains `jest.mock` hoisting, `jest.fn()`, and the arrange/act/assert shape.

### Component tests (jsdom)

Render the real component, mock its **boundaries**, and assert what it emits.

- Mock the transport layer around the component — `fetch`, a domain API module
  (`getAudiences`), a hook (`useSuggestionFetcher`), `next/navigation`, stores, or
  the Supabase client — and keep the component itself real.
- If a child is huge and irrelevant, mock the child and capture its props
  (`create-order-form.test.tsx` does this with `OrderForm`).
- Assert emitted payloads and callbacks.

```tsx
/**
 * @jest-environment jsdom
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

import { AudiencesTable } from "./audiences-table";

const push = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

beforeEach(() => push.mockClear());
afterEach(() => cleanup());

it("navigates when a row is clicked", () => {
  render(<AudiencesTable audiences={[audience]} onDeleteClick={jest.fn()} />);
  fireEvent.click(screen.getByText("Audience 1"));
  expect(push).toHaveBeenCalledWith("/audiences/members/1");
});
```

### Pure-logic tests (node)

`lib/home-dashboard.test.ts` and `lib/dormant-metrics.test.ts` call pure functions
with in-memory fakes and an injected `now`, so they cover every branch
deterministically without Supabase.

## Test tools available

`@testing-library/react` and `@testing-library/dom` are installed. Assertions use
plain Jest matchers on DOM values, and interactions use `fireEvent`:

| Assertion | Written as |
|-----------|------------|
| Element present | `expect(screen.getByText("…")).toBeTruthy()` |
| Element empty | `expect(container.innerHTML).toBe("")` |
| Element disabled | `expect((el as HTMLButtonElement).disabled).toBe(true)` |
| Attribute value | `expect(el.getAttribute("data-state")).toBe("checked")` |

| Interaction | Written as |
|-------------|------------|
| Click | `fireEvent.click(el)` |
| Change / input | `fireEvent.change(el, { target: { value: "abc" } })` |

`jest-dom` and `user-event` are not installed. Adding them is a dependency change;
treat it as its own task.

## Common jsdom pitfalls (these have bitten this repo)

**Async effects.** Components fetch in `useEffect`. Use `findBy*` or `waitFor`
before asserting, and `await` any handler that returns a promise.

```ts
expect(await screen.findByRole("heading", { name: "Ignorar" })).toBeTruthy();
await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/contacts/5/hide", { method: "GET" }));
```

**Radix `DropdownMenu`.** `pointerdown` in jsdom lacks a real `button`, so the
menu never opens. Open it with the keyboard instead:

```ts
fireEvent.keyDown(screen.getByRole("button", { name: "Abrir menú" }), { key: "Enter" });
fireEvent.click(screen.getByText("Eliminar"));
```

**Radix `Dialog` / `Checkbox`.** Polyfill these in `beforeAll` when a component
uses them:

```ts
window.HTMLElement.prototype.scrollIntoView = jest.fn();
window.HTMLElement.prototype.hasPointerCapture = jest.fn(() => false);
window.HTMLElement.prototype.setPointerCapture = jest.fn();
window.HTMLElement.prototype.releasePointerCapture = jest.fn();
```

**Recharts.** `ResponsiveContainer` measures its DOM node, which is `0x0` in
jsdom, and bars animate from zero. Give it a size and run the animation:

```ts
global.ResizeObserver = ResizeObserverMock; // reports { width: 500, height: 350 }
Element.prototype.getBoundingClientRect = () => ({ width: 500, height: 350, … }) as DOMRect;
jest.useFakeTimers();
act(() => jest.advanceTimersByTime(3000));
// axis ticks duplicate label text — scope queries to the bar layer
container.querySelectorAll(".recharts-bar text");
```

**`localStorage` state.** `useSyncExternalStore` reads it at mount, so set the
key *before* `render()`, and `localStorage.clear()` in `beforeEach`.

**Global mocks leak.** Reset them in `beforeEach`: `jest.clearAllMocks()` or
`mockReset()`, reassign `global.fetch`, restore spies with `mockRestore()` in
`finally`/`afterEach`. Restore real timers in `afterEach` if you used fake ones.

**Console noise.** If a test exercises an error path that logs, spy and silence
it; leaving `console.error` output makes a green run look broken.

## Current coverage (Jest)

27 files today. Add a row when you add a file.

| File | Env | Boundary mocked | What it locks in |
|------|-----|-----------------|------------------|
| `app/(app)/api/orders/route.test.ts` | node | Supabase client, `getBusinessFromUser`, `SupabaseOrderRepository` | 401 without a session; 200 scoped to the logged-in `business.id` (`getAll(businessId, period)`); missing/unknown period falls back to `all`; 500 when the repository throws. |
| `app/(app)/api/orders/[id]/route.test.ts` | node | Session, `getBusinessFromUser`, `SupabaseOrderRepository` | Invalid id rejected before auth/DB; 401; `PUT` forwards only allowed fields scoped to the business; marking paid sets `amount_paid = total_amount`; items pass through; 404; 500; `DELETE` scoped delete and 500. |
| `app/(app)/api/products/[id]/route.test.ts` | node | `fs/promises`, `uuid`, `ProductRepository`, shared db, session | 401; rejects a nameless product; update + commit transaction; `is_active` forwarded only when present; 404 + rollback; 500 when the filesystem cannot be prepared; `DELETE` product/image scoped; 404. |
| `app/(app)/api/expenses/[id]/route.test.ts` | node | Session, `SupabaseExpenseRepository` | 401; `GET` scoped to the business and 404; `PUT` updates only provided fields; `DELETE` success and 404. |
| `app/(app)/api/contacts/hidden/route.test.ts` | node | Session, `SupabaseContactRepository` | 401; hidden contacts scoped to the business; `offset`/`limit` forwarded; rows without an id dropped; 500 on DB failure. |
| `app/(app)/api/contacts/me/route.test.ts` | node | Session, `SupabaseContactRepository` | `GET` 401/scoped/null/500; `POST` 401, 400 for a missing phone, marks the owner contact, 404, 500. |
| `app/(app)/api/analytics/profitability/route.test.ts` | node | Session, `SupabaseExpenseRepository` (real `getErrorMessage`) | The 500 `details` field carries the message for a thrown `Error`, a string, a plain object, and a Supabase query error. |
| `middleware.test.ts` | node | `@supabase/ssr` `createServerClient` | Signed in: `/login`,`/signup` → `/home`, app routes pass. Signed out: `/home`,`/orders/42` → `/login`; `/`, marketing group, `/message-webhook`, `/api/*`, `/login` pass. |
| `lib/home-dashboard.test.ts` | node | In-memory fakes for the order/contact/container/chat slices (`now` injected) | `/home` branch resolution: `no-orders`, `dormant` (metrics, days since last order, top customer), `active` totals/products/outstanding; chat gateway skipped when WhatsApp is disconnected; top customer queried once. |
| `lib/dormant-metrics.test.ts` | node | None — pure function | Empty metrics for no orders; sums paid revenue, skips cancelled orders, finds the top customer; picks the busiest day. |
| `hooks/use-mobile.test.tsx` | jsdom | `window.matchMedia` stub, `window.innerWidth` | Mobile below 768 / desktop at 768; subscribes to `(max-width: 767px)` and unsubscribes; re-renders on crossing; server snapshot always desktop. |
| `components/assign-to-audience-dialog-content.test.tsx` | jsdom | `getAudiences`, `getContactAudiences`, `updateContactAudiences`, `next/navigation` | The submit diff: unchecked → `remove`, newly checked → `add`; no changes → empty update; `onSubmitSuccess` fires. |
| `components/audiences/audiences-table.test.tsx` | jsdom | `next/navigation` | Row rendering and date format; column flags; row click navigates; delete emits `onDeleteClick` without navigating; select-all/single selection payloads. |
| `components/chat/chat-ai-suggestions.test.tsx` | jsdom | `useSuggestionFetcher` | Header always renders; collapsed by default; text vs form click routing; expand persisted to `localStorage`; reload disabled rules; skeleton/token-stats states. |
| `components/chat/chat-header.test.tsx` | jsdom | `ContactAvatar` | Links to the contact when it has an id; name only without an id; falls back to the chat name; shows "Unknown" only when nothing exists. |
| `components/chat/hide-contact-diaog.test.tsx` | jsdom | `fetch` | `GET /api/contacts/:id/hide` on open; hide vs unhide copy; `POST`/`DELETE` toggle; success closes and notifies; failure logs and leaves callbacks untouched. |
| `components/chat/message-image.test.tsx` | jsdom | `fetch` (real module-level URL cache, isolated by a unique `messageId`) | Encoded media request; placeholder until the URL arrives; `src` + `onLoaded`; dimmed while loading and cleared on `load`; cache reuse on remount; placeholder for every failure mode; late response after unmount ignored. |
| `components/chat/recent-chats.test.tsx` | jsdom | `ChatItem`, `next/navigation`, `useIsMobile`, `PageHeader` | Row payload after merging the contact store: missing vs loaded contact, hidden contacts dropped, `last_message_time` is a string; hydration/server snapshot. |
| `components/forms/create-order-form.test.tsx` | jsdom | Child `OrderForm`, `fetch`, `sonner`, Supabase client, product/contact stores, `next/navigation` | Contact/product loading rules; active-only products; `POST /api/orders/create` payload + derived `total_amount`; success toast + navigation; stock decrement; both failure paths. |
| `components/forms/product-form.test.tsx` | jsdom | `next/navigation`, `next/image`, `sonner`, Supabase client, user auth, product store, `fetch` | Create vs edit prefill; create payload (nulls, business from session, active flag); update by ids keeping images; delete + navigate; failure handling; cancel. |
| `components/home/orders-pie-chart.test.tsx` | jsdom | None — real Recharts, `ResizeObserver`/`getBoundingClientRect` stubbed, fake timers | Card title; one label per product with its count; one bar per row; `Number(count)` coercion; empty data renders no bars. |
| `components/settings-dialog.test.tsx` | jsdom | `next/navigation`, every settings panel, `mode-toggle` | Closed without a settings param; default vs named section; unknown section falls back; swapping panels; appearance shows the theme toggle. |
| `components/settings/hidden-contacts-settings.test.tsx` | jsdom | `next/navigation`, avatar components | Fetches and renders one row per hidden contact; empty state; skips contacts without lid/phone; navigates to the chat and drops the settings param. |
| `components/templates/template-composer.test.tsx` | jsdom | Product store (real `renderTemplate`) | New vs edit title and prefill; fetch only when open with an empty store; preview variants; caret insertion of `{products}`; save disabled on blank/whitespace and trimmed; cancel. |
| `components/templates/template-list.test.tsx` | jsdom | Child `TemplateComposer`, `PageHeader`, product store | Header/rows/date and empty state; product fetch rules; create `POST` + prepend; edit `PUT` + replace; delete; preview dialog; both failure paths. |
| `components/ui/dot-pattern.test.tsx` | jsdom | None — pure render | One dot per grid cell; no `Math.random()` during render; gradient-filled dot when glow is enabled. |
| `components/ui/sidebar.test.tsx` | jsdom | None — pure render | Skeleton width stays in the 50–89% range, is stable across re-renders, varies per row, and hydrates without changing. |

## Coverage reports

```bash
pnpm test --coverage
npx jest components/home/orders-pie-chart.test.tsx --coverage
```

There are **no thresholds**, so coverage reports but never fails the build. The
HTML report is written to `coverage/lcov-report/index.html`.

Note: `coverage/**` is not in `eslint.config.mjs` → `globalIgnores`, so a
generated report can surface a stray "Unused eslint-disable directive" warning.
Add `"coverage/**"` to that list if you touch the lint config.

---

# Playwright (end-to-end)

End-to-end tests drive the real app in a real browser: Next.js dev server,
middleware, Supabase auth, server components. They live in `e2e/` and are run by
Playwright, entirely separate from Jest.

A `setup` project signs in once per run and saves the session to
`e2e/.auth/user.json`; specs that need a user opt in with
`test.use({ storageState: AUTH_FILE })`, so only the login itself is slow. See
[Reusing a signed-in session](#reusing-a-signed-in-session).

## Setup (once)

```bash
pnpm install                    # uses pnpm-lock.yaml (offline-safe: --offline --frozen-lockfile)
npx playwright install chromium # downloads the browser
```

Credentials come from `.env.test` (gitignored), which `playwright.config.ts` loads on top of `.env`:

```bash
# .env.test
# Account with a business and at least one order (dashboard branch)
E2E_EMAIL=test-account@example.com
E2E_PASSWORD=...

# Account with no business row (onboarding branch, not used yet)
E2E_NEW_EMAIL=test-new-user@example.com
E2E_NEW_PASSWORD=...
```

`E2E_*` variables are only read by the test runner. `NEXT_PUBLIC_SUPABASE_*` and
the rest still come from `.env`, because the dev server talks to the **real**
Supabase project. Use dedicated test accounts and keep specs read-only or clean
up after themselves. Tests that need an account they don't have are skipped with
a message naming the missing variable.

The saved session lands in `e2e/.auth/`, which is gitignored. Delete that folder
to force a fresh login, or set `E2E_REFRESH_SESSION=1`.

## Reusing a signed-in session

Playwright gives every test a fresh browser context, so signing in inside each
test would repeat the whole login flow. Instead, the `setup` project
(`e2e/auth.setup.ts`) logs in once, saves cookies + localStorage, and each spec
decides whether to use that snapshot:

```ts
import { AUTH_FILE } from './support/auth';

test.describe('/orders', () => {
  test('a logged-out visitor cannot see it', async ({ page }) => { /* no state → no session */ });

  test.describe('signed in', () => {
    test.use({ storageState: AUTH_FILE });

    test('lists orders', async ({ page }) => {
      await page.goto('/orders'); // already signed in
    });
  });
});
```

Rules of thumb:

- Opt in per `describe` with `test.use({ storageState: AUTH_FILE })` and leave the
  `chromium` project's `storageState` unset. That keeps the logged-out tests logged
  out and lets each spec pick its own account.
- `test.use()` belongs at file or `describe` scope, not inside a `test()` body.
  Nested describes override their parent, so the innermost declaration wins.
- Tests still get separate contexts; the snapshot is only a starting state, and
  nothing a test does leaks to the next one.
- Logged out on purpose: `test.use({ storageState: { cookies: [], origins: [] } })`.
- The setup writes an empty state file when there are no credentials, so dependent
  tests can still launch and then skip. Specs that need a session keep their own
  `test.skip(!email || !password, ...)` guard.

### A second account (different state)

To test another state (e.g. the no-business onboarding branch), add a second login
to `e2e/auth.setup.ts` writing its own file, then point the matching describe at it:

```ts
// e2e/support/auth.ts
export const NEW_USER_AUTH_FILE = path.resolve('e2e/.auth/new-user.json');

// e2e/auth.setup.ts
test('save the no-business session', async ({ page }) => {
  await page.goto('/login');
  await submitLogin(page, process.env.E2E_NEW_EMAIL!, process.env.E2E_NEW_PASSWORD!);
  await page.context().storageState({ path: NEW_USER_AUTH_FILE });
});

// e2e/home.spec.ts
test.describe('new user', () => {
  test.use({ storageState: NEW_USER_AUTH_FILE });
  test('sees the onboarding form', async ({ page }) => { /* ... */ });
});
```

Guard the extra setup test with the same `test.skip(!email || !password, ...)`
pattern so a missing `E2E_NEW_*` account does not break the run. A whole project
per account (`--project=`) is the other option if an entire suite should run as
one user; per-describe `test.use` is usually enough.

## Running

```bash
pnpm run test:e2e               # headless, list reporter
pnpm run test:e2e:ui            # interactive UI mode
pnpm run test:e2e --headed      # visible browser window (pnpm: no -- separator)
pnpm run test:e2e --debug       # Playwright Inspector, step through actions
pnpm run test:e2e --list        # show discovered tests without running
pnpm run test:e2e smoke         # filter by file/test name
npx playwright test --project=setup   # only re-do the login
```

Whatever the filter, Playwright runs the `setup` project first because `chromium`
declares `dependencies: ['setup']`. The setup test appears in the output as
`[setup]`.

Without `E2E_EMAIL`/`E2E_PASSWORD` the setup and the session-dependent tests are
skipped (`test.skip`), which is why the browser window can open and close instantly.

## Configuration (`playwright.config.ts`)

- `testDir: './e2e'`, chromium only, `fullyParallel` but `workers: 1` — Next dev
  compiles routes on demand, and concurrent workers can catch a route manifest
  mid-write.
- `baseURL: http://localhost:5102` — matches `pnpm run dev`.
- `webServer` runs `pnpm run dev` and waits for `http://localhost:5102`.
  `reuseExistingServer: !CI` means a dev server you already have running is reused
  locally.
- `timeout: 120_000` — whole-test budget. Next dev's first compile of a route can
  take tens of seconds.
- `actionTimeout: 35_000` and `expect.timeout: 35_000` — per step. Keep these
  **below** `timeout`, otherwise an action can never reach its own limit.
- `launchOptions.slowMo: 5_000` locally — pauses 5s before each action so you can
  watch; disabled in CI. It must live in `launchOptions` (a `LaunchOptions` field),
  not directly in `use`.
- `trace: 'on-first-retry'`, `screenshot: 'only-on-failure'` — artifacts land in
  `test-results/` (gitignored). Open a trace with `npx playwright show-trace <path>`
  or from `--ui`.
- `projects` — `setup` (matches `auth.setup.ts` only) then `chromium`, which depends
  on it.
- CI (`CI=true`): 2 retries, `github` + `html` reporters, `forbidOnly`. Retries also
  cover the setup login, so a flaky dev compile self-heals there.

## Writing a test

Add `e2e/<name>.spec.ts`. Playwright picks it up automatically; Jest does not
(its `testMatch` is `**/*.test.{ts,tsx}`), so `.spec.ts` never collides with the
unit suite.

```ts
import { expect, test } from '@playwright/test';

import { AUTH_FILE } from './support/auth';

test.describe('/orders', () => {
  test.describe('signed in', () => {
    test.use({ storageState: AUTH_FILE });

    test('orders page lists orders', async ({ page }) => {
      await page.goto('/orders');
      await expect(page.getByRole('table')).toBeVisible();
    });
  });
});
```

Guidelines for this app:

- Every route except `/`, `/api/*`, `/login`, `/signup` and `/message-webhook`
  requires a session; unauthenticated visits redirect to `/login`. Use
  `test.use({ storageState: AUTH_FILE })` rather than signing in inside the test —
  the smoke test is the one place that exercises the real login UI on purpose.
- Route groups are not part of the URL, so a `(marketing)` path such as `/pricing`
  is still treated as an app route and redirects anonymous visitors to `/login` today.
- Locate elements by role or label (`getByRole`, `getByLabel`). `CardTitle` and
  `CardDescription` in `components/ui/card.tsx` render `div`s, so query them with
  `getByText`.
- The app is mostly server components, which is exactly why these tests exist;
  Jest can only render `"use client"` components.
- Add a row (or bullet) to [Current coverage (e2e)](#current-coverage-e2e) when you
  add a spec.

## Fixtures

### `/home` states

`app/(app)/home/page.tsx` delegates to `getHomeDashboard()` (`lib/home-dashboard.ts`),
which resolves one of three dashboard states for a business:

| Account state | Rendered |
|---------------|----------|
| No session | Redirect to `/login` |
| Session, no `business` row | `CreateBusinessSection` — "Tu nuevo negocio" + `Business Name` form |
| Session + business, zero orders | `WelcomePage` — "¡Gracias por probar Nenichat!" |
| Session + business, nothing sold in 30 days | `DormantDashboard` — "Es momento de reactivar <business>" |
| Session + business + recent orders | `Greeting`, `BusinessSummary`, "Actividad en Vivo" |

The branch logic is a pure function over injected repository interfaces, so it is
covered by `lib/home-dashboard.test.ts` with in-memory fakes — no Supabase, no
browser. `page.route` cannot intercept the data because the page is a server
component, so the e2e spec asserts against the real account: `/home` resolves to
exactly one dashboard, and the spec then checks the details of whichever branch
that account renders, skipping the other with an explanatory message.

To exercise a specific branch end-to-end, point `E2E_EMAIL`/`E2E_PASSWORD` at an
account in that state — or rely on the unit tests, which cover all branches
deterministically.

### `/chats/[id]`

`app/(app)/chats/[id]/page.tsx` resolves orders through
`contactRepository.findByPhoneNumber(...)`, so a chat only shows orders when the
JID is a phone number (`<phone>@s.whatsapp.net`) that maps to a CRM contact.
`chat.spec.ts` therefore discovers its own fixture at runtime: it reads
`/api/orders?period=all`, groups by `contact_id`, and picks the busiest contact
that has a phone number. That keeps the test working against any tenant.

Two things can make it skip rather than fail:

- **No contact with orders + phone number** — nothing to assert.
- **WhatsApp container not connected** — `app/(app)/chats/layout.tsx` renders
  `EmptyChats` / `WhatsAppSettings` instead of the chat whenever the container
  isn't `connected`, and the page needs the messages API to succeed before it
  queries orders. A connected container is a prerequisite for this spec.

### `/profitability` and `/audiences/members/[id]`

Both are client components that load everything through APIs, so the specs mock
the API with `page.route` and assert the rendered report/dialog without touching
the database. `audience-members.spec.ts` does this because creating an audience
for real is blocked by an RLS policy on the `audiences` table.

### Leftover fixtures

`e2e/fixtures/contacts-rows.json` and `e2e/fixtures/contacts-const-rows.json` are
leftovers from an earlier `contacts-const.spec.ts` that has since been removed; no
spec reads them today.

## Current coverage (e2e)

8 specs plus the `setup` login. Add a bullet when you add a test.

#### `auth.setup.ts` (`setup` project, runs before everything)
- *sign in once and save the session* — signs in through the real `/login` form once per run and writes `e2e/.auth/user.json`. Reuses a cached session unless `E2E_REFRESH_SESSION=1`; writes an empty state and skips when `E2E_EMAIL`/`E2E_PASSWORD` are absent.

#### `smoke.spec.ts`
- *anonymous visitor is redirected to login and can sign in* — middleware redirects unauthenticated `/home` to `/login`, the form renders, a real account signs in, and `/home` loads.

#### `home.spec.ts`
- *a logged-out visitor cannot see it* — `/home` redirects to `/login`; the dashboard never renders.
- *renders exactly one of the three dashboards* — signed in, `/home` resolves to exactly one of the welcome, dormant or active dashboards, never two.
- *the dormant dashboard reports the inactivity and offers next actions* — "Es momento de reactivar", the last-order line, "Reactiva tus ventas", "Tus numeros", and the "Registrar venta"/"Ver historial" links. Skips when the account has recent orders.
- *the active dashboard shows the summary and live sections* — "Ingresos Totales", "Pedidos Totales", "Pedidos Activos", "Actividad en Vivo". Skips when the account is dormant.

#### `contacts/[id]` — `contact-detail.spec.ts`
- *a logged-out visitor cannot see it* — `/contacts/[id]` redirects to `/login`; the summary tiles never render.
- *loads the contact and its orders* — the contact name, four summary tiles (all-time "Pedidos" matches the orders API), detail cards, and "Ir al chat"; every rendered order link belongs to that contact.
- *an unknown contact renders the not-found page* — `/contacts/<unknown>` returns HTTP 404 and never renders the summary.

#### `chats/[id]` — `chat.spec.ts`
- *a logged-out visitor cannot see it* — redirects to `/login`; the composer never renders.
- *loads the chat and shows every order for the contact* — header + composer render, and every order the orders API reports for that contact appears as an `/orders/<order_number>` link (same set, no duplicates). Skips without a contact-with-orders or a connected WhatsApp container.

#### `audiences/members/[id]` — `audience-members.spec.ts`
- *a logged-out visitor cannot see it* — redirects to `/login`; the save buttons never render.
- *loads the audience and its members* — resolves the audience name, renders the three action buttons, and one row per member.
- *the edit dialog shows the audience data and saves the edited values* — prefilled name/description, apostrophe copy intact, saving `PUT`s the new values, closes, and refetches the name.
- *toggling members loads available contacts and preselects the current members* — an available contact is appended, existing members start checked, the new one does not.
- *saving persists the selected members and returns to the audience list* — posts the selection and lands on `/audiences`.
- *shows an error toast when the audience cannot be loaded* — a 500 on the details endpoint surfaces the error toast.

#### `products` — `products.spec.ts`
- *a logged-out visitor cannot see it* — redirects to `/login`; the heading never renders.
- *the list renders with its columns and actions* — "Sin productos" or the five-column table with the create action, filter, column picker, and pagination.
- *active products come before inactive ones* — "Activo" switches never show an inactive product before an active one. Skips with no products.
- *the filter narrows the list and restores it when cleared* — a non-matching filter shows the empty state; clearing restores the rows. Skips with no products.

#### `orders` — `orders.spec.ts`
- *a logged-out visitor cannot see it* — redirects to `/login`; the "Ventas" heading never renders.
- *the page loads and renders the order list* — "Ventas" plus exactly one of the empty state or the table.
- *the edit page renders the order form prefilled* — `/orders/<n>/edit` shows "Editar Orden #<n>" and the prefilled form. Skips with no orders.
- *the new order page renders the create form* — `/orders/new` shows "Crear Nueva Orden", the contact picker, status/payment selects, and the submit button.

#### `profitability` — `profitability.spec.ts`
- *a logged-out visitor cannot see it* — redirects to `/login`; the "Rentabilidad" heading never renders.
- *loads the metrics and charts for the report* — the four summary cards, the period/charts sections, and the category breakdown from a mocked report.
- *refetches when the date range changes* — changing "Fecha Inicio" refetches with the new `start_date` and updates the cards.
- *shows an empty state when there are no expenses* — the no-expenses copy.
- *derives the analysis ratio and break-even from the report* — the expense/revenue ratio and the break-even figure.
- *labels a negative result as a loss* — "Pérdida Neta" / "No rentable" replace the profit labels.
- *defaults the date range to the current month* — both date inputs are prefilled with the first/last day of this month.
- *links to the new expense form* — "Registrar gasto" → `/expenses/new`.
- *shows a loading indicator while the report is in flight* — the spinner shows and cards do not, until the response lands.
- *shows the failure state when the report cannot be loaded* — an aborted request shows the error copy.

## Proving a refactor did not change behaviour

To prove a refactor left behaviour unchanged, record a baseline from the
pre-change code and replay it against the new code. An assertion written only
after the change proves the behaviour still holds, but not that the output is
identical.

The pattern (previously used by a now-removed `contacts-const.spec.ts`):

1. Capture the rendered output (hrefs plus cell text) into a fixture while the
   **old** code is checked out.
2. Commit the fixture, apply the change, and assert the rendered output is
   byte-identical to the fixture.

Caveat: such a fixture records **rendered output**, so it also fails when the
underlying data changes (a new row, a re-sorted list). When it fails, check
`git diff e2e/fixtures/` intent against the data — a diff caused by data alone
is not a regression.

## Troubleshooting

**Test skips / window flashes and closes** — no `E2E_EMAIL`/`E2E_PASSWORD` loaded.
Check `.env.test` exists at the repo root. A skipped test still launches and closes
a browser.

**`[setup]` fails with `page.waitForFunction: Timeout ... exceeded`** — saving a
file under the repo makes `next dev` recompile, and a `/login` page fetched
mid-compile can miss its client chunks and never hydrate. `submitLogin` already
retries once with a reload; if it still fails, wait for the compile to settle
(look for `Compiled` in the dev server output) and re-run. Check
`e2e/.auth/user.json` exists afterwards.

**`page.goto: net::ERR_ABORTED; maybe frame was detached?`** — the navigation was
aborted when the test timeout fired, usually because the dev server is wedged.
Check the port:

```bash
ss -ltnp | grep 5102
curl -sS -o /dev/null -w "%{http_code} in %{time_total}s\n" --max-time 30 http://localhost:5102/login
```

If the curl hangs with no response, kill the server and let Playwright start a
fresh one:

```bash
lsof -ti:5102 | xargs -r kill
pnpm run test:e2e
```

**First run is slow** — Next dev compiles each route on first request. Later runs
reuse `.next/`, and `webServer` waits for readiness before tests start.

**Flaky in CI** — dev-mode compilation is not representative. If the suite grows,
run the e2e job against `pnpm run build` + `pnpm run start` (port 5101) instead of
`pnpm run dev`, and raise `webServer.timeout` / the test timeout accordingly.

**Jest cannot find a component as a heading** — see the Radix/`CardTitle` notes
above; match how the component actually renders.

---

# Before you call it done

Run the same checks CI would, in this order:

```bash
npx jest <path-to-your-file>   # or: pnpm test <pattern>
npx tsc --noEmit               # ESLint can pass while types fail
npx eslint <path-to-your-file> # or: pnpm run lint
npx next build --webpack       # for app-wide changes
```

If you touched a route, middleware, server component, or a full page flow, also
run the matching Playwright spec:

```bash
pnpm run test:e2e <spec-name>
```

`pnpm run lint` lints the whole tree (ESLint does not read `.gitignore`), so if it
suddenly reports thousands of problems, a build directory is missing from
`globalIgnores`; the fix belongs in the config.

## Maintaining this document

- Adding a Jest file → add a row to [Current coverage (Jest)](#current-coverage-jest).
- Adding a Playwright spec → add a bullet to [Current coverage (e2e)](#current-coverage-e2e).
- Hitting a new jsdom limitation → add a short note to
  [Common jsdom pitfalls](#common-jsdom-pitfalls-these-have-bitten-this-repo).
