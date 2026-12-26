---
created: 2026-12-26
tags:
  - gaming
  - design
---
# Jigsaw: Design

Goes with the "Jigsaw App" note in Steve's Obsidian vault, which holds the requirements and the decisions log.

**(builder's call)** marks a default chosen during design that the builder may change. Everything else is agreed.

## 1. Intent

A relaxing jigsaw puzzle that runs in the browser, mainly on a full-size iPad in landscape and on desktop. The player picks a picture and a piece count, then puts the puzzle together on a table that fills the screen. Unused pieces sit in a scrolling tray. Progress saves on the device. There is no server and no account.

## 2. Goals, non-goals, anti-goals

**Goals**
- Dragging pieces feels smooth and exact with a finger or a mouse, at 300 pieces on an iPad.
- Pieces look like real jigsaw pieces (tabs and blanks) and snap together.
- Quick to browse remaining pieces in the tray.
- The finished picture can be shown for reference at any time.
- Closing the tab, reloading or coming back days later loses nothing.

**Non-goals (this version)**
- Piece rotation.
- More than one saved puzzle.
- The player's own photos.
- Accounts, sync between devices, leaderboards, multiplayer.
- Phone layouts. It should still load and work on a phone, just without layout tuning.

**Anti-goals: these count as failure even if everything else works**
- A drag that picks the wrong piece, lets go of the piece, or scrolls or zooms the page instead.
- Pieces that look joined but aren't (or the reverse).
- Lost progress.
- An image in the app whose licence we can't show.

## 3. Puzzle generation

### 3.1 Grid
- The player chooses a target of 50, 100, 150, 200, 250 or 300 pieces.
- For an image with aspect ratio `a = w / h`: `cols = round(√(N·a))`, `rows = round(N / cols)`. This keeps pieces close to square.
- The picker shows the real count. For a 3:2 image: 50→54 (9×6), 100→96 (12×8), 150→150 (15×10), 200→204 (17×12), 250→247 (19×13), 300→294 (21×14).

### 3.2 Piece shapes
- Each internal edge gets a random tab direction (in or out) and a small random change to the tab's size and position, so pieces aren't identical. The outer edges are flat.
- Edges are cubic Bézier curves in image coordinates. The two pieces on either side of an edge share the same curve, reversed, so they always fit exactly.
- All of this comes from one seed, which goes in the save. A reloaded puzzle has the same shapes.
- Each piece is drawn once to its own bitmap, clipped from the image, with a light bevel and edge shadow. During play only those bitmaps are moved, which keeps 300 pieces fast.

### 3.3 Images
- Images are landscape 3:2 by default, which suits an iPad and a desktop screen held landscape.
- **Portrait images (2:3) are allowed as an option.** The manifest marks each image `landscape` or `portrait`, and the pipeline (§8.4) crops to match. The grid formula in §3.1 works for either shape: a portrait 150 is 10 × 15. A portrait puzzle on a landscape screen just has more empty table at the sides, and it fits well on an iPad held upright. Proposed for phase 6, unless we add a few earlier.
- The puzzle uses an image 2400 px on its long edge. A 300-piece puzzle then has pieces about 115 px across at full size.

## 4. Screen layout

```
┌──────────────────────────────────────────────┐
│ ☰  Title of image               👁  ⤢        │  slim top bar
│                                              │
│        ┌───────────────────────┐             │
│        │   puzzle frame        │   table     │  the table: pan + zoom
│        │   (faint outline)     │             │
│        └───────────────────────┘             │
│                                              │
├──────────────────────────────────────────────┤
│ ◀ [▢][▢][▢][▢][▢][▢][▢][▢][▢][▢][▢] ▶  Edges │  tray: scrolls sideways
└──────────────────────────────────────────────┘
```

- **Top bar:** new puzzle, reference picture 👁, Fit ⤢, Settings ⚙ (credits join it in phase 4).
- **Fit (and the starting view)** fits the frame plus any loose pieces on the table, with a small margin. It doesn't fit the whole table, which is mostly empty. With the tray layout and nothing on the table yet, the frame fills the screen. Zooming out still shows the whole table.
- **Backgrounds (Settings):** Linen (default), Sage, Sky, Blush, all light, and Slate (dark). Each sets the table, tray, top bar, cards and buttons. Each has a frame colour that contrasts clearly with its table, plus a firm frame edge and a soft shadow. The choice is remembered. If the timer setting is on, a small timer readout with pause sits here as well.
- **Timer:** off by default, because the game is meant to be relaxing. A setting turns it on. Time played is always recorded in the save, so turning the timer on mid-puzzle shows the true time. With the timer off, no time is shown anywhere, the finish card included.
- **Table:** most of the screen. The puzzle frame sits in the middle as a faint outline. Pieces can go anywhere on the table, inside or outside the frame.
  - **Zoom and pan:** on the iPad, pinch to zoom; drag with one or two fingers on empty table to pan. On desktop, **Ctrl + scroll wheel** zooms around the pointer (a trackpad pinch does the same), the plain scroll wheel pans, and dragging an empty part of the table pans. The keys + / − zoom and 0 fits the table. Zoom goes from "whole table fits" up to about 3×, or further when that still leaves pieces small.
- **Tray (ribbon):** a strip along the bottom holding pieces not yet on the table, at a fixed size so they're easy to grab.
  - Swipe or the mouse wheel scrolls it sideways, with momentum. The ◀ ▶ buttons move a page at a time.
  - Dragging a piece up out of the tray puts it on the table; a sideways swipe scrolls instead. Dropping a single loose piece on the tray sends it back to where it was dropped. A joined group can't go back: dropped on the tray, it stays on the table just above it.
  - The **Edges** toggle shows only edge pieces. The order is shuffled at the start and then stays the same.
- **Start layout (player's choice on the start card, remembered for next time):**
  - **Tray:** every piece starts in the tray and the table is empty. This is the default.
  - **Scattered:** every piece starts face up on the table around the frame, within 30% of the frame's size on each side, like tipping out the box. There's no tray in this layout and the table gets the whole screen.
- **Reference picture (👁):** a floating panel with the full picture. It can be dragged and resized, and is hidden or shown by the button. As a setting, a faint "ghost" of the picture can also be shown inside the frame **(builder's call: default off)**.
- **Orientation:** the layout is designed for a landscape screen. In portrait it still works, with the same layout; portrait images (§3.3) suit it best.

## 5. Play

- **Drag:** a press on a piece picks up that piece, or the whole group if it's joined. The topmost piece under the finger wins. A dragged piece lifts slightly (shadow) and moves to the top.
- **Join:** when a piece or group is dropped with a correct neighbour within a snap distance (≈ 20% of a piece's width, in screen terms, **builder's call to tune**), they snap together and become one group. One drop can make several joins.
- **Place:** when a piece or group is dropped within snap distance of its true place in the frame, it locks into the frame and can no longer move. Edges and corners lock the same way as any other piece.
- **Feedback:** a short click sound and a brief glow on a join or a lock. A sound on/off switch lives in settings.
- **Finish:** when every piece is locked, the picture flashes once, then a card shows the image name, piece count, its credit (and the time taken, only if the timer is on), with "New puzzle" and "Admire" (hide the card).

## 6. Choosing a puzzle

- **Picker screen:** category tabs (§8) then a grid of thumbnails. Choosing a thumbnail shows a larger preview, the credit, the piece-count choice (§3.1) and the start layout (§4), then **Start**.
- **Resume:** when a save exists the app opens straight into it. The picker shows a "Continue" card at the top.
- The picker opens on the last category used. **Back** on the start card returns to the picker. A short "Getting the picture ready…" card shows while a picture downloads. If the download fails, a message says so; a saved game is kept for next time.
- **Replace:** starting a new puzzle while one is in progress asks "Replace your puzzle in progress?".

## 7. Saving

- One save slot in `localStorage`, under the key `jigsaw.save.v1`.
- Contents: save version, image id, target and real piece counts, grid, seed, each piece's state (`tray` with its tray position / `table` with x, y / `placed`), groups, table zoom and pan, time played.
- Saved after each drop, each tray change and each zoom or pan, at most once a second (always including the latest change), and at once when the page is hidden (`visibilitychange`, `pagehide`).
- The view is saved as the world point at the centre of the table area plus the zoom, so it comes back sensibly even if the window size has changed.
- Positions are stored to 0.1 px. Placed pieces are put back exactly in place on load.
- A finished puzzle clears the save: there's nothing to resume, so the next visit opens the start card.
- If saving fails (storage full or blocked), a notice says so. Play carries on.
- A save that can't be read, or whose image id is no longer in the library, is set aside under `jigsaw.save.broken` and the app opens the picker. It doesn't crash.
- Settings (start layout, background, sound, ghost image, timer) are saved separately under `jigsaw.settings`.
- Size check: 300 pieces is about 15 KB of JSON, far below the limit.

## 8. Image library

### 8.1 Categories
Nature · Landscapes · Cityscapes · Animals · Art (paintings) · Space

### 8.2 Size
120 images in the end (20 per category). The first release ships with about 10 per category, and the rest are added in a later phase.

### 8.3 Sources and licences
Allowed licences: **public domain, CC0, CC BY** (credit shown in the app), and the **Pexels** and **Unsplash** licences (free to use; credit given anyway).
Not allowed: **CC BY-SA** (cutting the picture up could count as an adaptation, which would have to carry the same licence), **NC** (non-commercial) and **ND** (no adaptations) licences, and anything with an unclear licence.

| Source | Good for | Licence |
|---|---|---|
| National Gallery of Art (US) | Art | CC0 |
| Rijksmuseum API | Art, some cityscapes | CC0 |
| NASA image library | Space | Public domain (no NASA logos used as branding) |
| Wikimedia Commons (Featured / Quality images) | Nature, Landscapes, Cityscapes, Animals | PD, CC0 or CC BY only |
| Pexels, Unsplash | Nature, Landscapes, Cityscapes, Animals | Their own licences |

What makes a good puzzle picture: lots of detail across the whole picture, varied colour, few large plain areas (sky, sea, walls), sharp at 2400 px wide, no text, no recognisable people as the subject, no logos or brands.

### 8.4 Pipeline
- `images/manifest.json` in the repo lists every image: id, title, category, source URL, creator, licence, licence URL, credit line, crop box.
- `scripts/images/find_candidates.py` searches Wikimedia Commons categories and the NASA image library, keeps only allowed licences and pictures big enough for a 2400 × 1600 crop, and makes a numbered contact sheet to choose from.
- `scripts/images/build_images.py` downloads each picture in the manifest (from Commons at just the size needed), crops it to 3:2 (the centre, or the entry's `crop` box), and makes:
  - `public/images/puzzle/<id>-<hash>.webp`, 2400 × 1600, quality 82 (stepped down to 66 to stay near 1 MB for very detailed pictures);
  - `public/images/thumb/<id>-<hash>.webp`, 480 × 320;
  - `src/images/catalogue.json`, which the app imports.
- The script refuses any entry whose licence isn't on the allowed list, and any crop smaller than 2400 × 1600.
- The hash in each file name changes when the picture does, so the files are cached for a year. The processed files are committed (about 40 MB for 60 pictures); the downloaded originals are not (`images/.cache/`).
- Portrait (2:3) is left for phase 6.
- **Credits** screen in the app: every image's credit line, licence and source link.

## 9. Technology

- **Vite + TypeScript**, Vitest for unit tests, Playwright for end-to-end tests, the same as Disc Drop.
- **Rendering:** plain Canvas 2D. Each piece is pre-cut to its own bitmap, so a frame is at most ~300 `drawImage` calls, which a browser handles easily, and redrawing only happens when something changes. Hit testing uses each piece's `Path2D`, so a press only picks a piece when it's on the piece's real shape. Pixi.js v8 is the fallback if zooming at 300 pieces turns out slow on a real iPad (decided in phase 1, see §13).
- **Input:** Pointer Events with pointer capture, `touch-action: none` on the table and tray, and Safari's own pinch zoom and double-tap zoom blocked, so a drag never scrolls or zooms the page.
- **iPad:** a web-app manifest and Apple meta tags, so "Add to Home Screen" opens full screen with no browser bars.
- **Full screen in Safari:** iPadOS Safari ends full screen on a swipe down from the top edge, and a page can't stop it. When that happens on a touch screen, a tip says how to go back and suggests the home-screen app, which is the recommended way to play on the iPad.
- **Code layout (builder's call):** `geometry/` (grid, edges, shapes: pure functions, unit tested), `state/` (pieces, groups, snapping, save/load: pure, unit tested), `render/` (Pixi), `ui/` (picker, menus, tray).

## 10. Testing

- **Unit:** grid sizes for every count (§3.1), matching edges between neighbours, the same seed giving the same shapes, snap and join rules, group merging, the save round trip, and broken-save handling.
- **End-to-end (Playwright):** Chromium, Firefox (Steve's desktop browser) and WebKit with iPad emulation. Pick an image → start 50 pieces → drag pieces from the tray → join → place → reload → the state is unchanged → finish the puzzle using a test helper.
- **Real iPad check** before each release: dragging with a finger, pinch zoom, tray scrolling, Add to Home Screen.

## 11. Hosting

- `https://jigsaw.aws-playground.net`. A private S3 bucket `jigsaw-aws-playground` (eu-west-2) behind CloudFront with OAC, an ACM certificate in us-east-1, and a Route 53 alias. This is the same setup as Disc Drop.
- `scripts/deploy.sh` is copied from Disc Drop: hashed `assets/` and `images/` cached for a year, `index.html` with no-cache.
- **Steve does this:** widen the `claude-code` IAM user's policy to cover the new bucket and subdomain (or add a `ClaudeCodeJigsaw` policy). Claude can't change IAM.

## 12. Phases

1. **Core:** one built-in image, puzzle generation, table with drag, join and place, finish. Unit tests for geometry and state.
2. **Table and tray:** tray ribbon with scrolling and the Edges filter, zoom and pan, the reference picture.
3. **Saving:** save and resume, the broken-save path, the replace prompt.
4. **Library:** manifest, fetch script, picker screen, credits, the first ~60 images.
5. **Polish and release:** sounds, finish card, timer, home-screen app, e2e on all three browsers, real iPad check, AWS setup and first deploy.
6. **Fill the library** to 20 per category, including some portrait images (§3.3).

## 13. Decisions log

- 2026-12-26: the six categories in §8.1 are agreed. Timer off by default, with a setting to turn it on. 3:2 landscape is the default, and portrait images are allowed as an option.
- 2026-12-26 (phase 1, builder's call): Canvas 2D instead of Pixi.js (§9). It's simpler, has no WebGL quirks in headless test browsers, and pre-cut bitmaps keep it fast. Revisit if phase 2's zoom is slow on the iPad.
- 2026-12-26 (phase 1): there's no tray yet, so a new puzzle scatters its pieces on the table around the frame. Phase 2 moves them into the tray.
- 2026-12-26 (Steve, after phase 1): the player chooses a start layout, Tray or Scattered (§4), because scattering is how a real jigsaw is done. Desktop zoom is Ctrl + scroll wheel (§4).
- 2026-12-26 (Steve, phase 2 feedback): Fit was wasting space, so it now fits the frame and loose pieces (§4). Too dark, so there are light backgrounds with a choice and Linen is the default (§4). The frame lacked contrast, so it now has a per-background frame colour, edge and shadow (§4). Pieces are scattered closer to the frame (§4).
- 2026-12-26 (phase 3, builder's call): a finished puzzle clears the save, so a reload opens the start card instead of the finished picture. Zoom and pan are saved too.
- 2026-12-26 (phase 4, builder's call): the image scripts are Python (Pillow) rather than TypeScript. The Met's search API is retired and the Art Institute of Chicago API refused automated requests, so Art comes from public-domain paintings on Wikimedia Commons. Processed images are committed to the repo with content-hashed names. Saves name the picture by id, so a re-cropped picture still resumes (the pieces are cut from the new image).
- 2026-12-26 (phase 5, builder's call): sounds are made in code with Web Audio (no sound files): a light click on a join, a deeper one on a lock, a chime at the finish. On by default; the switch is in Settings. The timer's pause shows a "Paused" card over the table, so the clock can't run on while you play. Steve confirmed on the real iPad that the swipe down from the top ends Safari's full screen; it can't be blocked, so the app shows a tip instead.
