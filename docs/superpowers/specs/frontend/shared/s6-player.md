# S6 Player

**Piece id:** S6 · **Needs:** S3 · **Used by:** P1 (resume tiles), P3 (Play, chapters, bookmarks), P4 (resume)
**Read with:**
- [S2](s2-api-auth.md): `client`, `unwrap`, `keepalivePut`, `qk`, `useMe`
- [S3](s3-layout.md): `PlayerHost` stub to replace, `useRequireListener`
- [Platform spec](../../2026-12-22-audiobook-platform-design.md) §9: player bar, bookmarks

## Purpose and audience

The player plays a book's chapters in order and stays on screen across pages. It remembers where the listener stopped on any device, and gives the controls the spec lists: play/pause, skip −15/+30s, previous/next chapter, seek, speed 0.75–2.0×, sleep timer, volume, bookmarks, keyboard shortcuts and OS media keys.

**Audience:** signed-in, email-verified listeners. The player never opens for anyone else, because S3's gate stops them first.

## Wireframes

**Desktop bar (≥ md), fixed to the bottom, 80px, `--card`, top rule `--border`**
```
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│ ┌──┐ The Count of Monte Cristo     ↺15  ⏮  ( ▶ )  ⏭  30↻      1.0×  ☾  🔖  🔊━━  ☰  ⌃  × │
│ └──┘ Ch. 4 · Alexandre Dumas      0:12:04 ━━━━━━●──────────── 0:45:00                    │
└──────────────────────────────────────────────────────────────────────────────────────────┘
 left (min 240px, takes the spare width): 48px cover · title (small 500, 1 line) · "Ch. {n} · {author}" (caption, muted)
 centre (max 560px, shrinks first): control row (icon-md buttons, PlayButton md 40px) over the seek row (clock caption · Slider · clock caption)
 right (as wide as its controls): speed · sleep (both ≥ lg) · bookmark · volume (mute + 96px slider, ≥ xl) · chapters · expand · close
```
Controls never overlap or leave the bar from 768px up. The tools a narrower bar leaves out are in the expanded player.

**Phone mini-bar (< md), 64px**
```
┌───────────────────────────────────────────┐
│━━━━━━━━━━━━●─────────────────────────────│ ← 2px progress line (chapter), not interactive
│ ┌──┐ The Count of Monte Cristo     ( ▶ ) │
│ └──┘ Ch. 4 · Alexandre Dumas        40px │
└───────────────────────────────────────────┘
 tapping anywhere except the play button opens the expanded player
```

> **Superseded by [the 2026-12-24 hero, player and covers design](../2026-12-24-hero-player-covers-design.md):** the player fills the screen on phones and desktop, not a 420px sheet, on the colour of the cover. From `md` the cover is on the left and the controls on the right. The cover is up to 352px wide on phones and 420px on desktop, with a 12px radius. The play button is 64px. Chapters is a full-width button under the tools; it names the current chapter, so the separate chapter line is gone. Volume shows from `md`, in the same full-screen player.

**Expanded player** (full-height bottom Sheet on phone; on desktop, a right Sheet 420px wide opened by ⌃)
```
┌───────────────────────────────────┐
│ ⌄                      Chapters  ×│  × closes the player (stops it and hides the bar)
│        ┌───────────────┐          │
│        │               │          │  cover: min(80vw, 320px), radius 4, book-page shadow
│        │     cover     │          │
│        └───────────────┘          │
│ The Count of Monte Cristo          │  serif h2
│ Alexandre Dumas                    │  small, muted
│ Chapter 4 · Marseilles: The Arrival│  small
│ ━━━━━━━━━━●────────────────────── │  Slider
│ 12:04                       −32:56 │  caption, tabular (remaining with minus)
│    ↺15    ⏮    ( ▶ )    ⏭   30↻   │  PlayButton lg 56px, others 48px targets
│  1.0×        ☾ Sleep      🔖 Mark  │  tools row, 44px targets
│            🔊 ━━━━━━               │  volume, desktop sheet only (phones have volume keys)
└───────────────────────────────────┘
```

**Chapters sheet** (right Sheet on desktop, bottom Sheet on phone)
```
Chapters                                   ×
 1  Marseilles: The Arrival           32:10
 2  Father and Son                    18:44
▌4  The Plot                    ▶     45:00   ← current: --accent bg, ▌ 2px --primary bar, aria-current
 …
```

## Components and copy

**Controls**

| Control | Element | Accessible name / copy |
|---|---|---|
| Play/pause | `PlayButton` | **Play** / **Pause** |
| Skip back | icon `RotateCcw` + "15" | **Back 15 seconds** |
| Skip forward | icon `RotateCw` + "30" | **Forward 30 seconds** |
| Previous / next chapter | `SkipBack` / `SkipForward` | **Previous chapter** / **Next chapter**. Next is disabled at the last chapter; Previous only on chapter 1 within the first second (otherwise it restarts the chapter). |
| Seek | `Slider` | `aria-label="Seek"`, `aria-valuetext` from `durationValueText` |
| Speed | ghost button showing **1.0×** | Opens a menu: **0.75×, 1.0×, 1.25×, 1.5×, 1.75×, 2.0×** (`role="menuitemradio"`). Name: **Playback speed, 1.0×** |
| Sleep | `Moon` icon. When active, shows the remaining time **14:59** or **End of chapter** | Menu: **Off, 15 minutes, 30 minutes, 45 minutes, 60 minutes, End of chapter**. Name: **Sleep timer** |
| Bookmark | `Bookmark` icon | **Add bookmark** |
| Volume | `Volume2`/`VolumeX` toggle + Slider (bar from xl, expanded player on desktop) | **Mute** / **Unmute**, slider **Volume** |
| Chapters | `ListOrdered` | **Chapters** |
| Expand / collapse | `ChevronUp` / `ChevronDown` | **Open player** / **Close full player** |
| Close | `X`, in the desktop bar and in the expanded player (on phone the only one: the mini-bar has no room) | **Close player** |

**Bookmark flow**
1. Click **Add bookmark**.
2. `requireListener("bookmark")`.
3. `POST /api/bookmarks` at the current position. The bookmark is saved straight away.
4. A Popover anchored to the button shows:
   - **Bookmark added at 12:04**
   - a Textarea labelled **Note (optional)**, 500 characters maximum, with a counter
   - **Save note**, which sends `PATCH /api/bookmarks/:id` with `{ note }`
   - **Done**, which closes the popover
5. Closing without saving keeps the bookmark with no note.

**Messages (toasts unless noted)**

| Cause | Copy |
|---|---|
| Stream `PREMIUM_REQUIRED` | **This book isn't available to stream yet.** |
| Stream `BOOK_UNAVAILABLE` | **This book is no longer available.** |
| Stream `AUDIO_MISSING` or `CHAPTER_NOT_FOUND` | **This chapter has no audio yet.** |
| Stream `EMAIL_NOT_VERIFIED` | No toast. Opens S3's verify dialog. |
| Stream `UNAUTHENTICATED` | No toast. Opens S3's sign-up gate (`play`). |
| Audio element error that persists after one URL refresh | **We couldn't play this chapter. Try again.** The bar shows a `CircleAlert` and the play button retries. |
| Sleep timer fired | **Paused by sleep timer.** |
| Book finished (last chapter ended) | The bar title row shows **Finished** (caption) and play restarts from chapter 1. No toast. |
| Screen reader on chapter change | Polite live region: **Now playing: {chapter title}** |

> **Superseded by [the 2026-12-24 hero, player and covers design](../2026-12-24-hero-player-covers-design.md):** the sign-up gate opens on any stream response with status 401, not only code `UNAUTHENTICATED`. The API's 401 has no code.

## Behaviour

**State (Zustand `usePlayer`), one store per tab**

| Field | Type / values |
|---|---|
| `book` | `BookDetail \| null` |
| `chapterIndex` | `number` |
| `position` | seconds |
| `duration` | seconds. From the audio element's metadata; falls back to `chapter.durationSec`. Imports may store 0. |
| `status` | `PlayerStatus = "idle" \| "loading" \| "playing" \| "paused" \| "ended" \| "error"` (exported type) |
| `rate` | `0.75 \| 1 \| 1.25 \| 1.5 \| 1.75 \| 2` |
| `volume` | `0..1` |
| `muted` | boolean |
| `sleep` | `{ kind: "off" } \| { kind: "timer"; endsAt: number; minutes: 15 \| 30 \| 45 \| 60 } \| { kind: "chapterEnd" }` |
| `expanded` | boolean |
| `buffering` | boolean. The stream ran dry, or its URL is being refreshed, while `status` stays `playing`. Read through `isLoading(state)`; `wantsPlayback(state)` says whether the button reads **Pause**. |
| `autoplay` | boolean. Intent to start playback once the stream is ready; set by `play()` while `loading`, cleared by `pause()` and `load()`. |

**Starting playback.** `usePlayBook().playBook(target, opts?)`:
1. `target` is a `BookDetail`, or `{ slug }` to fetch `GET /api/books/:slug` first.
2. `requireListener("play")`. Stop if it returns false.
3. Pick the start point:
   - If `opts` carries `chapterId` and `positionSec`, use them. P3 uses this for bookmarks and chapter rows, and P1/P4 for resume tiles.
   - Otherwise read `GET /api/progress/:bookId`.
   - If that progress is completed or empty, start at chapter 1, 0:00.
4. Load the book and play.

If the same book is already loaded, `playBook` does not reload it. A start in the loaded chapter only seeks (and the seek is saved as any other); a start in another chapter goes to that chapter.

**The latest press wins.** The hook returns `{ playBook, pending, pendingSlug }`. The pending press is shared by every component that uses the hook: a new press supersedes the one before, which then loads nothing and shows no error. `pendingSlug` is the slug of the book being fetched, so one tile shows loading: `pendingSlug === book.slug`. Closing the player, leaving the pages that have one (for example to Admin) or a change of user drops a pending press. One exception: when the press itself finds that a signed-out tab has been signed in from another tab, it goes on and starts the book. A dropped press opens no dialog and shows no error, except that a press which finds the session ended opens the sign-up gate.

**Stream URLs**
- On each chapter load, call `GET /api/chapters/:id/stream` → `{ url, expiresAt }`.
- Before `play()` or a seek, if `expiresAt` is within 60s of now, fetch a new URL and restore `currentTime`.
- On a `MEDIA_ERR_NETWORK` or `MEDIA_ERR_SRC_NOT_SUPPORTED` error, refresh the URL **once** and resume in place, then show the error state. A further refresh is allowed only after playback has moved 1s past the failure point, after a user action (play, seek) or on another chapter. Loading metadata does not count: a broken file can do that every time.
- `expiresAt: null` (external LibriVox URLs) never expires.

**Progress sync.** `PUT /api/progress/:bookId` with `{ chapterId, positionSec: Math.floor(position) }`:
- every **15s** while playing
- on pause
- after a seek (debounced 1s)
- on chapter change and at the end of the book (either replaces a seek save still waiting)
- on close
- on `pagehide`, using `keepalivePut`

After saves triggered by pause, chapter change or close, invalidate `qk.progress.book(bookId)`, `qk.home`, `qk.progress.list("in_progress")` and the `["library"]` prefix (the library shelves read the same progress). `usePlayBook(target, start?, { resume? })`: a `start` seeks, even in the loaded book. With `{ resume: true }` the start is only where the listener left off, so a book that is already loaded keeps playing from where it is (library In progress tiles, home Continue listening). A start in a chapter the loaded snapshot does not know reloads the book. A `BOOK_UNAVAILABLE` (404) response stops syncing for that book with no message.

**Pauses from outside.** The browser can pause the audio itself: headphones unplugged, another app taking the audio focus, a media control. The store follows to `paused` (which saves progress), and back to `playing` when the browser resumes it. The engine's own pauses (chapter switch, URL refresh, end of a chapter) do not change the state.

**Seeks during a load** are kept: they replace the position to restore. Playback never starts before a non-zero position is restored.

**A finished book.** Play on an untouched `ended` book restarts it from chapter 1. Any seek, skip or **Previous chapter** that moves the position leaves `ended` for `paused` at the new place, and Play continues there. An explicit start (a bookmark or a chapter row) never restarts the book either: one at the very end of the last chapter marks the book finished again, plays nothing and keeps the saved place at the end.

**Previous chapter.**
- If more than 3s into the current chapter, **Previous chapter** restarts it at 0:00. Otherwise it goes to the previous chapter.
- At chapter 1 it always restarts.

**Unknown length.** When neither the audio metadata nor `durationSec` gives a length, the times show `--:--` and the seek slider is disabled until metadata arrives.

**Chapter end**
- Auto-advance to the next chapter at 0:00.
- After the last chapter: `status = "ended"`, and save progress at `duration`. The API marks completion within its window.
- Moving a paused player to the end does not end the chapter. Play there does: it goes to the next chapter, or marks the book finished after the last one. The same holds for a book opened at the end of a chapter.
- With `sleep.kind === "chapterEnd"` (not on the last chapter), advance to the next chapter at 0:00, load it paused (no autoplay), and reset sleep to `off`. Resuming then plays the next chapter. On the last chapter the book ends as above and sleep resets to `off`. Pressing Play at the end of a chapter is a new request for sound: the next chapter plays, and the sleep stays armed for its end.

**Sleep timer**
- `timer` pauses at `endsAt`. A 1s interval updates the shown remaining time.
- Any manual pause keeps the timer running. Choosing **Off** cancels it.

**Speed and volume**
- Speed is stored per user in `localStorage["earmark.player.rate." + userId]`. The default is 1. It applies to every book (platform spec §9).
- Volume is stored in `localStorage["earmark.player.volume"]`.
- All storage access is wrapped in try/catch.

**Keyboard** (platform spec §9). One global `keydown` listener:

| Key | Action |
|---|---|
| Space | Play/pause |
| ← / → | −15s / +30s |
| Shift+← / Shift+→ | Previous / next chapter |
| `[` / `]` | Speed down / up one step |

The listener ignores events when the target is an `input`, `textarea`, `select` or `[contenteditable]`, when a modal dialog is open, or when any modifier other than Shift is held. Space calls `preventDefault` so the page doesn't scroll.

**Media Session.** When available:
- metadata: title = chapter title, artist = `authorName`, album = book title, artwork = `coverUrl` (when present)
- handlers: `play`, `pause`, `seekbackward` (15), `seekforward` (30), `previoustrack`, `nexttrack`, `seekto`
- `setPositionState` on `timeupdate`, throttled to once per second

**Layout coupling.** On unmount `--player-h` goes back to `0px`. `PlayerHost` sets `document.body.style.setProperty("--player-h", visible ? (isDesktop ? "80px" : "64px") : "0px")`.

**Close.** Pause, save progress, reset the store to `idle` with `book: null`, hide the bar.

**Sign-out and bans.** Sign-out saves progress before the session ends, then the player closes (S4). A ban, or any other change of user, closes it without saving, because the old session can no longer save. If signing out fails, the player carries on.

**An expired session.** A 401 on a progress request stays silent and does not end the session in the app, so the player is not closed under the listener. The next stream request opens the sign-up gate. A 401 on any other request ends the session (S2), which closes the player as a change of user.

## Data

| Endpoint | Fields used |
|---|---|
| `GET /api/books/:slug` | `BookDetail`: `id`, `slug`, `title`, `authorName`, `coverUrl`, `accessLevel`, `chapters[].id/title/order/durationSec` |
| `GET /api/progress/:bookId` | `data.progress: ProgressRow \| null`: `chapterId`, `positionSec`, `completedAt` |
| `GET /api/chapters/:id/stream` | `url`, `expiresAt`. Errors by `code` as in the messages table. |
| `PUT /api/progress/:bookId` | body `{ chapterId, positionSec }`. Response `progress` (ignored except errors). |
| `POST /api/bookmarks` | body `{ bookId, chapterId, positionSec, note? }` → `bookmark: Bookmark` (201) |
| `PATCH /api/bookmarks/:id` | body `{ note: string \| null }` |

## States

| State | Bar shows |
|---|---|
| Hidden | Nothing. `--player-h: 0px`. |
| Loading (stream URL) | The PlayButton shows a spinner (`aria-busy`) and stays pressable: it reads **Pause** and cancels the pending play. The seek bar is disabled; skip buttons work. Title and chapter are already shown. |
| Buffering | The same spinner, and **Pause** works. The seek bar stays enabled: disabling it would take the keyboard focus away in the middle of seeking. |
| Playing / paused | As in the wireframe. |
| Ended | **Finished** caption. Play restarts the book. |
| Error | `CircleAlert` before the chapter line, which reads **Couldn't play · Try again**. Pressing the PlayButton retries. |
| Empty | Not applicable (hidden). |

## Done when

1. Vitest (store and hooks, with fake timers and a fake `HTMLMediaElement`):
   - next/prev bounds
   - auto-advance
   - ended state on the last chapter
   - sleep timer pause and the chapter-end variant
   - per-user speed persistence
   - keyboard map, including being ignored in inputs and with a dialog open
   - progress PUT every 15s while playing and on pause
   - `keepalivePut` called on `pagehide`
   - URL refresh when within 60s of `expiresAt`
   - only one refresh retry, also when metadata loads in between
   - pauses from outside, buffering, seeks during a load, seeks from `ended`
   - the latest Play press wins
2. Playwright (real API, `E2E_USERS.listener`, a seeded demo book with audio):
   - play from the book page → the bar appears
   - wait 16s → reload → the book page shows **Resume** with a non-zero time
   - keyboard Space toggles play
   - `E2E_USERS.unverified` pressing Play sees **Verify your email to listen**
3. At 390px the mini-bar → the expanded sheet works, and all targets are ≥ 44px.
4. At 768, 1024, 1280 and 1440 every bar control is inside the viewport and none overlap. A toast sits above the bar at 390 and 1280.
5. axe is clean with the expanded player and the chapters sheet open. Chapter changes are announced once.

## Open questions

None. Behaviour follows the platform spec §9 and the API's existing endpoints.
