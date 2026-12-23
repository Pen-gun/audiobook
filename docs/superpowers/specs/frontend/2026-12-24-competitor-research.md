# Frontend research: audiobook services

**Date:** 2026-12-24
**Purpose:** Collect layout, type, spacing, navigation and state patterns from five audiobook services. The design system (`2026-12-24-design-system.md`) and the page docs build on these findings. We borrow patterns only. No branding, copy or images from these services go into the product.

## How this was gathered, and its limits

- **Screenshots:** I opened pages signed out in a headless Chromium (Playwright) at 1440×900, plus one page at 390×844 (phone). I also read computed styles such as font family, size and background colour from the live DOM. The screenshots are kept locally in `.playwright-mcp/`, which git ignores. They are not committed because they contain third-party branding.
- **Text-only reads:** Some pages were fetched as text and never rendered. For those I know the section order and labels, but not how they look.
- **Region:** Pages were served for this machine's region. Spotify returned no audiobooks here, and Storytel was viewed on its India (English) storefront.
- **Signed out only:** None of these services shows its player or account screens without an account. I had no accounts, so **no real in-app player was seen for any service.** Player findings come from help pages, marketing mockups and inline sample players.
- **Admin:** None of the five has a public admin screen. The nearest equivalents are publisher portals (ACX, Spotify for Authors, Apple's audiobook guidelines, Storytel partners). Those were either unreadable or text-only.

### What was actually seen

| Screen | Audible | Spotify | Apple Books | Storytel | Libro.fm |
|---|---|---|---|---|---|
| Landing | Text only | Text only | Text only | **Seen** (partly hidden by cookie banner) | **Seen** |
| Browse / search | **Seen** | **Seen** (web player home, music rows) | Text only (Top Audiobooks chart) | Not seen | Not seen (text fetch got 403, not opened in browser) |
| Book detail | **Seen** (desktop and phone) | Not seen (no audiobooks in region) | **Seen** | **Seen** (top half) | **Seen** |
| Player | Not seen (help page body empty) | Not seen | Not seen (Mac help guide text only) | Marketing mockup only | Inline sample player only |
| Sign-in | Not seen (redirects to Amazon) | **Seen** | Not seen | Not seen | Not seen |
| Admin / publisher | Not seen (ACX help is a JS shell) | Text only (marketing) | Text only (formatting guidelines) | Not seen (portal DNS failed) | n/a |

## Findings by service

### Audible

Sources: [audible.com](https://www.audible.com/), [search "dune"](https://www.audible.com/search?keywords=dune), [Dune book page](https://www.audible.com/pd/Dune-Audiobook/B002V1OF70), [cloud player help](https://www.audible.com/help/article/cloud-player) (body did not load).

- **Type:** a custom sans ("Audible Sans"). Body text is 14px and the book title (h1) is 36px. The small body size makes long metadata blocks feel dense.
- **Book page, desktop (seen):** two columns. Left: title, subtitle ("Book One in the Dune Chronicles"), then a single line "BY author · NARRATED BY narrator & 11 more", then rating as "4.7 ★★★★½ 127,505 ratings". Right: the cover, with a "Preview" link under it. The page background is a soft wash taken from the cover's colours. That ties the page to the book without adding decoration.
  - **Works:** the small uppercase labels "BY" and "NARRATED BY" set apart from the linked names. Collapsing long narrator lists to "& 11 more". Preview placed under the cover.
  - **Doesn't:** the purchase block sits above everything else. There are three competing CTAs ("Get this deal", "More purchase options", "Buy for $…") plus a sticky promo banner. Sales clutter pushes listening down the page.
- **Book page, phone (seen):** at 390px the page loaded with a spinner over the cover area, the title missing, and content overflowing sideways. **Lesson:** reserve the cover's space and render the title on the server, so a slow load still shows something.
- **Search (seen):** title "Showing results for "dune" in All Categories", a left sidebar with Categories, then "Filter by" (Access, New releases, Duration, Language, Format, …). The result count is shown as "1 - 20 of over 3,000 results", with a "Sort by" select on the right (Featured, Popular, Price, Avg. Customer Review, Release Date). Each result is one row: a 190px square cover with "Preview" under it, a metadata stack (By, Narrated by, Series, Length, Release date, Language, rating), and CTAs on the right.
  - **Works:** the metadata label pattern ("Length: 21 hrs and 2 mins"). Duration and language as filters, which our spec also has.
  - **Doesn't:** one row per result wastes cover space. Twenty very long rows are hard to scan.
- **Landing (text only):** promo banner, then a carousel hero with one headline, one subline and one CTA. Then cover grids ("Read as many books as you can hear", BookTok) and a genre list. The header has more than 20 nav links, which is far too many.

### Spotify

Sources: [spotify.com/us/audiobooks](https://www.spotify.com/us/audiobooks/) (text), [open.spotify.com](https://open.spotify.com/) (seen), [accounts.spotify.com/en/login](https://accounts.spotify.com/en/login) (seen), [audiobook plans help](https://support.spotify.com/us/article/audiobooks-premium-plans/) (text). The design article ["From web page to web player"](https://spotify.design/article/from-web-page-to-web-player-how-spotify-designed-a-new-homepage-experience) now redirects to a 404, so I couldn't read it.

- **Signed-out web player (seen):** this is the closest match to what our landing page needs. A visitor lands straight in the real catalogue with no marketing hero. Each row has an h2 title ("Trending songs", "Popular artists") with a quiet "Show all" link on the right. Tiles are about 172px wide: square art, then a 2-line title, then a muted subtitle. Tiles have no card box around them, only art and text. The top bar has search in the middle and "Sign up" / "Log in" on the right. Signing up is asked for when you try to play or save, not on arrival. The left rail shows the empty "Your Library" with friendly prompts ("Create your first playlist"), so even the empty state has a job.
  - **Works:** browsing before sign-up, tiles with no boxes, "Show all" per row, empty states that tell you what to do.
  - **Doesn't fit us:** the dark-only interface and dense three-panel layout. We want light and calm.
- **Type:** custom sans ("SpotifyMixUI"), 16px body, bold tight headings.
- **Sign-in (seen):** a centred column about 324px wide with a logo, the heading "Welcome back", an Email field, and a full-width primary "Continue" button. Then an "or" divider, social buttons ("Continue with Google", and others), and "Don't have an account? Sign up" at the bottom.
  - **Works:** one narrow column, a label above each field, one primary button, social sign-in under a divider, the switch link at the bottom.
  - Spotify asks for the password on a second step. Our spec uses email + password on one form, so we keep a single step.
- **Landing (text only):** hero with two CTAs ("Browse Audiobooks", "Explore Audiobooks+"), then three value props, plan cards, and FAQ-like "How to access" cards.

### Apple Books

Sources: [apple.com/apple-books](https://www.apple.com/apple-books/) (text), [Top Audiobooks chart](https://books.apple.com/us/genre/audiobooks/id50000024) (text), [Dune book page](https://books.apple.com/us/audiobook/dune/id1442046673) (seen), [Audiobook formatting guidelines](https://help.apple.com/itc/audiobooksstyleguide/en.lproj/static.html) (text), [HIG: Playing audio](https://developer.apple.com/design/human-interface-guidelines/playing-audio).

- **Book page (seen):** the calmest page of the five. The background is `#F5F5F7` with a white content area. The cover is large (about 315px square) on the left with a soft shadow. On the right: a small link "Audiobook 1 - Dune" (series), the **title in a serif**, the author as a blue link, small stars with "4.5 • 4.9K Ratings", the price, and one "Listen" button. Below a thin rule comes "Publisher Description" (serif h2), then a tinted band with a review. Then a **row of metadata columns with small uppercase labels**: GENRE · NARRATOR · LANGUAGE · LENGTH · RELEASED · PUBLISHER · SIZE.
  - **Works:** the serif title beside a sans UI, which reads as "book" without decoration. One primary action. Plenty of white space. A labelled metadata row instead of a dense list. Thin rules between sections instead of boxes.
  - **Type:** SF Pro Text for UI. The h1 is 24px bold. The serif is used only for titles and section headings.
- **Landing (text only):** hero with one CTA, a screenshot carousel, then a "library" block with tabs (Bestselling Audiobooks / New & Trending / Fan-Favorite), then feature blocks and an FAQ.
- **Player (HIG):** use custom controls only for commands the system lacks, such as custom skip intervals. The Mac Books help describes the player as controls plus a cover thumbnail plus title and author in one strip.
- **Publisher rules worth reusing in our admin validation:** cover art must be **square (1:1), at least 3000×3000px**. Chapter titles are separate from file names and must not say "Track 1". Narrators are never the primary contributor. Genre has one primary and at most one secondary.

### Storytel

Sources: [storytel.com/in](https://www.storytel.com/in) (seen), [storytel.com/se](https://www.storytel.com/se/) (text), [book page "Later"](https://www.storytel.com/in/books/later-998643) (seen, top half), [Built for Mars teardown](https://builtformars.com/company/storytel) (paywalled, only its title was readable).

- **Landing (seen, dimmed by the cookie banner):** a black hero with a huge 74px heading ("Audiobooks for everyone"), one line of proof (catalogue size, price), and a single "Subscribe now" button. On the right is a photo masked into **organic blob shapes**. This is exactly the decorative look we want to avoid.
- **Book page (seen):** opens with a two-panel promo ("Listen and read", a check list, "Subscribe now"). Then a breadcrumb (Home › Books › Crime), the cover on the left and the title on the right, with "Authors", "Publisher" and other labels inline.
  - **Works:** breadcrumb for genre context, labelled metadata.
  - **Doesn't:** the promo panel above the book pushes the book itself below the fold.
- **Player (marketing mockup only):** the phone mockup shows a large cover, a speed chip "1.0x" at the left and a moon (sleep timer) icon at the right above the seek bar. Below sit −15 / play / +15 icon buttons with a white circular play button. This matches our spec's controls (speed, sleep timer, skip) and how they are commonly grouped.
- **Type:** custom geometric sans ("Storytel Euclid"). Page background is an off-white `#FFFBFA`, not pure white.
- **Sign-up gate (text read):** every CTA goes to plan selection. Book pages carry the book id into the sign-up URL (`consumable=<id>`), so the visitor returns to that book afterwards. **We should do the same:** after sign-up, send the user back to the book they tried to play.

### Libro.fm

Sources: [libro.fm](https://libro.fm/) (seen), [Whistler book page](https://libro.fm/audiobooks/9780063511668-whistler) (seen). [Explore](https://libro.fm/explore) and [login](https://libro.fm/login) returned 403 to the text fetch, and I did not open them in the browser.

- **Header (seen):** two tiers. The top tier holds the logo, a few text links ("Start a membership", "How it works"), a cart icon, a filled "Sign up" pill and an outlined "Log in" pill. The second tier has a wide search ("Search by title, author or narrator…") and dropdowns (Explore, Genres, Gifts, Businesses).
  - **Works:** search placeholder that names what you can search for.
  - **Doesn't:** two tiers plus a promo strip take about 215px before any content.
- **Landing (seen):** blue gradient hero with a 60px bold heading, a 2-line subline and one outlined CTA. A tilted collage of real covers sits on the right. Then sections: "Playlists made by humans, not bots", "Bestselling audiobooks", "How Libro.fm works", "Latest picks from our bookstore partners", "New releases", "Every genre you can dream up", "Listen anywhere", "Don't take our word for it...", "Find your next listen", "Ready to join?".
  - **Works:** real covers in the hero (product, not stock imagery). Book rows on the landing page. A final "Ready to join?" CTA.
  - **Doesn't:** gradient hero background, and too many sections.
- **Book page (seen):** cover left (about 325px, rounded, with a "Bookseller pick" badge), with a **native-looking inline sample player** (play, 0:00 / 3:00, scrubber, volume) under it, then "Send as gift" and "Add to Wish List". Title centred on the right (bold sans, about 60px), "A Novel" subtitle, "by Author". Below that, a **three-column metadata strip with small uppercase labels**: NARRATOR · LENGTH · LANGUAGE. Duration is written as "10 hours 44 minutes".
  - **Type:** "Greycliff CF" headings, "Museo Sans Rounded" body at 16px, page background `#F2F2F7`, buttons with 8px radius.

## Patterns to borrow

| # | Pattern | Seen at | Use on |
|---|---|---|---|
| P1 | Signed-out visitors browse the real catalogue. Sign-up is asked for only on play or save. | Spotify web player | Landing, Book, Player |
| P2 | After sign-up or sign-in, return to the book the visitor tried to play | Storytel (`consumable=` param) | Auth pages, Book |
| P3 | Row = heading on the left + "Show all" on the right. Tiles are square art + 2-line title + muted author, no card box. | Spotify, Apple | Home, Landing, Library |
| P4 | Serif for book titles and section headings, sans for everything else | Apple Books | Design system |
| P5 | Metadata strip: small uppercase labels over values, in columns | Apple, Libro.fm | Book page |
| P6 | "By" / "Narrated by" as quiet labels in front of linked names. Long lists collapse to "& N more". | Audible | Book page, tiles |
| P7 | One primary action per screen | Apple ("Listen"), Spotify sign-in | All |
| P8 | Off-white page background, white raised surfaces, thin rules instead of boxes | Apple, Storytel, Libro.fm | Design system |
| P9 | Player grouping: speed on the left, sleep timer on the right, −15 / play / +30 in the centre around a large round play button | Storytel mockup, OverDrive help | Player bar |
| P10 | Search placeholder that names what you can search for ("title, author or narrator") | Libro.fm | Navbar, Browse |
| P11 | Duration and language as filters, sort as a select at the top right of results, result count shown | Audible | Browse |
| P12 | Empty library states that tell you what to do next | Spotify "Your Library" | Library, Home |
| P13 | Sign-in as one narrow centred column, label above each field, social sign-in under an "or" divider, switch link at the bottom | Spotify | Auth pages |
| P14 | Reserve cover and title space so slow loads never show a bare spinner | Audible phone (counter-example) | Every page with covers |
| P15 | Square covers; admin checks a square image | Apple guidelines | Design system, Admin book form |

## Patterns to avoid

- Gradient or blob backgrounds in the hero (Libro.fm, Storytel).
- Promo panels and sticky banners above the content (Audible, Storytel).
- Several competing CTAs in one block (Audible).
- More than about 6 top-level nav items (Audible has 20+).
- Two-tier headers taller than about 72px (Libro.fm).
- One result per row with huge empty side space (Audible search).
- Bare spinners in place of content (Audible phone).
- Dark-only, dense multi-panel shells (Spotify). Ours is light by default, with dark mode as an option.
