# S6 Player Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A global audio player: a store, one `<audio>` element, stream URLs, progress sync, the bar, the phone mini-bar and expanded view, chapters, speed, sleep timer, keyboard, Media Session and bookmarks.

**Architecture:** A Zustand store `usePlayer` holds all player state and pure actions. `AudioEngine` (inside `PlayerHost`) owns the only `<audio>` element. It reacts to store changes and writes back `position`, `duration` and `status`. Side effects (stream URLs, progress sync, sleep timer, keyboard, Media Session) are separate hooks mounted once in `PlayerHost`. UI components read the store and never touch the audio element.

**Tech Stack:** Zustand 5, TanStack Query 5, shadcn Slider, Sheet, Popover, DropdownMenu and Textarea, lucide-react, Vitest (fake timers, a stubbed `HTMLMediaElement`), Playwright.

**Spec:** `docs/superpowers/specs/frontend/shared/s6-player.md`

## Global Constraints

- Skip amounts: back **15s**, forward **30s**. Speeds: **0.75, 1, 1.25, 1.5, 1.75, 2**. Sleep options: **Off, 15, 30, 45, 60 minutes, End of chapter**.
- Progress PUT every **15s** while playing, plus on pause, seek (1s debounce), chapter change, close and `pagehide` (`keepalivePut`). `positionSec` is always `Math.floor`.
- URL refresh when `expiresAt` is within **60s**. At most **one** automatic refresh per error.
- Storage keys: `earmark.player.rate.{userId}`, `earmark.player.volume`. Every access is wrapped in try/catch.
- Bar heights are 80px (≥ md) and 64px. `--player-h` is set on `body`.
- Copy is exactly as in the spec's controls and messages tables.
- Each commit message ends with the session's Co-Authored-By line.

## Review Focus

1. **Chapters with `durationSec: 0` (LibriVox imports):** the seek bar must use the audio element's `duration`, and must not divide by zero or show `NaN`. → Task 1 test `duration falls back to media metadata`.
2. **Two tabs playing:** each tab saves its own progress, and the newest write wins on the server. That's acceptable, but a stale tab must not crash when its book becomes unavailable (404). → Task 3 test `stops syncing on BOOK_UNAVAILABLE`.
3. **Expired presigned URL mid-pause:** resume after more than 1h paused must refresh the URL and keep the position. → Task 2 test `refreshes url near expiry and restores time`.
4. **Space key in the review textarea or the bookmark note** must type a space, not toggle playback. → Task 5 test `ignores keys in text fields`.
5. **Rapid next-chapter clicks** must end on the right chapter, and only the last chapter's stream URL may be used (stale responses ignored). → Task 2 test `ignores stale stream responses`.

---

## File Structure

```
features/player/
  store.ts                      usePlayer + pure actions
  constants.ts                  SKIP_BACK=15, SKIP_FWD=30, RATES, SLEEP_OPTIONS, SYNC_MS=15000, EXPIRY_MARGIN_MS=60000
  api/use-stream-url.ts         fetchStreamUrl(chapterId) → StreamUrl
  api/use-play-book.ts          usePlayBook()
  hooks/use-progress-sync.ts
  hooks/use-sleep-timer.ts
  hooks/use-player-shortcuts.ts
  hooks/use-media-session.ts
  hooks/use-player-prefs.ts     rate/volume persistence
  components/player-host.tsx    (replaces S3 stub; mounts engine, hooks, bar, sheets)
  components/audio-engine.tsx
  components/player-bar.tsx     desktop
  components/mini-player.tsx    phone
  components/expanded-player.tsx
  components/chapters-sheet.tsx
  components/speed-menu.tsx  sleep-menu.tsx  bookmark-button.tsx  volume-control.tsx
  components/player-announcer.tsx   (polite live region)
  *.test.ts(x)
```

### Task 1: Store and pure actions

**Files:** Create `features/player/store.ts`, `constants.ts`, `store.test.ts`.

**Interfaces:**
- Produces: `usePlayer` (Zustand), with the state fields exactly as in the spec table, plus:
  - Actions: `load(book: BookDetail, start: { chapterId?: string; positionSec?: number }): void`, `setStatus(s)`, `setPosition(sec)`, `setDuration(sec)`, `play()`, `pause()`, `toggle()`, `seek(sec)`, `skip(deltaSec)`, `nextChapter()`, `prevChapter()`, `goToChapter(index, positionSec = 0)`, `onChapterEnded()`, `setRate(r: Rate)`, `stepRate(dir: 1 | -1)`, `setVolume(v)`, `toggleMute()`, `setSleep(opt: SleepOption)`, `setExpanded(b)`, `close()`.
  - Selector helpers: `currentChapter(state): ChapterPublic | null`, `effectiveDuration(state): number` (`duration > 0 ? duration : chapter.durationSec`).
- Produces: `type Rate = 0.75 | 1 | 1.25 | 1.5 | 1.75 | 2`, `type SleepOption = "off" | 15 | 30 | 45 | 60 | "chapterEnd"`.

- [ ] **Step 1: Write the failing tests:**
  - `load picks chapter by id`: a book with 3 chapters, `load(book, { chapterId: ch2.id, positionSec: 30 })` → `chapterIndex 1`, `position 30`, `status "loading"`.
  - `load unknown chapter falls back to first`.
  - `skip clamps`: `position 10`, `skip(-15)` → 0. `skip(+30)` near the end → `effectiveDuration`.
  - `next and prev bounds`: `prevChapter` at index 0 stays 0 (but seeks to 0). `nextChapter` at the last index is a no-op.
  - `prevChapter restarts current if past 3s`: `position 12` → stays on the same chapter, `position 0`. (Common player convention. Document it in a code comment.)
  - `onChapterEnded advances`. `onChapterEnded on last sets ended`.
  - `onChapterEnded with chapterEnd sleep pauses and resets sleep`.
  - `stepRate`: `1 → 1.25`, `2 → 2` (clamped), `0.75 → 0.75`.
  - `duration falls back to media metadata`: `durationSec 0` and `duration 0` → `effectiveDuration 0`, the UI shows `--:--`. Then `setDuration(1234)` → 1234.
  - `close resets`.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test features/player/store`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): player store`.

### Task 2: Audio engine and stream URLs

**Files:** Create `features/player/api/use-stream-url.ts`, `components/audio-engine.tsx`, `components/player-host.tsx` (engine only for now), `audio-engine.test.tsx`.

**Interfaces:**
- Consumes: `client`, `unwrap`, `StreamUrl`, `ApiError` (S2). `useGate` (S3). `usePlayer`.
- Produces: `fetchStreamUrl(chapterId: string): Promise<StreamUrl>`. `<AudioEngine/>` (no props). It maps stream errors to the spec's messages and calls `useGate` for `EMAIL_NOT_VERIFIED` (verify dialog) and `UNAUTHENTICATED` (signup with reason `play`).

- [ ] **Step 1: Write the failing tests** (stub `HTMLMediaElement.prototype.play`, `pause`, `load`):
  - `sets src from stream url and plays`: MSW `GET /api/chapters/c1/stream` → `ok({ url: "https://cdn/x.mp3", expiresAt: null })`. After `load` + `play`, the audio `src` is `https://cdn/x.mp3` and `play` was called.
  - `refreshes url near expiry and restores time`: `expiresAt` = now + 30s, position 100. `play()` → a second stream fetch, the new src, `currentTime === 100`.
  - `one retry on media error`: dispatch `error` twice (`MEDIA_ERR_NETWORK`) → 2 fetches total, then `status "error"`.
  - `ignores stale stream responses`: `nextChapter` twice quickly, where the first response is delayed → the final src belongs to chapter index 2.
  - `maps PREMIUM_REQUIRED to toast`: toast "This book isn't available to stream yet." and `status "error"`.
  - `EMAIL_NOT_VERIFIED opens verify dialog`: the `useGate` state is `kind "verify"`.
  - `ended event advances chapter`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement. Track a `requestId` ref to drop stale responses. Apply `rate`, `volume` and `muted` from the store to the element on change. Write `position` on `timeupdate` and `duration` on `loadedmetadata`.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): audio engine and stream urls`.

### Task 3: Progress sync

**Files:** Create `features/player/hooks/use-progress-sync.ts`, `use-progress-sync.test.tsx`. Mount it in `player-host.tsx`.

**Interfaces:**
- Consumes: `client`, `unwrap`, `keepalivePut`, `qk` (S2).
- Produces: `useProgressSync(): void`. `saveProgressNow(reason: "interval" | "pause" | "seek" | "chapter" | "close" | "pagehide"): void` (exported for `close()` wiring).

- [ ] **Step 1: Write the failing tests** (fake timers, MSW counting PUTs):
  - `puts every 15s while playing`: status playing for 31s → 2 PUTs with body `{ chapterId, positionSec }` (floored).
  - `puts on pause`: 1 PUT.
  - `seek debounced`: 3 seeks within 500ms → 1 PUT 1s after the last one.
  - `chapter change puts and invalidates`: `invalidateQueries` is called for `qk.progress.book(id)`, `qk.home` and `qk.progress.list("in_progress")`.
  - `pagehide uses keepalive`: `window.dispatchEvent(new Event("pagehide"))` → `keepalivePut` called with `/api/progress/{bookId}`.
  - `stops syncing on BOOK_UNAVAILABLE`: the first PUT gets 404 `BOOK_UNAVAILABLE` → no more PUTs after 30s and no toast.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement. Pass `meta: { toast: false }` on the mutation, because progress errors are silent.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): player progress sync`.

### Task 4: Bar, mini-bar, expanded player, chapters sheet

**Files:** Create `components/player-bar.tsx`, `mini-player.tsx`, `expanded-player.tsx`, `chapters-sheet.tsx`, `volume-control.tsx`, `player-announcer.tsx`, `player-ui.test.tsx`. Modify `player-host.tsx` (render the UI and set `--player-h`).

**Interfaces:**
- Consumes: `PlayButton`, `formatClock`, `durationValueText` (S1). `usePlayer`. `useMediaQuery` (S3).
- Produces: none for other pieces (internal).

- [ ] **Step 1: Write the failing tests:**
  - `hidden when idle`: nothing rendered, `--player-h` is `0px`.
  - `shows title, chapter line and times`: "Ch. 2 · Alexandre Dumas", `12:04`, `45:00`.
  - `controls have names`: the buttons "Back 15 seconds", "Forward 30 seconds", "Previous chapter" (disabled at index 0), "Next chapter", "Close player".
  - `seek slider valuetext`: `aria-valuetext="12 minutes 4 seconds of 45 minutes"`.
  - `chapters sheet marks current`: the current row has `aria-current="true"`. Clicking chapter 3 calls `goToChapter(2)`.
  - `announces chapter change once`: the live region text becomes "Now playing: The Plot".
  - `phone shows mini bar and expands`: with `matchMedia` false for `(min-width: 768px)`, tapping the title opens the dialog named "Player".
  - `error state`: `status "error"` → text "Couldn't play · Try again".
  - `unknown duration shows placeholder`: `effectiveDuration 0` → the times read `--:--` and the slider is disabled.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement to the spec wireframes. Remaining time in the expanded view is `−{formatClock(duration − position)}`.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): player bar and expanded player`.

### Task 5: Speed, sleep, volume prefs, keyboard, Media Session

**Files:** Create `components/speed-menu.tsx`, `sleep-menu.tsx`, `hooks/use-player-prefs.ts`, `hooks/use-sleep-timer.ts`, `hooks/use-player-shortcuts.ts`, `hooks/use-media-session.ts`, `extras.test.tsx`.

**Interfaces:**
- Consumes: `useMe` (for `userId` in the rate key).
- Produces: `usePlayerPrefs(): void`, `useSleepTimer(): { remainingMs: number | null }`, `usePlayerShortcuts(): void`, `useMediaSession(): void`.

- [ ] **Step 1: Write the failing tests:**
  - `rate persists per user`: user `u1` sets 1.5 → `localStorage["earmark.player.rate.u1"] === "1.5"`. Remount → `rate 1.5`. User `u2` → `rate 1`.
  - `storage errors ignored`: `localStorage.setItem` throws → no crash.
  - `sleep 15 pauses at time`: fake timers, set 15 → after 15 min `status "paused"` and toast "Paused by sleep timer.".
  - `sleep off cancels`.
  - `shortcuts`: Space toggles. ArrowLeft → `skip(-15)`. ArrowRight → `skip(30)`. Shift+ArrowRight → `nextChapter`. `]` → `stepRate(1)`. `[` → `stepRate(-1)`.
  - `ignores keys in text fields`: keydown Space with `target` a `textarea` → no toggle.
  - `ignores keys with dialog open`: a `[role=dialog][aria-modal=true]` in the DOM → no toggle.
  - `ignores ctrl/meta combos`: Ctrl+ArrowRight → nothing.
  - `media session wiring`: mock `navigator.mediaSession` → metadata title = chapter title, and the handlers `seekforward`, `nexttrack` and the others are registered.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement and mount the hooks in `PlayerHost`.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): player speed, sleep timer, shortcuts, media session`.

### Task 6: Bookmark button and `usePlayBook`

**Files:** Create `components/bookmark-button.tsx`, `api/use-play-book.ts`, `play-book.test.tsx`.

**Interfaces:**
- Consumes: `useRequireListener` (S3). `client`, `unwrap`, `qk`, `Bookmark`, `ProgressRow` (S2).
- Produces: `usePlayBook(): { playBook(target: BookDetail | { slug: string }, start?: { chapterId: string; positionSec: number }): Promise<void>; pending: boolean }`. P1, P3 and P4 use exactly this.

- [ ] **Step 1: Write the failing tests:**
  - `signed out play opens gate`: `/me` 401 → no `load` call and the gate is open.
  - `resumes from progress`: `/progress/b1` → `{ progress: { chapterId: "c2", positionSec: 300, completedAt: null } }` → `load(book, { chapterId: "c2", positionSec: 300 })`.
  - `completed progress restarts`: `completedAt` set → `load(book, {})`.
  - `explicit start wins`: `playBook(book, { chapterId: "c3", positionSec: 5 })` doesn't call `/progress`.
  - `same book seeks instead of reloading`.
  - `slug target fetches book`: `{ slug: "the-silent-signal" }` → `GET /books/the-silent-signal`.
  - `bookmark adds then saves note`: click "Add bookmark" → POST body `{ bookId, chapterId, positionSec }`. The popover shows "Bookmark added at 12:04". Type a note → "Save note" → PATCH `{ note: "…" }`. `qk.bookmarks(bookId)` is invalidated.
  - `note max 500`: the counter shows `500/500` and further input is blocked.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): play-book hook and bookmarks from player`.

### Task 7: End-to-end

**Files:** Create `e2e/player.spec.ts` and a test-only page `app/(main)/__test/player/page.tsx` (gated by `NEXT_PUBLIC_E2E`) with a **Play** button calling `playBook({ slug: "the-silent-signal" })`. P3 later replaces this with real flows.

- [ ] **Step 1: Write the failing tests:**
  - `listener plays and resumes`: `signInAs(E2E_USERS.listener)` → `/__test/player` → click Play → the "Pause" button is visible within 10s. Wait 16s, reload, then `GET /api/progress/{bookId}` via `page.request` has `positionSec > 0`.
  - `space toggles`: with focus on `body`, press Space → the "Play" button is visible.
  - `unverified sees verify dialog`: `E2E_USERS.unverified` → Play → heading "Verify your email to listen".
  - `mobile expanded player` (mobile project): tap the mini-bar title → the dialog "Player" is visible. axe is clean.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test:e2e player`. Expected: FAIL, then implement any glue missing.
- [ ] **Step 3:** Run again. Expected: PASS.
- [ ] **Step 4:** Commit `test(web): player e2e`.
