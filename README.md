# The tree we all decorate · MYDES

A 3D Christmas tree that everyone decorates together, live at **https://bymydes.com**.

Visitors spin the tree, zoom in, tap any ornament to read its note, and hang one of their own:

- **Painted bauble**: paint with your finger; the drawing wraps onto the bauble. Colour, finish (shiny, matte, glitter), ribbon and cap.
- **Photo snow globe**: your photo under glass, with base colour and cap.
- **Name ornament**: a name lettered in script on a disc, gold or silver.
- **Shapes**: star, heart, gingerbread, candy cane or bell, with colour and finish.

Since 26 December 2026 the tree is a keepsake: visitors can spin it and read every note, but no new ornaments can be hung (the page hides the button and the database refuses them). Each ornament can carry a "From" name and a note of up to 120 characters. After choosing an ornament, the visitor taps a glowing spot on the tree to hang it. New ornaments appear for everyone in real time.

## How it is built

Static site, no build step. Three.js and supabase-js load from jsdelivr.

| Path | Purpose |
|---|---|
| `christmas2026/index.html`, `css/style.css` | Tree page and interface |
| `js/app.js` | Interface controller: picker, editors, placement, notes |
| `js/scene.js` | Renderer, bloom, camera, drag, pinch and tap handling |
| `js/tree.js` | Procedural fir tree, lights, topper and ornament spots |
| `js/ornaments.js` | 3D ornament builders |
| `js/room.js` | Room, Melbourne night views (CBD, Docklands), floor and gifts |
| `js/paint.js`, `js/preview.js` | Paint pad and ornament preview |
| `js/store.js`, `js/config.js` | Supabase storage, with a browser-only demo mode |
| `supabase/schema.sql` | Database, security rules and image bucket |
| `d07499018a01beb0dd259470c2949b04.txt` | IndexNow key. Lets the site tell Bing and other IndexNow search engines when pages change (`python3 tools/build-sitemap.py --ping`) |
| `favicon.ico`, `assets/apple-touch-icon.png` | MYDES "M" icon for the studio pages (the game pages keep their own icons) |
| `llms.txt` | Plain description of MYDES and its pages for AI search tools (ChatGPT, Perplexity and others). Update it when a service or page is added |
| `index.html`, `project.html`, `app.js`, `style.css`, `project.*`, `shared/` | MYDES studio website (the home page): pixel-field home, project pages at `/work/<slug>/` (older `/project?p=…` links still work), shared styles and scripts. `js/seasons.js` holds every seasonal date (banner, tree closing, paper-cut window). `shared/announce.js` runs the top banner: Little kitchen by default (and it quietly prefetches the game's 3D library so it opens faster), the paper-cut window from 13 January to the Lantern Festival 2027 |
| `christmas2026/index.html` | The communal Christmas tree page, at `bymydes.com/christmas2026/` (its scripts and styles stay in `js/` and `css/`) |
| `studio/` | Redirects from the old `/studio` addresses |
| `404.html` | Page-not-found page in the studio style |
| `sitemap.xml`, `robots.txt`, `tools/build-sitemap.py`, `.github/workflows/sitemap.yml` | Sitemap and one share page per published project (`work/<slug>/index.html`, with the cover and title in the share tags), rebuilt every hour and after each push |
| `admin/` | Admin area at `bymydes.com/admin`: sign-in (passkeys or PIN), studio projects editor, ornament and paper-cut lists. All pages share `admin/admin.css` |
| `supabase/admin.sql`, `supabase/passkeys.sql`, `supabase/functions/admin-auth` | Admin functions, passkey sign-in and sessions |

## Chinese New Year 2027: Window flowers

`/cny2027/` is a shared window of paper-cuts (窗花). Visitors fold red paper (4, 5, 6 or 8 ways), cut shapes freehand or with punches, unfold it, add a name and wish, and paste it into the next free pane. It is open to search engines and in the sitemap; the studio banner starts pointing to it on 13 January 2027.

- `js/cny/cut.js`: the paper-cut format and renderer. A paper-cut is saved as its fold count plus its cuts; drawing repeats every cut 2n times (turned and mirrored).
- `js/cny/editor.js`: the cutting tool. `js/cny/wall.js`: the window wall (24 panes per window; a new window appears when one fills). `js/cny/app.js`: the page.
- `supabase/cny.sql`: tables `papercuts` and `papercut_reports`, with the same rules as the tree (anyone can add or report, three reports hide one, at most 30 a minute). The database checks every paper-cut's shape.
- Add `?demo` to try it with this browser's storage instead of the real window.
- Music: "Chinese Music" by HitsLab (Pixabay, item 625342), trimmed and levelled like the Christmas track (`assets/cny-music.mp3`). `js/music.js` serves both pages; each page names its track on the button (`data-src`).
- Dates, all automatic: the studio banner switches from Little kitchen to the window on 13 January, and back to Little kitchen after the Lantern Festival; the lights come on for everyone on New Year's Eve (5 February, from 6pm); after the Lantern Festival (closes 21 February 00:00 Melbourne) the page becomes a read-only archive and the database stops accepting new paper-cuts.
- Moderation: `/admin/papercuts.html`, linked from the admin home.
- Share image: `assets/cny2027-share.jpg` (1200×630).

## Little kitchen

`/kitchen/` is a small, casual 3D cooking game. Visitors pick a dish, cook it in about six touch steps on a round table (stir, drag, tap, press and hold), choosing their own ingredients and amounts and watching the heat, then eat it or wrap it as a gift link for someone.

- `js/kitchen/scene.js`: the three.js table, camera, tweens and picking. `js/kitchen/models.js`: shared objects, all made in code (no model files). `js/kitchen/app.js`: the page, menu, gift links and eating.
- Each dish is one module (`js/kitchen/dumplings.js` and so on) registered in `DISHES` in `app.js`. A dish exports `id`, `name`, `blurb`, `color` (menu tile), `piece` ("Tap a dumpling"), optional `noun` (for "cooked you …" when lowercasing the name is wrong), `ready`, `wrapHint`, `openHint`, optional `photo(d)` (the object the menu picture frames; default: the biggest thing on the table), and the functions `setup`, `steps`, `serve`, `setupServed`, `wrap`, `unwrap`, `eatables` and `bite`. Every step has a skip ("Do this step for me").
- Toppings: once a dish is ready, a tray of extras appears above the buttons. Tapping one drops a portion on the food. After that, tapping or dragging over the food adds more where the finger goes, shaking the phone scatters a few, and Undo takes back the last go. The models and each dish's tray are in `js/kitchen/extras.js` (`TOPPINGS`, `MENU`). Placing, undo, riding along when a piece is eaten or packed, and saving to gift links are in `js/kitchen/garnish.js`. A portion sits on whatever it landed on. When eating starts, any portion left on a plate or broth moves onto the nearest piece, so it is eaten with that piece. Add new topping ids at the end of `TOPPINGS`, because gift links name toppings by their position in that list.
- Real cooking (`js/kitchen/heat.js` and the `ui` object in `app.js`): dishes are played like real cooking, not a fixed recipe.
  - `ui.heat({ food, kind, ruin, cookS, goodS, overS, objects, action, plural?, ruinTitle?, look? })`: food cooks in real time and a gauge runs from raw to just right to overdone. The cook takes it off with the button or a gesture. Left too long, it is ruined: it goes in a bin and the dish starts again.
  - `ui.amount({ label, ideal })`: a free amount with the band that works. Going past it is never blocked.
  - `ui.choices(items, pick)`: free ingredient picks during a step.
  - `ui.flaw(text)`: a mild mistake, listed on the ready card.
  - `ui.ruin({ title, hint, objects })`: a severe mistake (burst, overflowed, toppled): bin and restart.
  - "Do this step for me" only shows on steps that have a `skip`, and never while food is on the heat.
  - Mistakes carry on to later steps, for example overfilled dumplings burst in the steamer and too much stock makes mushy rice. `setupServed()` (gift links and menu pictures) is always the well-made version.
- `?dish=<id>` starts cooking straight away.
- Gift links carry the dish, names, note and up to 80 topping portions in the URL (`?gift=`), so nothing is stored. Opening one shows the note, uncovers the dish and lets the person eat.
- Share image: `assets/kitchen-share-2.jpg` (1200×630).

## Accessibility

Muted text on the studio and admin pages is `#6F695F` (4.8:1 on the cream paper) and orange text uses `--accent-ink` `#A24A1C` (5.3:1); the bright `#E0743A` is kept for pixels, dots and lines. Checked with axe-core on the home, project, 404, tree, paper-cut and admin pages: no contrast failures.

## Music

`/christmas2026/` plays "Christmas Music" by AtlasAudio (Pixabay, item 640694, Pixabay Content License) from `assets/christmas-music.mp3`, re-encoded to 96 kbps and levelled to about -18 LUFS. `js/music.js` tries to start it when the page opens. Browsers block sound until the visitor interacts, so it then starts on the first tap, drag or key press. The speaker button turns it off, and that choice is remembered on the device.

## Backend

Supabase project `mydes-tree` (ref `grjwmcjbyfbdjndjqpsw`, Singapore).

- `ornaments`: one row per ornament. One visible ornament per spot. Anyone can read visible rows and add new ones; nobody can edit or delete through the public key.
- `reports`: three reports hide an ornament for review.
- `ornament-images` bucket: public; images only; 1 MB per file.
- At most 30 new ornaments per minute across the whole site.

The anon key in `js/config.js` is public by design; the security rules above limit what it can do. The admin area is at `https://bymydes.com/admin/`. Sign in with a passkey (Face ID, Touch ID, a fingerprint or the device PIN) or, while it is turned on, the admin PIN. Signing in gives a 12-hour token kept for that browser tab only. New people or devices get a one-time invite code (valid 48 hours) from "People and devices". Once everyone has a passkey, PIN sign-in can be turned off there. The PIN is stored only as a hash in the database; after 10 wrong PINs in 15 minutes PIN sign-in refuses all attempts until the window passes (passkeys still work). A forgotten PIN can be reset with the query at the end of `supabase/admin.sql`.

Note: free Supabase projects pause after 7 days without activity. Upgrade the project, or visit the site at least weekly, to keep it running.

## Search

- `sitemap.xml` lists the home page, the seasonal pages and every published studio project (`/work/<slug>/`) with its cover image. The same job writes `work/<slug>/index.html` for each published project, so WhatsApp, Facebook and LinkedIn show that project's cover and title; until a new project's page exists, `404.html` sends `/work/<slug>/` to `/project?p=<slug>`. A GitHub Action rebuilds both every hour and after each push to `main`; run it now from the Actions tab (Sitemap > Run workflow) or with `python3 tools/build-sitemap.py`.
- The studio home has schema.org data for MYDES (Organization, WebSite, WebPage) and share tags with `assets/og-mydes.png`. Each project page adds a CreativeWork and breadcrumbs. Sample projects and missing projects are marked `noindex`. The Christmas tree uses `assets/christmas2026-share.jpg` and the paper-cut window uses `assets/cny2027-share.jpg` (both 1200×630). Project share pages carry each project's cover (see the sitemap note above).
- Submit `https://bymydes.com/sitemap.xml` in Google Search Console once the studio is at the site root.

## Local testing

Serve the folder with any static web server and open it. Add `?demo` to the address to keep ornaments in your own browser instead of the shared tree.

## Releasing

Run `python3 tools/bump-version.py` before committing a change to any script or stylesheet. It gives the files new `?v=` addresses in `christmas2026/index.html` and the `admin/` pages, so visitors get the update on their next load instead of a cached copy (GitHub Pages lets browsers reuse files for 10 minutes).

## Hosting

GitHub Pages serves the `main` branch root at `bymydes.com` (see `CNAME`). DNS is on Cloudflare.

© 2026 MYDES Design
