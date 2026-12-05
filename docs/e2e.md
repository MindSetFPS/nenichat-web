# E2E Tests (Playwright)

End-to-end tests drive the real app in a real browser: Next.js dev server, middleware, Supabase auth, server components. They live in `e2e/` and are run by Playwright, separate from the Jest unit/API suite. Jest tests are documented in [`tests.md`](./tests.md).

A `setup` project signs in once per run and saves the session to `e2e/.auth/user.json`; specs that need a user opt in with `test.use({ storageState: AUTH_FILE })`, so only the login itself is slow. See [Reusing a signed-in session](#reusing-a-signed-in-session).

Current coverage:

| Spec | Test | What it proves |
|------|------|----------------|
| `auth.setup.ts` | *sign in once and save the session* | Signs in through the real `/login` form once per run and writes `e2e/.auth/user.json`. Skipped with an explanatory message when `E2E_EMAIL`/`E2E_PASSWORD` are absent. Runs as the `setup` project before every other test. |
| `smoke.spec.ts` | *anonymous visitor is redirected to login and can sign in* | Middleware redirects unauthenticated `/home` to `/login`, the form renders, a real account can sign in, and `/home` loads. |
| `home.spec.ts` | *a logged-out visitor cannot see it* | `/home` redirects to `/login` and the dashboard never renders. |
| `home.spec.ts` | *renders exactly one of the three dashboards* | Signed in, `/home` resolves to exactly one of the welcome, dormant or active dashboards — never two. |
| `home.spec.ts` | *the dormant dashboard reports the inactivity and offers next actions* | When the account has no sales in the last 30 days, `/home` shows the "Es momento de reactivar" heading, the last-order line, "Reactiva tus ventas", "Tus numeros", and links "Registrar venta" → `/orders/new` and "Ver historial" → `/orders`. Skips when the account has recent orders. |
| `home.spec.ts` | *the active dashboard shows the summary and live sections* | When the account has recent sales, `/home` shows "Ingresos Totales", "Pedidos Totales", "Pedidos Activos" and "Actividad en Vivo". Skips when the account is dormant. |
| `contacts-const.spec.ts` | *let -> const leaves the rendered rows unchanged* | Replays a baseline recorded from `/contacts` before `let` became `const` and asserts every rendered row (href + cell text) is byte-identical, proving the declaration change did not alter behaviour. Skips without credentials, with an empty list, or when no baseline has been recorded. |
| `chat.spec.ts` | *a logged-out visitor cannot see it* | `/chats/[id]` redirects to `/login` and the message input never renders. |
| `chat.spec.ts` | *loads the chat and shows every order for the contact* | `/chats/[id]` renders the header and composer, and every order the orders API reports for that contact is rendered as an `/orders/<order_number>` link — same set, no duplicates. Skips when no contact has orders or the WhatsApp container is not connected. |
| `audience-members.spec.ts` | *a logged-out visitor cannot see it* | `/audiences/members/[id]` redirects to `/login` and the save buttons never render. |
| `audience-members.spec.ts` | *loads the audience and its members* | With the audience API mocked, `/audiences/members/[id]` resolves the audience name, renders the three action buttons, and lists one row per member. |
| `audience-members.spec.ts` | *the edit dialog shows the audience data and saves the edited values* | "Editar audiencia" opens the dialog prefilled with name/description, the apostrophe copy renders intact, and saving `PUT`s the edited values, closes the dialog, and refetches the new name. |
| `contact-detail.spec.ts` | *a logged-out visitor cannot see it* | `/contacts/[id]` redirects to `/login` and the summary tiles never render. |
| `contact-detail.spec.ts` | *loads the contact and its orders* | `/contacts/[id]` renders the contact name, the four summary tiles (all-time "Pedidos" matches the orders API count), the detail cards, and "Ir al chat"; any rendered order link belongs to that contact. |
| `contact-detail.spec.ts` | *an unknown contact renders the not-found page* | `/contacts/<unknown>` returns HTTP 404 and never renders the contact summary. |
| `products.spec.ts` | *a logged-out visitor cannot see it* | `/products` redirects to `/login` and the heading never renders. |
| `products.spec.ts` | *the list renders with its columns and actions* | `/products` renders either "Sin productos" or the table with its five visible columns, the "Agrega un producto" action, the filter, the column picker, and pagination. |
| `products.spec.ts` | *active products come before inactive ones* | The "Activo" switches appear in DOM order never showing an inactive product before an active one. Skips if the account has no products. |
| `products.spec.ts` | *the filter narrows the list and restores it when cleared* | Typing a non-matching value into "Filtrar" shows the empty state; clearing it restores the rows. Skips if the account has no products. |
| `orders.spec.ts` | *a logged-out visitor cannot see it* | `/orders` redirects to `/login` and the "Ventas" heading never renders. |
| `orders.spec.ts` | *the page loads and renders the order list* | `/orders` renders the "Ventas" heading and exactly one of the empty state or the orders table. |
| `orders.spec.ts` | *the edit page renders the order form prefilled* | `/orders/<n>/edit` renders the "Editar Orden #<n>" heading and the prefilled form (submit button, status and payment selects). Skips if the account has no orders. |
| `orders.spec.ts` | *the new order page renders the create form* | `/orders/new` renders the "Crear Nueva Orden" heading, the contact picker, the status/payment selects, and the "Crear Orden" submit button. |

> `e2e/fixtures/contacts-rows.json` is a leftover from the earlier
> `contacts.spec.ts` and is no longer read by any spec. `contacts-const.spec.ts`
> uses `e2e/fixtures/contacts-const-rows.json`.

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

`E2E_*` variables are only read by the test runner. `NEXT_PUBLIC_SUPABASE_*` and the rest still come from `.env`, because the dev server talks to the **real** Supabase project. Use dedicated test accounts and keep specs read-only or clean up after themselves. Tests that need an account they don't have are skipped with a message naming the missing variable.

The saved session lands in `e2e/.auth/`, which is gitignored. Delete that folder to force a fresh login.

### `/home` fixtures

`app/(app)/home/page.tsx` delegates to `getHomeDashboard()` (`lib/home-dashboard.ts`), which resolves one of three dashboard states for a business:

| Account state | Rendered |
|---------------|----------|
| No session | Redirect to `/login` |
| Session, no `business` row | `CreateBusinessSection` — "Tu nuevo negocio" + `Business Name` form |
| Session + business, zero orders | `WelcomePage` — "¡Gracias por probar Nenichat!" |
| Session + business, nothing sold in 30 days | `DormantDashboard` — "Es momento de reactivar <business>" |
| Session + business + recent orders | `Greeting`, `BusinessSummary`, "Actividad en Vivo" |

The branch logic is a pure function over injected repository interfaces, so it is covered by unit tests in `lib/home-dashboard.test.ts` with in-memory fakes — no Supabase, no browser. The e2e spec therefore does not try to mock data (it cannot: the page is a server component, so `page.route` never sees its queries). It asserts that the real account resolves to exactly one dashboard, and asserts the details of whichever branch that account renders, skipping the other with an explanatory message.

To exercise a specific branch end-to-end, point `E2E_EMAIL`/`E2E_PASSWORD` at an account in that state — or rely on the unit tests, which cover all branches deterministically.

### `/chats/[id]` fixture

`app/(app)/chats/[id]/page.tsx` resolves orders through `contactRepository.findByPhoneNumber(...)`, so a chat only shows orders when the JID is a phone number (`<phone>@s.whatsapp.net`) that maps to a CRM contact. `chat.spec.ts` therefore discovers its own fixture at runtime instead of hardcoding an id: it reads `/api/orders?period=all`, groups by `contact_id`, and picks the busiest contact that has a phone number. That keeps the test working against any tenant.

Two things can make it skip rather than fail:

- **No contact with orders + phone number** — nothing to assert.
- **WhatsApp container not connected** — `app/(app)/chats/layout.tsx` renders `EmptyChats` / `WhatsAppSettings` instead of the chat whenever the container isn't `connected`, and the page itself needs the messages API to succeed before it queries orders (`messages` and `orders` share one `try`). A connected container is a prerequisite for this spec, not a code regression.

## Proving a refactor did not change behaviour

An assertion written after a refactor only proves the behaviour still holds — it cannot prove it is *unchanged*, because nothing ran against the old code. To measure that, record a baseline from the pre-change code and replay it against the changed code.

`contacts-const.spec.ts` does this for `/contacts`: it captures every rendered row
(contact href plus all cell text) and compares it to
`e2e/fixtures/contacts-const-rows.json`.

```bash
# 1. Record the baseline from the code BEFORE the change
git stash -- "app/(app)/contacts/page.tsx"
UPDATE_CONTACTS_ROWS=1 npx playwright test contacts-const
git stash pop

# 2. Replay it against the changed code
npx playwright test contacts-const
```

Passing in step 2 means the rendered output is identical to the baseline, i.e. the change did not alter behaviour. Re-record (`UPDATE_CONTACTS_ROWS=1`) whenever the page's intended output changes, and commit the updated fixture.

Caveat: the fixture records **rendered output**, so it also fails when the underlying data changes (a new contact, a new message bumping someone up the list). When it fails, check `git diff e2e/fixtures/` intent against the data — a diff caused by data alone is not a regression.

## Reusing a signed-in session

Playwright gives every test a fresh browser context, so `signIn()` inside each test would repeat the whole login flow for every test. Instead, the `setup` project (`e2e/auth.setup.ts`) logs in once, saves cookies + localStorage, and each spec decides whether to use that snapshot:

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

- **Do not** set `storageState` on the `chromium` project in `playwright.config.ts`. Opting in per `describe` keeps the logged-out tests genuinely logged out and lets different specs use different accounts.
- `test.use()` belongs at file or `describe` scope, not inside a `test()` body. Nested describes override their parent, so the innermost declaration wins.
- Tests still get separate contexts; the snapshot is only a starting state, and nothing a test does leaks to the next one.
- Logged out on purpose: `test.use({ storageState: { cookies: [], origins: [] } })`.
- If no credentials are configured, the setup test writes an empty state file so dependent tests can still launch, then skips. Specs that need a session keep their own `test.skip(!email || !password, ...)` guard.

### A second account (different state)

To test another state (e.g. the no-business onboarding branch), add a second login to `e2e/auth.setup.ts` writing its own file, then point the matching describe at it:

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

Guard the extra setup test with the same `test.skip(!email || !password, ...)` pattern so a missing `E2E_NEW_*` account does not break the run.

A whole project per account (`--project=`) is the other option if an entire suite should run as one user; per-describe `test.use` is usually enough.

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

Whatever the filter, Playwright runs the `setup` project first because `chromium` declares `dependencies: ['setup']`. The setup test appears in the output as `[setup]`.

Without `E2E_EMAIL`/`E2E_PASSWORD` the setup and the session-dependent tests are skipped (`test.skip`), which is why the browser window can open and close instantly.

## Configuration (`playwright.config.ts`)

- `testDir: './e2e'`, chromium only.
- `baseURL: http://localhost:5102` — matches `pnpm run dev`.
- `webServer` runs `pnpm run dev` and waits for `http://localhost:5102`. `reuseExistingServer: !CI` means a dev server you already have running is reused locally.
- `timeout: 120_000` — whole-test budget. Next dev's first compile of a route can take tens of seconds.
- `actionTimeout: 35_000` and `expect.timeout: 35_000` — per step. Keep these **below** `timeout`, otherwise an action can never reach its own limit.
- `launchOptions.slowMo: 5_000` locally — pauses 5s before each action so you can watch; disabled in CI. It must live in `launchOptions` (a `LaunchOptions` field), not directly in `use`.
- `trace: 'on-first-retry'`, `screenshot: 'only-on-failure'` — artifacts land in `test-results/` (gitignored). Open a trace with `npx playwright show-trace <path>` or from `--ui`.
- `projects` — `setup` (matches `auth.setup.ts` only) then `chromium`, which depends on it.
- CI (`CI=true`): 2 retries, `github` + `html` reporters, `forbidOnly`. Retries also cover the setup login, so a flaky dev compile self-heals there.

## Writing a test

Add `e2e/<name>.spec.ts`. Playwright picks it up automatically; Jest does not (its `testMatch` is `**/*.test.{ts,tsx}`), so `.spec.ts` never collides with the unit suite.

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

- Every app route except `/` and `/api/*` requires a session; unauthenticated visits redirect to `/login`. Use `test.use({ storageState: AUTH_FILE })` (see above) rather than signing in inside the test — the smoke test is the one place that exercises the real login UI on purpose.
- Only `/` is treated as public by `middleware.ts`. Marketing paths such as `/pricing` redirect anonymous visitors to `/login` today.
- Prefer role/label locators (`getByRole`, `getByLabel`). `CardTitle`/`CardDescription` in `components/ui/card.tsx` render `div`s, so use `getByText` for them, not `getByRole('heading')`.
- The app is mostly server components, which is exactly why these tests exist; unit tests can only render `"use client"` components.
- Add a row to the coverage table at the top of this file when you add a spec.

## Troubleshooting

**Test skips / window flashes and closes** — no `E2E_EMAIL`/`E2E_PASSWORD` loaded. Check `.env.test` exists at the repo root. A skipped test still launches and closes a browser.

**`[setup]` fails with `page.waitForFunction: Timeout ... exceeded`** — saving a file under the repo makes `next dev` recompile, and a `/login` page fetched mid-compile can miss its client chunks and never hydrate. `submitLogin` already retries once with a reload; if it still fails, wait for the compile to settle (look for `Compiled` in the dev server output) and re-run. Check `e2e/.auth/user.json` exists afterwards.

**`page.goto: net::ERR_ABORTED; maybe frame was detached?`** — the navigation was aborted when the test timeout fired. Usually caused by a wedged dev server. Check the port:

```bash
ss -ltnp | grep 5102
curl -sS -o /dev/null -w "%{http_code} in %{time_total}s\n" --max-time 30 http://localhost:5102/login
```

If the curl hangs with no response, the server is stuck. Kill it and let Playwright start a fresh one:

```bash
lsof -ti:5102 | xargs -r kill
pnpm run test:e2e
```

**First run is slow** — Next dev compiles each route on first request. Later runs reuse `.next/`, and `webServer` waits for readiness before tests start.

**Flaky in CI** — dev-mode compilation is not representative. If the suite grows, run the e2e job against `pnpm run build` + `pnpm run start` (port 5101) instead of `pnpm run dev`, and raise `webServer.timeout` / the test timeout accordingly.

## Manual checks

Not everything needs a test. For UI work, `pnpm run dev` (port 5102) and click through the flow; `npx tsc --noEmit`, `pnpm run lint`, and `npx next build --webpack` catch the non-browser classes of breakage.
