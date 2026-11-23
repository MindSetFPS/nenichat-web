# E2E Tests (Playwright)

End-to-end tests drive the real app in a real browser: Next.js dev server, middleware, Supabase auth, server components. They live in `e2e/` and are run by Playwright, separate from the Jest unit/API suite.

Current coverage is one smoke test:

| Test | What it proves |
|------|----------------|
| `e2e/smoke.spec.ts` → *anonymous visitor is redirected to login and can sign in* | Unauthenticated `/home` is redirected to `/login` by middleware, the login form renders, a real account can sign in, and `/home` loads with the form gone. |

## Setup (once)

```bash
npm install                     # uses package-lock.json — do not use pnpm here
npx playwright install chromium # downloads the browser
```

Credentials come from `.env.test` (gitignored), which `playwright.config.ts` loads on top of `.env`:

```bash
# .env.test
E2E_EMAIL=test-account@example.com
E2E_PASSWORD=...
```

`E2E_*` variables are only read by the test runner. `NEXT_PUBLIC_SUPABASE_*` and the rest still come from `.env`, because the dev server talks to the **real** Supabase project. Use a dedicated test account and keep specs read-only or clean up after themselves.

## Running

```bash
npm run test:e2e                # headless, list reporter
npm run test:e2e:ui             # interactive UI mode
npm run test:e2e -- --headed    # visible browser window
npm run test:e2e -- --debug     # Playwright Inspector, step through actions
npm run test:e2e -- --list      # show discovered tests without running
npm run test:e2e -- smoke       # filter by file/test name
```

Without `E2E_EMAIL`/`E2E_PASSWORD` the test is skipped (`test.skip`), which is why the browser window can open and close instantly.

## Configuration (`playwright.config.ts`)

- `testDir: './e2e'`, chromium only.
- `baseURL: http://localhost:5102` — matches `npm run dev`.
- `webServer` runs `npm run dev` and waits for `http://localhost:5102`. `reuseExistingServer: !CI` means a dev server you already have running is reused locally.
- `timeout: 120_000` — whole-test budget. Next dev's first compile of a route can take tens of seconds.
- `actionTimeout: 35_000` and `expect.timeout: 35_000` — per step. Keep these **below** `timeout`, otherwise an action can never reach its own limit.
- `launchOptions.slowMo: 5_000` locally — pauses 5s before each action so you can watch; disabled in CI. It must live in `launchOptions` (a `LaunchOptions` field), not directly in `use`.
- `trace: 'on-first-retry'`, `screenshot: 'only-on-failure'` — artifacts land in `test-results/` (gitignored). Open a trace with `npx playwright show-trace <path>` or from `--ui`.
- CI (`CI=true`): 2 retries, `github` + `html` reporters, `forbidOnly`.

## Writing a test

Add `e2e/<name>.spec.ts`. Playwright picks it up automatically; Jest does not (its `testMatch` is `**/*.test.ts`), so `.spec.ts` never collides with the unit suite.

```ts
import { expect, test } from '@playwright/test';

test('orders page lists orders', async ({ page }) => {
  await page.goto('/orders');
  await expect(page.getByRole('table')).toBeVisible();
});
```

Guidelines for this app:

- Every app route except `/` and `/api/*` requires a session; unauthenticated visits redirect to `/login`. Sign in inside the test (as the smoke test does) or extract a `storageState` setup later if a suite grows.
- Only `/` is treated as public by `middleware.ts`. Marketing paths such as `/pricing` redirect anonymous visitors to `/login` today.
- Prefer role/label locators (`getByRole`, `getByLabel`). `CardTitle`/`CardDescription` in `components/ui/card.tsx` render `div`s, so use `getByText` for them, not `getByRole('heading')`.
- The app is mostly server components, which is exactly why these tests exist; unit tests can only render `"use client"` components.

## Troubleshooting

**Test skips / window flashes and closes** — no `E2E_EMAIL`/`E2E_PASSWORD` loaded. Check `.env.test` exists at the repo root. A skipped test still launches and closes a browser.

**`page.goto: net::ERR_ABORTED; maybe frame was detached?`** — the navigation was aborted when the test timeout fired. Usually caused by a wedged dev server. Check the port:

```bash
ss -ltnp | grep 5102
curl -sS -o /dev/null -w "%{http_code} in %{time_total}s\n" --max-time 30 http://localhost:5102/login
```

If the curl hangs with no response, the server is stuck. Kill it and let Playwright start a fresh one:

```bash
lsof -ti:5102 | xargs -r kill
npm run test:e2e
```

**First run is slow** — Next dev compiles each route on first request. Later runs reuse `.next/`, and `webServer` waits for readiness before tests start.

**Flaky in CI** — dev-mode compilation is not representative. If the suite grows, run the e2e job against `npm run build` + `npm run start` (port 5101) instead of `npm run dev`, and raise `webServer.timeout` / the test timeout accordingly.

## Manual checks

Not everything needs a test. For UI work, `npm run dev` (port 5102) and click through the flow; `npx tsc --noEmit`, `npm run lint`, and `npx next build --webpack` catch the non-browser classes of breakage.
