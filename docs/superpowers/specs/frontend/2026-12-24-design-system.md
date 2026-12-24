# Design system

**Date:** 2026-12-24
**Status:** Approved 2026-12-24. The user delegated the open questions; the decisions are in §14.
**Applies to:** every page and shared piece in `apps/web`. A page doc may add components, but it must not add colours, fonts, sizes or spacing values outside this file. If a page needs one, add it here first.
**Research behind it:** `2026-12-24-competitor-research.md`. Pattern ids such as P4 refer to the table in that doc.

## 1. Principles

1. **Covers carry the colour.** The interface is quiet paper and ink so book art stands out. There is one accent colour, used only for primary actions, links, progress and focus.
2. **A book, not a dashboard.** Book titles and section headings are set in a serif. Everything you operate (controls, labels, forms) is set in a sans (P4).
3. **Space over boxes.** Group things with spacing and thin rules, not cards. Book tiles have no frame (P3, P8).
4. **One primary action per view** (P7). On a book page that is Play or Resume. On a form it is Submit.
5. **Nothing jumps.** Covers, titles and rows reserve their space before data arrives (P14).

**Banned:** gradient or blob backgrounds, glassmorphism, drop shadows on every surface, emoji in UI copy, decorative stock illustrations, auto-advancing carousels, several filled buttons side by side.

## 2. Colour

Every colour is a CSS variable in `apps/web/app/globals.css`. Components use only these tokens, never raw hex values. The variable names match shadcn/ui's, so shadcn components pick them up without changes.

### Light (default)

| Token (CSS var) | Hex | Used for |
|---|---|---|
| `--background` | `#FAF8F5` | Page background (warm paper) |
| `--card` / `--popover` | `#FFFFFF` | Raised surfaces: player bar, menus, dialogs, admin tables |
| `--muted` | `#F2EFEA` | Sunken areas: chip background, table header |
| `--placeholder` | `#E9E4DC` | Skeletons, no-cover tiles, avatar initials |
| `--border` | `#E4DFD7` | Rules, dividers, input borders at rest |
| `--input` | `#8F887D` | Input border, and any line that must pass 3:1 (checkbox outline, slider track) |
| `--foreground` | `#1C1A17` | Main text (ink) |
| `--muted-foreground` | `#5F5A52` | Secondary text: author names, metadata values, helper text |
| `--subtle-foreground` | `#736D64` | Tertiary text: uppercase labels, timestamps. **Not on `--muted` backgrounds** (4.47:1 fails there). |
| `--primary` | `#1F6F5C` | **The accent** (deep fern green): primary buttons, links, progress fill, focus ring, active nav |
| `--primary-hover` | `#185A4A` | Primary hover and pressed |
| `--primary-foreground` | `#FFFFFF` | Text and icons on `--primary` |
| `--accent` | `#E3EFEA` | Accent tint: selected chip, active tab background, row highlight for the current chapter |
| `--accent-foreground` | `#185A4A` | Text on `--accent` |
| `--destructive` | `#B42318` | Errors, delete actions |
| `--warning` | `#8A5A00` | Warnings, e.g. "Email not verified" |
| `--ring` | `#1F6F5C` | Focus outline |

### Dark (toggle via `next-themes`, `class="dark"` on `<html>`)

| Token | Hex |
|---|---|
| `--background` | `#121110` |
| `--card` / `--popover` | `#1C1B19` |
| `--muted` | `#0E0D0C` |
| `--placeholder` | `#302D2A` |
| `--border` | `#2B2926` |
| `--input` | `#6B665F` |
| `--foreground` | `#F2EFEA` |
| `--muted-foreground` | `#A8A29A` |
| `--subtle-foreground` | `#8C867D` |
| `--primary` | `#6CC3A8` |
| `--primary-hover` | `#86D2BA` |
| `--primary-foreground` | `#0B1F19` |
| `--accent` | `#183129` |
| `--accent-foreground` | `#A9E0CF` |
| `--destructive` | `#F2877E` |
| `--warning` | `#E0B04F` |
| `--ring` | `#6CC3A8` |

### Checked contrast (WCAG 2.x ratio)

| Pair | Light | Dark | Needs |
|---|---|---|---|
| foreground / background | 16.4 | 16.5 | 4.5 |
| muted-foreground / background | 6.5 | 7.5 | 4.5 |
| muted-foreground / muted | 6.0 | n/a | 4.5 |
| subtle-foreground / background | 4.8 | 5.2 | 4.5 |
| subtle-foreground / card | 5.1 | 4.8 | 4.5 |
| primary as link text / background | 5.7 | 9.0 | 4.5 |
| primary-foreground / primary (button) | 6.0 | 8.2 | 4.5 |
| accent-foreground / accent (chip) | 6.9 | n/a | 4.5 |
| destructive / background | 6.2 | 7.7 | 4.5 |
| destructive-button text / destructive fill (white in light, primary-foreground in dark) | 6.6 | 7.0 | 4.5 |
| warning / background | 5.6 | 9.4 | 4.5 |
| input (UI line) / background | 3.3 | 3.3 | 3.0 |

**Why this accent:** fern green differs from Audible orange, Spotify green, Storytel orange-red and Libro.fm teal, and it reads as calm. The warm off-white background follows P8.

**Rules**
- Only one filled accent element per region. A primary button and a progress bar may share a screen. Two filled primary buttons side by side may not.
- Status is never shown by colour alone. Pair it with an icon or a word ("Draft", "Published", "Failed").
- Book art may tint its own area, such as the book page hero. That is a page-level choice made in that page's doc, never a new token.

## 3. Type

| Role | Family | Source |
|---|---|---|
| Serif (book titles, page and section headings) | **Newsreader** (variable, optical sizes) | `next/font/google`, `variable: '--font-newsreader'` |
| Sans (UI, body, labels, numbers) | **Geist** | `next/font/google`, `variable: '--font-geist'` |

Both load in `app/layout.tsx` with `display: 'swap'` and `subsets: ['latin']`. In `globals.css`: `@theme inline { --font-sans: var(--font-geist), ui-sans-serif, system-ui, sans-serif; --font-serif: var(--font-newsreader), ui-serif, Georgia, serif; }`. The next/font variable names must differ from the Tailwind theme names, because `--font-sans: var(--font-sans)` is circular. Times and durations use `font-variant-numeric: tabular-nums` (Tailwind `tabular-nums`) so they don't jitter as they count.

### Scale

Sizes in rem (1rem = 16px). The phone size applies below `md` (768px).

| Token | Desktop size / line height | Phone | Family / weight | Used for |
|---|---|---|---|---|
| `display` | 3.5rem / 1.05 | 2.25rem / 1.1 | Serif 500, tracking −0.02em | Landing hero headline only |
| `h1` | 2.5rem / 1.1 | 2rem / 1.15 | Serif 500, −0.015em | Book title, page titles ("Your library") |
| `h2` | 1.75rem / 1.2 | 1.5rem / 1.25 | Serif 500 | Row and section headings ("Continue listening") |
| `h3` | 1.25rem / 1.3 | 1.125rem | Sans 600 | Sub-section headings, dialog titles, admin card titles |
| `body-lg` | 1.125rem / 1.6 | 1.0625rem | Sans 400 | Book description, hero subline |
| `body` | 1rem / 1.5 | same | Sans 400 | Default text, inputs, buttons |
| `small` | 0.875rem / 1.45 | same | Sans 400/500 | Tile author, metadata values, helper text, table cells |
| `label` | 0.75rem / 1.3, tracking +0.06em, UPPERCASE | same | Sans 600 | Metadata labels ("NARRATOR", "LENGTH"), table headers (P5) |
| `caption` | 0.75rem / 1.4 | same | Sans 400 | Timestamps, counts, legal text |

**Rules**
- Body text is never below 16px. Nothing on screen is below 12px.
- Measure: running text (description, reviews) is at most 68ch wide.
- Weights: 400, 500 and 600 only. No 700+ and no italics in UI. The serif may use italics inside a description.
- Sentence case everywhere ("Continue listening", not "Continue Listening"). The uppercase `label` style comes from CSS, so the copy itself is written in sentence case.

## 4. Spacing, grid and layout

**Base unit 4px.** Allowed spacing values (Tailwind steps): `1`=4, `2`=8, `3`=12, `4`=16, `6`=24, `8`=32, `12`=48, `16`=64, `24`=96. Don't use other values.

| Use | Value |
|---|---|
| Inside a control (button, input padding) | 8–16 |
| Between related items (tile title → author) | 4 |
| Between tiles in a row | 16 (phone), 24 (≥ md) |
| Between a heading and its content | 16 |
| Between rows or sections | 48 (phone), 64 (≥ lg) |
| Landing hero top and bottom | 64 (phone), 96 (≥ lg) |

**Container** (`components/container.tsx`): `max-width: 1280px`, centred. Side gutters are 16px on phone, 24px from `md`, 32px from `lg`. The admin area may go full width with a 240px sidebar.

**Grid:** 4 columns on phone, 8 from `md`, 12 from `lg`, with a 24px gap. Book pages use 12 columns: cover in 4, details in 8 (≥ lg). Below `lg` it becomes one column with the cover centred.

**Fixed chrome:**
- Navbar height 64px.
- Player bar height 80px (≥ md) and 64px (phone). When the player bar is visible, `<main>` gets bottom padding equal to its height so nothing hides under it.
- The navbar, footer and player bar docs own their own layouts. These numbers are the contract between them.

## 5. Breakpoints

Tailwind defaults: `sm` 640, `md` 768, `lg` 1024, `xl` 1280. Design and test at **390** (phone), **768** (tablet), **1280** and **1440** (desktop). No horizontal page scroll at any width from 320px up. Rows of tiles scroll sideways inside themselves; the page never does.

## 6. Radius, borders, elevation

| Token | Value | Used for |
|---|---|---|
| `--radius-sm` | 4px | Covers (all sizes), chips' inner elements |
| `--radius` (md) | 8px | Buttons, inputs, selects, menus, toasts |
| `--radius-lg` | 12px | Dialogs, sheets, the player bar's expanded panel |
| `full` | 9999px | Filter chips, avatar, **the round play button**, toggles |

- Book tiles are **not** cards: no border, no background, no shadow. Only the cover has a radius.
- Borders are 1px `--border`. Use a border or spacing to separate things, not both.
- Shadows: only three surfaces float. Popovers and menus get `0 8px 24px -8px rgb(0 0 0 / .18)`. The player bar gets `0 -1px 0 var(--border)` (a top rule, no blur). Covers on the book page get `0 12px 32px -12px rgb(0 0 0 / .35)`. Nothing else has a shadow.

## 7. Iconography

`lucide-react`, 20px (`size-5`) by default and 16px inside small buttons. Stroke width 1.75. Icons that act alone are icon buttons with an `aria-label`. Decorative icons get `aria-hidden`.

## 8. Components

These map to shadcn/ui components (`apps/web/components/ui`), restyled with the tokens above. Feature docs reuse them and do not restyle them.

### 8.1 Button (`components/ui/button`)

| Variant | Look | When |
|---|---|---|
| `primary` | `--primary` fill, `--primary-foreground` text | The one main action |
| `secondary` | 1px `--input` border, transparent fill, `--foreground` text | Alternatives ("Add to library", "Cancel") |
| `ghost` | No border; on hover `--muted` fill | Toolbars, row actions, nav |
| `link` | `--primary` text. Inside a sentence of body text: always underlined. Standalone: underline on hover | Inline actions ("Show all") |
| `destructive` | `--destructive` fill; white text in light mode, `--primary-foreground` text in dark mode | Confirming a delete inside a dialog only |

Sizes: `sm` 32px tall, 12px x-padding, 14px text. `md` 40px, 16px, 16px. `lg` 48px, 24px, 16px. Icon-only buttons are square with the same heights. On touch (`pointer: coarse`) the hit area is at least 44×44px, extended with padding if needed.

States: hover (fill or text darkens to `-hover`), focus-visible (see §10), pressed (`scale(0.98)`, 80ms), disabled (opacity .5, `cursor-not-allowed`, no hover), loading (spinner replaces the leading icon, label kept, `aria-busy="true"`, the button stays the same width).

**PlayButton:** the one round button. 56px (`lg`, book page and expanded player), 40px (`md`, player bar), 32px (`sm`, tile overlay). `--primary` fill and a `Play`/`Pause` icon. Its `aria-label` changes between "Play {title}" and "Pause". Unlike other buttons it stays pressable while loading (spinner, `aria-busy`), so a pending or stalled play can be cancelled.

### 8.2 Inputs (Input, Textarea, Select, Checkbox, Switch, Slider)

- Height 40px, `--radius`, 1px `--input`. Hover border `--muted-foreground`. Focus: 2px `--ring` outline, no glow.
- **Label above** the field (`small`, weight 500), always visible. No placeholder used as a label (P13).
- Helper text sits under the field (`caption`, `--muted-foreground`). The error message replaces the helper in `--destructive` with a `CircleAlert` icon. The field gets `aria-invalid` and is linked with `aria-describedby`. `FormField` (`components/form/form-field.tsx`) does all of this; every form uses it.
- Gap between fields is 16px. A form's submit button is full width on phone and auto width from `md`.
- The search input has a leading `Search` icon and the placeholder "Search by title, author or narrator" (P10).
- Slider (seek, volume): 4px track in `--input`, fill in `--primary`, and a 14px thumb that grows to 18px on hover and focus.

### 8.3 BookTile (`features/books/components/book-tile`)

The single way a book appears in a row or grid (P3).

```
┌──────────────┐
│              │  cover, 1:1, radius 4
│    cover     │  hover (pointer: fine): lifts 2px and a 32px PlayButton
│           (▶)│  appears at the bottom-right corner
└──────────────┘
▔▔▔▔▔▔▔▔▔▔───────  progress (only in "Continue listening"): 3px, --primary on --muted
The Count of Monte      title: small, weight 500, 2 lines max, --foreground
Cristo
Alexandre Dumas         author: small, 1 line, --muted-foreground
```

- Widths: 128px on phone, 152px from `md`, 176px from `lg`. In grids (browse, library) it fills its column.
- The whole tile is one link to `/books/{slug}`. The hover PlayButton is a separate button in front of it (not nested inside the link) and starts playback.
- **No cover** (`coverUrl` is `null`): a `--placeholder` square with the title in the serif (`h3` size, 3 lines max) and the author in `caption`, padded 12px. This is a typographic cover, not a placeholder icon.
- Cover `<img alt="">`, because the title is right below it and a screen reader would otherwise read it twice.
- Fields used: `BookCard.slug`, `title`, `authorName`, `coverUrl`; plus `ProgressItem.positionSec` against `totalDurationSec` for the progress bar.

### 8.4 BookRow (`features/books/components/book-row`)

```
Continue listening                                   Show all →
[tile] [tile] [tile] [tile] [tile] [tile] [tile] →  (scrolls sideways)
```

- `h2` heading on the left. A `link` "Show all" on the right only when the row has a destination.
- Scrolls sideways with scroll snapping (`snap-x`). There is no visible scrollbar on touch. On `pointer: fine`, prev/next ghost icon buttons appear in the heading line once the row overflows.
- Keyboard: Tab moves through tiles. The row is a `<section aria-labelledby>` around a `<ul>`.

### 8.5 Metadata strip (P5)

Columns separated by 1px `--border` vertical rules. Each column has a `label` over a `small` value. It wraps to a 2-column grid on phone. Used on the book page and in admin previews.

```
NARRATOR        │ LENGTH         │ LANGUAGE │ RELEASED
Mark F. Smith   │ 21 h 2 min     │ English  │ 1844
```

### 8.6 Rating

A filled `Star` icon (16px, `--foreground`), the average to one decimal, then the count in `--muted-foreground`: `★ 4.7 (1,204)`. With no ratings, show "No ratings yet" in `--muted-foreground`. There is no 5-star row in tiles. The book page's own docs decide on star input for reviews.

### 8.7 Chip (filters, genres)

32px tall, `full` radius, 12px x-padding. At rest: 1px `--border`, `--foreground` text. Selected: `--accent` fill, `--accent-foreground` text, and a leading `Check` icon (so state isn't shown by colour alone).

### 8.8 Tabs

Text tabs with a 2px `--primary` underline on the active tab and `--muted-foreground` text on inactive tabs. Not pill tabs. Used in the library and admin.

### 8.9 Dialog, Sheet, Menu, Toast

- Dialog: `--card`, `--radius-lg`, max width 480px, 24px padding, `h3` title. Overlay is `rgb(0 0 0 / .4)`, with no blur.
- Sheet: slides from the right on desktop and from the bottom on phone. Used for mobile nav and the player's chapter list.
- Toast: `sonner`, bottom-centre, placed above the player bar (its offsets add `var(--player-h)`). Success messages are plain. Error messages carry a `CircleAlert` icon and a "Try again" action when a retry makes sense.

### 8.10 Table (admin)

Header row in the `label` style on `--muted`. Rows are 56px with 1px `--border` between them. Hover shows `--muted` at 50%. Numbers are right-aligned and `tabular-nums`. Row actions use a ghost `MoreHorizontal` menu at the row end.

### 8.11 Status badge (admin)

`label` style in a `full`-radius chip with a dot icon. The colours come from existing tokens, and the word is always shown:

| Status | Look |
|---|---|
| Draft | `--muted` fill, `--muted-foreground` text |
| Pending | `--muted` fill, `--warning` text |
| Published | `--accent` fill, `--accent-foreground` text |
| Archived | transparent, 1px `--border`, `--subtle-foreground` text |

## 9. States (every page uses these patterns)

| State | Pattern |
|---|---|
| **Loading** | Skeletons with the exact size of the real content: tile skeleton = square + 2 text bars. Colour `--muted`, with a 1.5s opacity pulse that is off under reduced motion. No full-page spinners. A spinner appears only inside a button that is working. Server-render titles where the page doc says so (P14). |
| **Empty** | One serif sentence (`h3` size, the serif at `h3` size is allowed here), one `small` line of explanation, and at most one button. No illustrations. Example tone: "Nothing in progress yet. Books you start will appear here." Each page doc writes its own copy. |
| **Error (section)** | Inline, where the content would be: `CircleAlert` icon + message from the API envelope `message` + a `secondary` "Try again" button that refetches. The rest of the page keeps working. |
| **Error (page)** | `not-found.tsx` and `error.tsx`: centred, serif `h1`, one line, and a link home. |
| **Success** | Mutations: a toast for actions with no visible result (saved, deleted). Otherwise the UI updates in place with no toast. A form error appears under the field. |
| **Signed-out gate** | Any listener-only action (play, add to library, bookmark, review) opens the sign-up dialog defined in the auth doc. It never leads to a dead link (P1, P2). |

## 10. Motion

| Token | Duration | Easing | Used for |
|---|---|---|---|
| `fast` | 120ms | `cubic-bezier(0.2, 0, 0, 1)` | Hover, press, colour changes |
| `base` | 200ms | same | Menus, tooltips, tile lift |
| `slow` | 320ms | `cubic-bezier(0.2, 0, 0, 1)` in, `cubic-bezier(0.4, 0, 1, 1)` out | Sheets, dialogs, player expand |

Animate only `opacity` and `transform`. No parallax, no auto-advancing carousels, no looping animation except the skeleton pulse and the play button's loading spinner. Under `prefers-reduced-motion: reduce`, durations become 0ms and the skeleton pulse stops. Opacity fades may stay.

## 11. Accessibility rules

Target: **WCAG 2.2 AA**. Each page doc's "done" check includes these:

1. **Contrast:** text 4.5:1 and large text or UI lines 3:1, using only the token pairs checked in §2.
2. **Focus:** every interactive element shows a `focus-visible` outline: 2px `--ring`, 2px offset, never removed. Focus order follows the visual order.
3. **Keyboard:** everything works without a mouse. The player shortcuts from the spec (Space, ←/→, Shift+←/→, `[`/`]`) are ignored while focus is in a text field.
4. **Targets:** at least 24×24px everywhere and at least 44×44px for player controls and on `pointer: coarse`.
5. **Structure:** one `<h1>` per page. `<header>`, `<nav aria-label>`, `<main id="main">` and `<footer>` landmarks. A "Skip to content" link is the first focusable element. The player bar is a `<section aria-label="Player">`.
6. **Names:** icon buttons have an `aria-label`. The seek slider has `aria-valuetext` like "12 minutes 4 seconds of 45 minutes".
7. **Live regions:** toasts are announced (sonner does this). Playback time is **not** announced live. Chapter changes are announced once: "Now playing: Chapter 4".
8. **Forms:** visible labels, errors tied to fields, focus moves to the first invalid field on submit.
9. **Motion:** `prefers-reduced-motion` respected (§10).
10. **Language:** `<html lang="en">`.
11. **Zoom:** layouts work at 200% zoom and 320px width with no loss of content.
12. **Images:** covers next to their title use `alt=""`. A cover shown alone uses `alt="Cover of {title}"`.

## 12. Copy voice

Plain, calm, second person. Sentence case. No exclamation marks, no emoji, and no "Oops". Say what happened and what to do next: "We couldn't load this row. Try again." Buttons are verbs that name the result: "Start listening", "Save changes", "Delete book". Durations are written as `21 h 2 min` (tiles and metadata) and `12:04` or `1:02:45` (player and chapter list).

## 13. Where it lives (for the builder of the theme doc)

- `apps/web/app/globals.css`: `@import "tailwindcss"`, the tokens in §2 under `:root` and `.dark`, an `@theme inline` block mapping them to Tailwind colours (`--color-background: var(--background)` and the rest), the radius tokens, and the font variables.
- `apps/web/app/layout.tsx`: font loading, `next-themes` `ThemeProvider` (`attribute="class"`, `defaultTheme="light"`, `enableSystem`), the skip link.
- `apps/web/components/ui/*`: shadcn components restyled once.
- A `/dev/design` route (dev builds only) that renders every token and component in both themes. The theme doc's "done" check is a visual pass on that page.

## 14. Decisions (were open questions)

The user asked me to decide these myself (2026-12-24).

1. **Product name: Earmark.** To earmark a page is to mark your place, which fits listening and the bookmark feature. A web search found no audiobook app with that name. A formal trademark check is still the user's job before launch.
   - **Wordmark:** "Earmark" in Newsreader 500, 22px in the navbar, `--foreground`, no icon.
   - **Favicon and app icon:** a serif "E" in `--primary-foreground` on a `--primary` square with a 4px radius. Files: `app/icon.svg` and `app/apple-icon.png` (180px).
   - **Tagline** (used in the landing hero `<title>` and meta description): "Audiobooks, free to stream."
   - The API's emails still say "Audiobook". Changing them is a step in the API and auth setup doc.
2. **Accent colour:** fern green `#1F6F5C` / dark `#6CC3A8`, as in §2.
3. **Fonts:** Newsreader + Geist, as in §3.
4. **Theme:** light by default. The toggle offers Light, Dark and System, and the choice is remembered by `next-themes` in localStorage. `ThemeProvider` gets `defaultTheme="light"` and `enableSystem`.
