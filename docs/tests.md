# Tests (Jest)

This is the entry point for the Jest suite: unit, component, and API-route tests.
End-to-end tests drive a real browser and are documented separately in
[`e2e.md`](./e2e.md) — read that one before touching `e2e/`.

If you are new to the repo, the short version is:

```bash
pnpm test                         # run everything
pnpm test components/audiences    # run files whose path matches
pnpm test --watch                 # re-run on save
pnpm test --coverage              # text table + coverage/lcov-report/
```

A test is only "done" when `npx tsc --noEmit` and the ESLint run are also clean
(see [Before you call it done](#before-you-call-it-done)).

---

## How the suite is wired

Everything lives in `jest.config.ts` and `jest.setup.ts`:

| Setting | Value | Why it matters |
|---------|-------|----------------|
| `preset` | `ts-jest` | TypeScript is compiled on the fly; no separate build step. |
| `testEnvironment` | `node` | API-route tests run in plain Node. |
| `@jest-environment jsdom` docblock | per file | Flips a single file to a fake browser. Every `*.test.tsx` that renders React needs it. |
| `setupFiles` | `jest.setup.ts` | Loads `.env.test` once per suite (dotenv). |
| `moduleNameMapper` | `^@/(.*)$` → `<rootDir>/$1` | `@/…` imports resolve the same as in the app. |
| `testMatch` | `**/*.test.{ts,tsx}` | Playwright's `*.spec.ts` files are ignored, so the two suites never collide. |
| Ignored | `.next`, `.open-next`, `.wrangler`, `node_modules` | Build output is never collected. |

Two consequences worth internalising:

1. **A component test must start with the jsdom docblock.** Without it, `document`
   does not exist and the render fails.
2. **Nothing is started.** No dev server, no port, no browser, no real database.
   Every test imports its subject as a normal module and mocks everything around it.

---

## Current coverage

Eleven files today. Add a row when you add a file.

| File | Env | Boundary mocked | What it locks in |
|------|-----|-----------------|------------------|
| `app/(app)/api/orders/route.test.ts` | node | Supabase client, `getBusinessFromUser`, `SupabaseOrderRepository` | 401 without a session; 200 scoped to the logged-in `business.id` (`getAll(businessId, period)`); missing/unknown period falls back to `all`; 500 when the repository throws. |
| `app/(app)/api/analytics/profitability/route.test.ts` | node | Supabase client, `getBusinessFromUser`, `SupabaseExpenseRepository` (real `getErrorMessage`) | The 500 `details` field carries the message for a thrown `Error`, a string, a plain object, and a Supabase query error. |
| `components/assign-to-audience-dialog-content.test.tsx` | jsdom | `getAudiences`, `getContactAudiences`, `updateContactAudiences`, `next/navigation` | The submit diff: unchecked membership → `remove`, newly checked → `add`; no changes → empty update; `onSubmitSuccess` fires. |
| `components/audiences/audiences-table.test.tsx` | jsdom | `next/navigation` (`useRouter().push`) | Renders name/description/date, row click navigates to `/audiences/members/:id`, delete menu calls `onDeleteClick` without navigating, select-all/single selection emit the right `onSelectionChange` payload, column flags hide sections. |
| `components/chat/recent-chats.test.tsx` | jsdom | `ChatItem`, `next/navigation`, `useIsMobile`, `PageHeader` (real contact store) | The row handed to `ChatItem` after merging the contact store: missing contact still yields a row with no `IContact` fields, loaded contact is fully populated, hidden contacts disappear, `last_message_time` is a string. |
| `components/chat/hide-contact-diaog.test.tsx` | jsdom | `fetch` | `GET /api/contacts/:id/hide` on open; hide vs unhide copy; `POST`/`DELETE` toggle; success closes and notifies; failure logs and leaves callbacks untouched. |
| `components/chat/chat-ai-suggestions.test.tsx` | jsdom | `useSuggestionFetcher` | Header always renders; collapsed by default; text vs form click routing (`onSuggestionClick` vs `onSuggestionAction`); expand persisted to `localStorage`; reload disabled rules and auto-expand; skeleton/token-stats states. |
| `components/forms/create-order-form.test.tsx` | jsdom | child `OrderForm`, `fetch`, `sonner`, Supabase client, product/contact stores, `next/navigation` | Contact load (provided vs `/api/contacts?pageSize=100`), product load only when the store is empty, active-only filtering, the `POST /api/orders/create` payload + derived `total_amount`, success toast + `/orders` action, Supabase stock decrement, and both failure paths. |
| `components/home/orders-pie-chart.test.tsx` | jsdom | none — real Recharts, with `ResizeObserver`/`getBoundingClientRect` stubbed and fake timers | Card title, one label per product with its count, one bar per row, `Number(count)` coercion, empty data renders no bars. |
| `components/templates/template-list.test.tsx` | jsdom | child `TemplateComposer`, `fetch`, `PageHeader`, product store (real `renderTemplate`) | Header/rows/date, empty state, product fetch only when store empty, create (`POST` + prepend), edit (`PUT` + replace with composer prefilled), delete (`DELETE` + row removal), preview dialog with `{products}` rendered vs raw, and both failure paths. |
| `components/templates/template-composer.test.tsx` | jsdom | product store (real `renderTemplate`) | New vs edit title and prefill, product fetch only when open with an empty store, placeholder/raw/`{products}` preview and no-active-products fallback, caret insertion of `{products}`, save disabled on blank/whitespace and trimmed `onSave`, cancel closes. |

---

## Two kinds of test

### API route tests (node)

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

- Mock the transport, not the subject: `fetch`, a domain API module
  (`getAudiences`), a hook (`useSuggestionFetcher`), `next/navigation`, stores,
  or the Supabase client.
- If a child is huge and irrelevant, mock the child and capture its props
  (`create-order-form.test.tsx` does this with `OrderForm`).
- Assert payloads and callbacks, not styles.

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

---

## Tools this repo actually has

`@testing-library/react` and `@testing-library/dom` are installed. **`jest-dom`
and `user-event` are not.** That changes the vocabulary:

| Instead of | Use |
|------------|-----|
| `expect(el).toBeInTheDocument()` | `expect(screen.getByText("…")).toBeTruthy()` |
| `toBeEmptyDOMElement()` | `expect(container.innerHTML).toBe("")` |
| `toBeDisabled()` | `expect((el as HTMLButtonElement).disabled).toBe(true)` |
| `toHaveAttribute("data-state", "checked")` | `expect(el.getAttribute("data-state")).toBe("checked")` |
| `userEvent.click` / typing | `fireEvent.click` / `fireEvent.change` / `fireEvent.input` |
| `userEvent.type(el, "abc")` | `fireEvent.change(el, { target: { value: "abc" } })` |

Adding `jest-dom`/`user-event` is a dependency change — do it deliberately, not
as part of an unrelated task.

---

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

---

## Coverage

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

## Before you call it done

Run the same checks CI would, in this order:

```bash
npx jest <path-to-your-file>   # or: pnpm test <pattern>
npx tsc --noEmit               # ESLint can pass while types fail
npx eslint <path-to-your-file> # or: pnpm run lint
```

`pnpm run lint` lints the whole tree (ESLint does not read `.gitignore`), so if it
suddenly reports thousands of problems a build directory is missing from
`globalIgnores` — fix the config, not the code.

---

## Choosing the test type

| You changed… | Cheapest honest test |
|--------------|----------------------|
| A repository/route's data logic or error handling | API-route test (node) |
| A client component's props, callbacks, state, or rendered output | Component test (jsdom) |
| A server component, auth/middleware, redirects, or a full page flow | Playwright e2e — see [`e2e.md`](./e2e.md) |
| Nothing behavioural (rename, formatting, `let`→`const`) | Typecheck + lint; record/replay an e2e baseline if output must be proven identical |

Do not duplicate an e2e test as a component test or vice versa. Unit tests pin
the contract of a small unit; e2e tests prove the wired app still works.

---

## Adding to this document

When you add a test file, add a row to [Current coverage](#current-coverage)
and, if you hit a new jsdom limitation, a short note in
[Common jsdom pitfalls](#common-jsdom-pitfalls-these-have-bitten-this-repo).
