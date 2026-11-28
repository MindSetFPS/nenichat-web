# AGENTS.md - Nenichat Web Development Guidelines

This file contains essential information for agentic coding agents working on this Next.js 16 application.

## Development Commands

### Core Commands
- `npm run dev` - Start development server on port 5102 with webpack
- `npm run build` - Build for production with OpenNext Cloudflare integration
- `npm run start` - Start production server on port 5101
- `npm run lint` - Run ESLint checks
- `npm run test` - Run Jest test suite
- `npm run preview` - Preview Cloudflare build locally

### Cloudflare Commands
- `npm run deploy` - Build and deploy to Cloudflare Workers
- `npm run cf-typegen` - Generate Cloudflare environment types

### Running Single Tests
```bash
# Run specific test file (use -- to pass arguments to Jest)
npm test -- --testPathPattern=ProductRepository

# Run tests in watch mode
npm test -- --watch

# Run tests with coverage
npm test -- --coverage

# Run specific test name
npm test -- --testNamePattern="should return all products"
```

## Project Structure

### Core Directories
- `app/` - Next.js App Router pages and API routes
- `components/` - React components organized by feature
- `lib/` - Utility functions and shared logic
- `hooks/` - Custom React hooks
- `stores/` - Zustand stores
- `dto/` - Local wire-format types (webhook payloads, acks)
- `styles/` - Global styles and Tailwind configuration
- `@nenichat/domain` (in `node_modules`) - Domain models, repository interfaces and Supabase implementations

### Key Files
- `tsconfig.json` - TypeScript configuration with strict mode enabled
- `jest.config.ts` - Jest configuration (`ts-jest`, node environment; component tests opt into jsdom via a `@jest-environment jsdom` docblock)
- `jest.setup.ts` - Loads `.env.test` before each Jest suite
- `eslint.config.mjs` - ESLint with Next.js core-web-vitals + React Compiler rules
- `lib/utils.ts` - `cn()`, `formatCurrency()`, `getProductImageUrl()`, `getErrorMessage()`

## Code Style Guidelines

### Imports
- Use absolute imports with `@/` prefix for all internal modules
- Third-party imports first, then internal imports, then type imports
- Sort imports alphabetically within each group

```typescript
// Third-party
import { useEffect, useState } from "react";
import { NextRequest, NextResponse } from 'next/server';

// Internal
import { Button } from "@/components/ui/button";
import { requireAuth } from "@/lib/auth";

// Types
import type { IMessageAck } from "@/dto/IMessageAck";
import type { IOrder } from "@nenichat/domain/Orders/domain/IOrder";
```

### TypeScript & Types
- Always use TypeScript strict mode
- Define interfaces for all data structures
- Use `type` for utility types, `interface` for object shapes
- Prefer explicit return types for functions

```typescript
interface DataTableProps<TData, TValue> {
    columns: ColumnDef<TData, TValue>[]
    data: TData[],
    filterMode?: "column" | "global"
}

export function formatCurrency(
  amount: number,
  currency: string = 'USD',
  locale: string = 'en-US'
): string {
    // implementation
}
```

### Component Structure
- Use functional components with React hooks
- Client components start with `"use client"` directive
- Server components are async by default when needed
- Props interfaces defined above components

```typescript
"use client"

interface ButtonProps {
    variant?: "default" | "destructive" | "outline"
    size?: "default" | "sm" | "lg"
    children: React.ReactNode
}

export function Button({ variant = "default", size = "default", children }: ButtonProps) {
    return <button className={cn(buttonVariants({ variant, size }))}>{children}</button>
}
```

### Naming Conventions
- Components: PascalCase (e.g., `DataTable`, `ProductForm`)
- Functions: camelCase (e.g., `formatCurrency`, `requireAuth`)
- Variables: camelCase with descriptive names
- Constants: UPPER_SNAKE_CASE for global constants
- Files: kebab-case

```typescript
// Constants
const DEFAULT_PAGE_SIZE = 10;

// Functions
export function getProductImageUrl(path: string): string {
    return path;
}

// Components
export function ProductTable({ products }: ProductTableProps) {
    // implementation
}
```

## You Might Not Need an Effect

Effects are an **escape hatch** from React. They let you synchronize with external systems. If there is no external system involved, you shouldn't need an Effect.

## Quick Reference

| Situation | DON'T | DO |
|-----------|-------|-----|
| Derived state from props/state | `useState` + `useEffect` | Calculate during render |
| Expensive calculations | `useEffect` to cache | `useMemo` |
| Reset state on prop change | `useEffect` with `setState` | `key` prop |
| User event responses | `useEffect` watching state | Event handler directly |
| Notify parent of changes | `useEffect` calling `onChange` | Call in event handler |
| Fetch data | `useEffect` without cleanup | `useEffect` with cleanup OR framework |

## When You DO Need Effects

- Synchronizing with **external systems** (non-React widgets, browser APIs)
- **Subscriptions** to external stores (use `useSyncExternalStore` when possible)
- **Analytics/logging** that runs because component displayed
- **Data fetching** with proper cleanup (or use framework's built-in mechanism)

## When You DON'T Need Effects

1. **Transforming data for rendering** - Calculate at top level, re-runs automatically
2. **Handling user events** - Use event handlers, you know exactly what happened
3. **Deriving state** - Just compute it: `const fullName = firstName + ' ' + lastName`
4. **Chaining state updates** - Calculate all next state in the event handler

## Decision Tree

```
Need to respond to something?
├── User interaction (click, submit, drag)?
│   └── Use EVENT HANDLER
├── Component appeared on screen?
│   └── Use EFFECT (external sync, analytics)
├── Props/state changed and need derived value?
│   └── CALCULATE DURING RENDER
│       └── Expensive? Use useMemo
└── Need to reset state when prop changes?
    └── Use KEY PROP on component
```

### Error Handling
- Use try-catch blocks for async operations
- Return proper HTTP status codes in API routes
- Log errors with console.error for debugging
- Extract the message with `getErrorMessage(error)` — never `catch (error: any)` + `error.message`
- Use proper error boundaries in React components

```typescript
import { getErrorMessage } from "@/lib/utils";

export async function POST(request: NextRequest) {
    try {
        const { phone, message } = await request.json();

        if (!phone || !message) {
            return NextResponse.json({ error: 'Missing phone or message' }, { status: 400 });
        }

        await SendMessage(phone, message);
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Error in send message API:', error);
        return NextResponse.json(
            { error: 'Failed to send message', details: getErrorMessage(error) },
            { status: 500 }
        );
    }
}
```

### Styling Guidelines
- Use Tailwind CSS classes for all styling
- Leverage `cn()` utility from `@/lib/utils` for conditional classes
- Use CSS variables for colors and spacing defined in `styles/globals.css`
- Apply responsive design with mobile-first approach

```typescript
import { cn } from "@/lib/utils"

export function Button({ className, variant, size, ...props }) {
    return (
        <button
            className={cn(
                "inline-flex items-center justify-center rounded-md text-sm font-medium",
                buttonVariants({ variant, size }),
                className
            )}
            {...props}
        />
    )
}
```

### Testing Patterns
`npm test` runs Jest (`ts-jest`, `node` environment by default). Tests live beside their source as `*.test.ts(x)` under `app/` and `components/`; `.test.tsx` files opt into jsdom with a `@jest-environment jsdom` docblock, and `jest.setup.ts` loads `.env.test`. Keep tests small and focused (see Common Mistakes #9):

- One test that mocks the boundary and asserts the payload beats an exhaustive suite
- Write descriptive descriptions using `describe` and `it`
- Mock external dependencies when testing in isolation

```typescript
describe('getErrorMessage', () => {
    it('returns the message of an Error', () => {
        expect(getErrorMessage(new Error('boom'))).toBe('boom');
    });
});
```

### API Route Patterns
- Export named HTTP methods (GET, POST, PUT, DELETE)
- Use TypeScript for request/response types
- Validate input data before processing
- Return JSON responses with appropriate status codes
- Handle authentication with `getBusinessFromUser(supabase)` in API routes and `requireAuth()` in server components/layouts

### Database Patterns
- Use repository pattern for data access
- Keep queries in repository classes, not in API routes
- Use parameterized queries to prevent SQL injection
- Handle null values appropriately in TypeScript

### UI Component Guidelines
- Use Radix UI primitives for accessibility
- Implement variants using `class-variance-authority` (cva)
- Support dark mode through CSS variables
- Use forwardRef for components that need ref forwarding
- Include proper TypeScript props with `React.ComponentProps`

## Common Mistakes (read before editing)

These are the failures that actually happen in this repo. Each one has burned a session already.

### 1. `npm run lint` lints everything ESLint can see — build output included
`"lint": "eslint"` with no path lints the whole tree, and ESLint does **not** read `.gitignore`. Any build/cache directory that isn't listed in `eslint.config.mjs` → `globalIgnores` gets linted. The current config ignores these:

```js
globalIgnores([
  ".next/**", "out/**", "build/**", "next-env.d.ts",
  ".open-next/**", ".wrangler/**", "cloudflare-env.d.ts", "data/**",
])
```

**Known gap:** `coverage/**` is *not* ignored, so `coverage/lcov-report/*.js` is linted today (it produces a stray "Unused eslint-disable directive" warning). Add it when touching the lint config. If lint suddenly reports tens of thousands of problems, a build directory is missing from `globalIgnores` — fix the config, not the code. Current baseline: warnings only, 0 errors.

### 2. There are two lockfiles; `package-lock.json` is the one that matters
`package-lock.json` is tracked and `Dockerfile` falls through to `npm ci` (no `yarn.lock` exists). `pnpm-lock.yaml` also exists but is **untracked**, while `pnpm-workspace.yaml` **is tracked** (added in `24960a7`). Adding deps with the wrong manager leaves `npm ci` failing with `Missing:`/`Invalid:` errors. Use **npm**, and after changing `package.json` run `npm install` so the lock root stays in sync:

```bash
npm ci --dry-run   # must exit 0 before you claim the install is fixed
npm ls --depth=0    # must exit 0
```

### 3. `tsc --noEmit` is the ground truth for types, not the lint output
ESLint can pass while TypeScript fails. Both must be clean before finishing:

```bash
npx tsc --noEmit && npm run lint && npx next build --webpack
```

Note `NODE_ENV=production` in a shell causes `npm ci` to skip devDependencies — that is why lint appeared healthy in one terminal and broken in another.

### 4. `catch (error: any)` is banned — use `getErrorMessage()`
Roughly 40 catch blocks once used `error: any` and then `error.message`; all have since been converted, and the pattern stays banned. Use a bare `catch (error)` plus the helper:

```typescript
} catch (error) {
  console.error("Error fetching audiences:", error);
  return NextResponse.json(
    { message: "Error fetching audiences", details: getErrorMessage(error) },
    { status: 500 }
  );
}
```

`getErrorMessage` lives in `lib/utils.ts`. Use `error instanceof Error` for branch logic, and `(error as NodeJS.ErrnoException).code` for file-system errors. Never widen a prop to `any` to silence a mismatch — that rule is `error`, and `tsc` still catches what ESLint does not.

### 5. Type domain data with `@nenichat/domain`, do not re-declare it
Repository methods already return precise types (`getAll(): Promise<IOrder[]>`, `list(): Promise<IChat[]>`, `getHiddenContacts(): Promise<IContact[]>`). The common bug is `const orders: any[] = await repo.getAll(...)` when the return is already typed. Import the type instead:

```typescript
import type { IOrder } from "@nenichat/domain/Orders/domain/IOrder";
import type { IChat } from "@nenichat/domain/Chats/domain/IChat";
```

Prefer deriving from the source of truth over hand-written shapes: `Awaited<ReturnType<typeof myServerAction>>[number]` beats a duplicated interface that drifts.

### 6. React Compiler rules are `error`, and they are not stylistic
`eslint-config-next` 16 enables the React Compiler lint rules at `error` severity. These are real behavior bugs, not style:

| Rule | Trigger | Fix |
|------|---------|-----|
| `react-hooks/set-state-in-effect` | `useEffect` calling `setState` to mirror props/localStorage | Derive during render; use a lazy `useState` initializer; use `useSyncExternalStore` for browser stores; use `key` to reset on prop change |
| `react-hooks/purity` | `Math.random()` / `Date.now()` during render | Hoist outside render, or derive a stable value from `useId()` |
| `react-hooks/immutability` | Mutating a module-level object in the component body | `reduce`/`map` into a local value |
| `react-hooks/static-components` | `motion.create()` / component factory during render | Define components at module scope |
| `react-hooks/preserve-manual-memoization` | `useCallback` whose inferred deps differ from the array | Match the dependency array to the real deps (the warning names the missing one) |

The "You Might Not Need an Effect" section above is the same discipline spelled out in full — read it before reaching for an effect.

### 7. Never lint or commit local state
`data/` holds local SQLite files (`chatstorage.db`, `whatsapp.db`) and is gitignored — keep it in the ESLint ignores. `.env` is gitignored and must **not** be read to answer configuration questions — trace the code path (where a value is constructed/consumed) instead. Only `.env.example` documents the variable names.

### 8. Cloudflare/Next build conventions
- `next.config.ts` uses `output: "standalone"` with OpenNext; `npm run build` is `next build --webpack && opennextjs-cloudflare build --skipNextBuild`.
- `next build --webpack` alone is the fast check that your code compiles; run it before saying a refactor is done.
- Tailwind v4 is PostCSS-only (`postcss.config.mjs` → `@tailwindcss/postcss`). There is no `tailwind.config.*`; theme lives in `styles/globals.css` as CSS variables.
- `middleware.ts` is deprecated in Next 16 (rename to `proxy.ts`), so build output may warn about it. Do not "fix" it mid-task unless asked.

### 9. Tests exist, but they are thin
`jest.config.ts` is valid and a few focused tests exist under `app/**/route.test.ts` and `components/*.test.tsx`; `npm test` passes today. These cover narrow slices (route payloads, one dialog's diff logic) — do not report the small suite as a regression, and do not scaffold a broad test suite unless asked. If a task needs a test, write one focused test that mocks the boundary and asserts the payload.

### 10. `BUGS.md` is a real tracker — document, do not silently fix
Newly discovered defects go into `BUGS.md` in the existing table shape (ID, P1–P3, status, symptom, repro steps, expected, actual, cause, offending file). Only fix what the task asks for; unrelated bugs found along the way get logged. Several rows are already fixed or stale — check the file before re-reporting.

## Key Dependencies & Patterns

### Authentication
- Supabase SSR for server-side authentication
- `requireAuth()` for server components/layouts; `getBusinessFromUser(supabase)` for API routes (the tenant boundary — always scope queries by `business.id`)
- Server and client Supabase clients in `lib/supabase/`

### State Management
- Zustand for global state management
- React hooks for local component state
- URL params for route-specific state

### Form Handling
- Server actions for form submissions
- Client-side validation when needed
- Proper error display and loading states

### Development Notes
- This is a Next.js 16 application with App Router
- Uses OpenNext for Cloudflare deployment
- Tailwind CSS v4 (PostCSS only — no `tailwind.config.*`; theme lives in `styles/globals.css`)
- TypeScript strict mode enabled
- ESLint with Next.js core-web-vitals + React Compiler rules (`error` severity)
- Copy `.env.example` to `.env` for local development
- Database queries use parameterized queries to prevent SQL injection

### Environment Variables
- Copy `.env.example` → `.env` for local development (`.env` is gitignored)
- Never read `.env` or commit any file containing secrets; `.env.example` documents the variable names
- Typical groups: Supabase (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`), Postgres (`DB_*`), GoWapp gateway (`NEXT_PUBLIC_GOWAPP_HOST_URL`, `GOWAPP_USER`, `GOWAPP_PASSWORD`), LLM (`LLM_BASE_URL`, `LLM_API_KEY`), and Dokploy (`DOKPLOY_*`)