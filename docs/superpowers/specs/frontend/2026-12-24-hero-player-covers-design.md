# Hero, player and covers: design

**Date:** 2026-12-24. **Status:** approved in conversation.

## Why

The site reads as "too simple and rigid, like plain HTML and CSS". Books without art are identical beige boxes, nothing is featured, and there is almost no depth or motion. The hero and the player get the personality. Everything else stays simple and fast.

Reference: Tubik Studio's ABUK case study ([article](https://blog.tubikstudio.com/?p=17028), [project](https://www.tubikstudio.com/works/abuk)). We borrow patterns only, no branding, copy or images. ABUK shows phone and tablet screens, so phones follow its layout and desktop keeps the style side by side.

## Goals

1. **Designed covers.** A book without art gets a coloured typographic cover. The same book always gets the same one.
2. **Cover backdrop.** The hero and the full player sit on a blurred, darkened copy of the current cover. It fades when the book changes.
3. **Hero.**
   - Visitors: the headline, then up to 5 new releases to swipe through. It never moves by itself.
   - Signed-in listeners: the greeting and the most recent unfinished book with **Resume**. With none, they see new releases.
   - Phone: headline, cover, title and author, Listen, dots. No "Browse books" button, because the books are right there.
   - Desktop: text left, cover right, with "Browse books" and "Create free account" for visitors.
   - The catalogue follows on a rounded sheet that overlaps the hero.
4. **Player.** The full player fills the screen on phone and desktop. Desktop puts the cover left and controls right. The cover is slightly larger while playing. Chapters is a full-width button that names the current chapter.
5. Slightly rounder corners across the app.

## Non-goals

Bottom tab bar, genre art, percent listened, API changes, layout changes to browse, library, auth or admin, and changes to the bottom bar or mini player layout.

## Constraints

- Text on a backdrop meets WCAG AA over any cover, including a pure white one.
- Reduced motion is respected. Light and dark themes both work. No sideways page scroll at 320px.
- Existing playback, shortcuts, sign-up gate and focus behaviour do not change.

## Approaches

- **Polish only** (covers, shadows): small, but the layout stays rigid.
- **Hero and player on cover colour** (picked): most of the effect, and tested pages stay as they are.
- **Rebuild like the ABUK app**: reworks tested navigation and needs custom illustration.

For the colour: a blurred copy of the image, not colour extraction. It needs no library and no API change.

## Supersedes

- The "no gradient hero" rule in the competitor research, for colour that comes from a cover.
- The 2x2 cover cluster in P1 and the 420px desktop player sheet in S6.
