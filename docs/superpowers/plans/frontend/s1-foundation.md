# S1 Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Create `apps/web` with the design system's tokens, fonts, theme switching, restyled UI kit, presentational book components, format helpers, test tooling and a `/dev/design` reference page.

**Architecture:** A Next.js 16 App Router package in the pnpm/Turbo monorepo. Tokens are CSS variables in `app/globals.css`, mapped to Tailwind v4 through `@theme inline`. shadcn/ui components are generated once and restyled to the tokens. Presentational components take plain props (`BookCard` from `@audiobook/shared`) and fetch nothing.

**Tech Stack:** Next.js 16.5, React 19.3, Tailwind CSS 4.3, shadcn/ui, next-themes, lucide-react, sonner, Vitest 5 + Testing Library + jsdom, MSW 2, Playwright + @axe-core/playwright.

**Spec:** `docs/superpowers/specs/frontend/shared/s1-foundation.md` · Design system: `docs/superpowers/specs/frontend/2026-12-24-design-system.md`

## Global Constraints

- Package name `@audiobook/web`, dev server on port 3001 (`next dev -p 3001`), import alias `@/*` → `apps/web/*`.
- Only design-system tokens. No raw hex in components. Spacing values are limited to Tailwind steps 1, 2, 3, 4, 6, 8, 12, 16, 24.
- Fonts: Newsreader → `--font-serif`, Geist → `--font-sans`, both via `next/font/google` with `display: "swap"` and `subsets: ["latin"]`.
- `ThemeProvider`: `attribute="class"`, `defaultTheme="light"`, `enableSystem`, `disableTransitionOnChange`.
- Exact format outputs are in the spec's helper table.
- Tests: `pnpm --filter @audiobook/web test` (Vitest) and `pnpm --filter @audiobook/web test:e2e` (Playwright).
- Each commit message ends with the session's Co-Authored-By line.

## Review Focus

1. **Theme flash on first paint:** a reload in Dark must not flash Light. Needs `suppressHydrationWarning` on `<html>`, and the toggle must not render its icon until mounted. → Task 3 e2e `dark persists across reload without flash`.
2. **Long titles:** a 200-character title or an unbroken word must clamp to 2 lines and not widen the tile. → Task 4 test `clamps long titles`.
3. **Missing covers:** `coverUrl: null` must show the typographic cover, never a broken image. → Task 4 test `renders typographic cover when coverUrl is null`.
4. **Zero and huge durations:** `0` → `—`. `360000` (100 h) → `100 h`. No negative or NaN output. → Task 2 tests.
5. **Reduced motion:** with `prefers-reduced-motion: reduce`, the skeleton must not pulse. → Task 4 test checks that the `motion-safe:animate-pulse` class is used (not `animate-pulse`).

---

## File Structure

```
apps/web/
  package.json  next.config.ts  tsconfig.json  postcss.config.mjs  components.json
  vitest.config.ts  vitest.setup.ts  playwright.config.ts
  app/layout.tsx  app/globals.css  app/icon.svg  app/apple-icon.png
  app/dev/design/page.tsx  app/dev/design/sample-books.ts
  components/ui/*            (shadcn, restyled)
  components/theme-toggle.tsx
  components/book/{book-tile,book-row,metadata-strip,rating,play-button,status-badge}.tsx
  components/states/{empty-state,section-error}.tsx
  lib/utils.ts  lib/format.ts
  test/msw/{server.ts,envelope.ts}
  e2e/smoke.spec.ts
  lib/format.test.ts  components/book/book-tile.test.tsx
```

### Task 1: Scaffold `apps/web` in the workspace

**Files:**
- Create: `apps/web/package.json`, `next.config.ts`, `tsconfig.json`, `postcss.config.mjs`, `app/layout.tsx` (minimal), `app/page.tsx` (temporary "Earmark" text, replaced by P1)
- Modify: `README.md` (layout table: `apps/web` row → "Next.js web app (port 3001)")
- Delete: `prototype/web/`

**Interfaces:**
- Produces: workspace package `@audiobook/web` with scripts `dev` (`next dev -p 3001`), `build`, `start` (`next start -p 3001`), `typecheck` (`tsc --noEmit`), `lint`, `test` (`vitest run`), `test:e2e` (`playwright test`). Dependencies: `@audiobook/shared: workspace:*`, `@audiobook/api: workspace:*` (devDependency, types only).

- [ ] **Step 1:** Create the package. Copy `next`, `react`, `react-dom`, `tailwindcss`, `@tailwindcss/postcss` and the eslint config versions from `prototype/web/package.json`. `tsconfig.json` extends `@audiobook/tsconfig/base.json` with Next's options (`jsx: "preserve"`, `lib: ["dom","dom.iterable","ES2022"]`, `plugins: [{ name: "next" }]`, `paths: { "@/*": ["./*"] }`, `types: ["node"]`). `next.config.ts`: `transpilePackages: ["@audiobook/shared"]`, and `images.remotePatterns` built from `NEXT_PUBLIC_COVER_HOST` (protocol + host parsed from the URL; default `http://localhost:8333`, the SeaweedFS S3 port in `docker-compose.yml`).
- [ ] **Step 2:** `rm -rf prototype/web`, then `pnpm install`.
- [ ] **Step 3:** Run `pnpm --filter @audiobook/web build`. Expected: build succeeds. Then run `pnpm typecheck` at the root. Expected: all packages pass.
- [ ] **Step 4:** Commit `feat(web): scaffold apps/web next.js package`.

### Task 2: Format helpers (TDD)

**Files:** Create `apps/web/lib/format.ts`, `apps/web/lib/format.test.ts`, `apps/web/vitest.config.ts` (`environment: "jsdom"`, `setupFiles: ["./vitest.setup.ts"]`, alias `@` → root), `apps/web/vitest.setup.ts` (imports `@testing-library/jest-dom/vitest`, and starts, resets and closes the MSW `server` from `test/msw/server.ts`), `test/msw/server.ts`, `test/msw/envelope.ts`.

**Interfaces:**
- Produces: `formatDuration(sec: number): string`, `formatClock(sec: number): string`, `formatCount(n: number): string`, `formatRating(avg: number): string`, `durationValueText(posSec: number, totalSec: number): string`.
- Produces (test helpers): `server` (msw `setupServer()`), `ok<T>(data: T, status = 200)` returning an `HttpResponse.json({ statusCode: status, data, message: "Request successful", success: true }, { status })`, and `fail(status: number, message: string, code?: string)` returning `HttpResponse.json({ statusCode: status, data: null, success: false, message, errors: [], code }, { status })`. `API = "http://localhost:3000/api"`.

- [ ] **Step 1: Write the failing tests** in `lib/format.test.ts`:
```ts
expect(formatDuration(0)).toBe("—");
expect(formatDuration(59)).toBe("1 min");
expect(formatDuration(2700)).toBe("45 min");
expect(formatDuration(3600)).toBe("1 h");
expect(formatDuration(75720)).toBe("21 h 2 min");
expect(formatDuration(360000)).toBe("100 h");
expect(formatDuration(-5)).toBe("—");
expect(formatDuration(Number.NaN)).toBe("—");
expect(formatClock(0)).toBe("0:00");
expect(formatClock(724)).toBe("12:04");
expect(formatClock(3765)).toBe("1:02:45");
expect(formatClock(-1)).toBe("0:00");
expect(formatCount(1204)).toBe("1,204");
expect(formatRating(4.666)).toBe("4.7");
expect(formatRating(4)).toBe("4.0");
expect(durationValueText(724, 2700)).toBe("12 minutes 4 seconds of 45 minutes");
expect(durationValueText(60, 60)).toBe("1 minute of 1 minute");
```
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test lib/format`. Expected: FAIL (module not found).
- [ ] **Step 3:** Implement. `formatDuration` rounds seconds up to whole minutes when the total is under 1 h, and otherwise floors the minutes. Omit "0 min" (`3600` → `1 h`). `formatCount` uses `Intl.NumberFormat("en-US")`. `durationValueText` omits zero parts and uses singular units for 1.
- [ ] **Step 4:** Run the tests again. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): format helpers and vitest/msw setup`.

### Task 3: Tokens, fonts, theme provider and toggle

**Files:** Create `app/globals.css`, `components/theme-toggle.tsx`, `app/icon.svg`, `app/apple-icon.png`, `components.json` (shadcn init). Modify `app/layout.tsx`. Create `playwright.config.ts` (`webServer: { command: "pnpm dev", port: 3001, reuseExistingServer: true }`, projects `chromium` at 1280×800 and `mobile` with `devices["Pixel 7"]`) and `e2e/smoke.spec.ts`.

**Interfaces:**
- Produces: Tailwind utilities for every token, e.g. `bg-background`, `bg-card`, `bg-muted`, `text-foreground`, `text-muted-foreground`, `text-subtle-foreground`, `bg-primary`, `hover:bg-primary-hover`, `text-primary-foreground`, `bg-accent`, `text-accent-foreground`, `text-destructive`, `text-warning`, `border-border`, `border-input`, `ring-ring`, `font-serif`, `font-sans`. Radius utilities: `rounded-sm` (4px), `rounded-md` (8px), `rounded-lg` (12px). Type utilities defined with `@utility` in `globals.css`: `text-display`, `text-h1`, `text-h2`, `text-h3`, `text-body-lg`, `text-label`, `text-caption`, each with the design system §3 size, line height, family and weight, plus the phone sizes below `md`. Motion: `--ease-standard: cubic-bezier(0.2,0,0,1)`, durations `--duration-fast: 120ms`, `--duration-base: 200ms`, `--duration-slow: 320ms`, all zeroed under `prefers-reduced-motion: reduce`.
- Produces: `<ThemeToggle />`.
- Produces: `app/layout.tsx` renders `<html lang="en" suppressHydrationWarning className={`${serif.variable} ${sans.variable}`}>`, a body with `bg-background text-foreground font-sans antialiased`, `<a href="#main" className="sr-only focus:not-sr-only …">Skip to content</a>`, `<ThemeProvider>` and `<Toaster position="bottom-center" />` (sonner). `metadata = { title: { default: "Earmark", template: "%s · Earmark" }, description: "Audiobooks, free to stream." }`.

- [ ] **Step 1: Write the failing e2e test** `e2e/smoke.spec.ts`:
  - `test("dark persists across reload without flash")`: go to `/dev/design`, open the Theme menu, choose **Dark**, and expect `html` to have class `dark`. Then reload, and immediately after `domcontentloaded` expect `html` to have class `dark`.
  - `test("system follows OS")`: `page.emulateMedia({ colorScheme: "dark" })`, choose **System**, expect class `dark`.
  - `test("no axe violations")`: run AxeBuilder in both themes and expect `violations` to equal `[]`.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test:e2e`. Expected: FAIL (no `/dev/design`). Add a stub `app/dev/design/page.tsx` that renders only `<h1>Design reference</h1>` and `<ThemeToggle />`, so the theme tests can run in this task.
- [ ] **Step 3:** Run `pnpm dlx shadcn@latest init` (Tailwind v4, base colour neutral, CSS variables on). Replace its generated colour block in `globals.css` with the exact light and dark hex values from design system §2. Keep shadcn's variable names and add `--primary-hover`, `--subtle-foreground` and `--warning`. Add the `@theme inline` mappings, the radius tokens (`--radius: 8px`, `--radius-sm: 4px`, `--radius-lg: 12px`), the type `@utility` rules and the motion variables.
- [ ] **Step 4:** Write the `ThemeToggle` and the layout, then the icons. `icon.svg` is a 32×32 `--primary` (#1F6F5C) square with 4px radius and a white Newsreader-like serif "E" (use a `<text>` with `font-family="Georgia, serif"` so it renders without the web font). `apple-icon.png` is the same at 180px.
- [ ] **Step 5:** Run the e2e tests. Expected: PASS.
- [ ] **Step 6:** Commit `feat(web): design tokens, fonts, theme toggle`.

### Task 4: UI kit and presentational book components

**Files:**
- Create via `pnpm dlx shadcn@latest add button input label textarea select checkbox switch tabs dialog sheet dropdown-menu popover slider tooltip skeleton badge table sonner avatar separator scroll-area form`, then restyle each to design system §8.
- Create: `components/book/*.tsx`, `components/states/*.tsx`, `components/book/book-tile.test.tsx`.

**Interfaces:**
- Produces: `Button` with `variant: "primary" | "secondary" | "ghost" | "link" | "destructive"` (rename shadcn's `default` to `primary`, `outline` to `secondary`), `size: "sm" | "md" | "lg" | "icon-sm" | "icon-md" | "icon-lg"`, `loading?: boolean`.
- Produces: the components with the exact props listed in the spec's component table.

- [ ] **Step 1: Write the failing tests** in `book-tile.test.tsx` (render with a `BookCard` fixture):
  - `renders title, author and link to /books/{slug}`: `getByRole("link", { name: /Moby-Dick/ })` has `href="/books/moby-dick"`.
  - `renders typographic cover when coverUrl is null`: there is no `img`, and the serif title text is inside the cover box (`data-testid="cover-fallback"`).
  - `clamps long titles`: a title of 200 × "a". The title element has class `line-clamp-2` and `break-words`.
  - `shows progress bar when progress given`: `getByRole("progressbar")` has `aria-valuenow="40"` for `progress={0.4}`.
  - `play button is outside the link and calls onPlay`: click `getByRole("button", { name: "Play Moby-Dick" })`, expect `onPlay` called once, and expect the button not to be a descendant of the link.
  - `skeleton uses motion-safe pulse`: `BookTileSkeleton`'s first child has class `motion-safe:animate-pulse`.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test components/book`. Expected: FAIL.
- [ ] **Step 3:** Implement the components to design system §8.3–§8.11. `BookTile` uses `next/image` with `fill` and `sizes="(min-width:1024px) 176px, (min-width:768px) 152px, 128px"`. `BookRow` adds prev/next ghost icon buttons (`aria-label` **Scroll left** / **Scroll right**). They show only when `scrollWidth > clientWidth`, are measured with a `ResizeObserver`, and are visible only under `pointer: fine`.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): ui kit and book components`.

### Task 5: `/dev/design` reference page

**Files:** Modify `app/dev/design/page.tsx`. Create `app/dev/design/sample-books.ts`.

**Interfaces:**
- Consumes: everything from Tasks 2–4.

- [ ] **Step 1:** Build the page section by section, following the spec wireframe. Call `notFound()` when `process.env.NODE_ENV === "production"`.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test:e2e`. Expected: PASS (axe is clean in both themes).
- [ ] **Step 3:** Manual check: compare `/dev/design` at 1440, 768 and 390 px against the wireframe. At 390 there is no horizontal scroll. Tab through the page and check that every control shows the focus ring.
- [ ] **Step 4:** Run `pnpm typecheck && pnpm build` at the root. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): design reference page`.
