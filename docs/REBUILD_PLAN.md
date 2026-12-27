# echulchul.art rebuild — plan

Living document. Rough sketch first; each step gets its details filled in when we reach it.
Source brief: the handover doc (copy it to `docs/handover.md` for reference).

## Ground rules

- **Same repo, isolated folders.** New work lives in `site/`, `admin/`, `migration/`, `docs/`. Django files on `main` are not deleted or moved until cutover (the server `git pull`s `main`).
- **Old site stays live** until cutover. No changes to the production server, DNS or database without asking first.
- **Real content = live production data** (MySQL on Namecheap). Pulled in Phase 4, not before.
- Show results early, iterate by eye.

## Overall sketch

```
 Phase 0  Setup ──► Phase 1  Decisions ──► Phase 2  Prototype ──► Phase 3  Staging preview
                                                  │                        │
                                                  ▼                        ▼
                                           Phase 4  Admin v1 ──► Phase 5  Migration (live data)
                                                                           │
                                                                           ▼
                                          Phase 6  Content review ──► Phase 7  Cutover ──► Phase 8  Cleanup ──► Phase 9  v2
```

| # | Phase | Outcome | Status |
|---|---|---|---|
| 0 | Setup | Folders, `.gitignore`, docs in place | ☑ |
| 1 | Decisions | Q4 URLs, Q5 structure, first lean on Q2/Q3 | ☑ |
| 2 | Prototype | Astro site running locally with sample content, blocks, canvas, sketch | ◐ first pass built, review by eye |
| 3 | Staging preview | Prototype viewable online, old site untouched | ☑ done; test.echulchul.art now forwards to echulchul.art |
| 4 | Admin v1 | Local editor: pages, blocks, images, canvas drag, Publish | ◐ built + tested; second OS account left |
| 5 | Migration | Live Wagtail content + WordPress images exported to new format, redirects | ☑ done (old content complete) |
| 6 | Content review | Content checked/filled on staging; decide migrate vs. fresh per item | ☐ |
| 7 | Cutover | New site serves echulchul.art, rollback ready | ☑ 2026-12-27, see `docs/CUTOVER.md` |
| 8 | Cleanup & security | Old Wagtail/WordPress/DB removed, Django code deleted from `main` | ☐ |
| 9 | v2 | Events, lettering library, animations, … | ☐ |

---

## Phase 0 — Setup

- [x] Create `site/`, `docs/` (others when needed)
- [x] Extend `.gitignore` (`node_modules/`, `dist/`, `.astro/`, `.DS_Store`)
- [x] Copy handover into `docs/handover.md`
- [x] Check Node version locally

_Details: TBD_

## Phase 1 — Decisions (short session, before building)

- [x] **Q5 content structure:** Project → Piece. Collections become optional tags (a project can have several).
- [x] **Q4 URL structure:** flat. `/works/<project>`, `/works/<project>/<piece>`, `/people/<slug>`, `/about`, `/collections/<tag>` (a list page per tag).
- [x] **Q2 navigation:** Works, People, About (+ Events in v2). SVG vs. plain type judged by eye in the prototype.
- [x] **Q3 design:** prototype the home page in **both** directions (current dark theme + canvases, and Katya-style collage), pick by eye.
- [x] Astro side: flat content collections linked by `reference()` (follows from Q5).

Resulting content model:

```
people/<slug>/index.md        title, role, photo, bio
collections/<slug>.md         title, description            (tags; optional pages)
projects/<slug>/index.md      title, people[], collections[], year, cover, blocks[]
pieces/<slug>/index.md        title, project, artists[], year, thumbnail, template, blocks[]
pages/home.md, about.md
```

Reverse lists (a person's projects/pieces, a collection's projects) are computed at build time.

## Phase 2 — Prototype

Run it: `npm --prefix site run dev` → http://localhost:4321

Notes from the first pass:
- Astro 7.5, Node ≥ 22. Deps: astro, sharp (images), marked (Markdown in blocks), glightbox. p5 vendored in `site/public/sketches/lib/`.
- Fonts are self-hosted at build (no Google requests from visitors, GDPR-friendly).
- Vimeo/YouTube/SoundCloud load only after a click (no third-party tracking on page view).
- Lettering: `site/src/lettering/*.svg`, inlined so `currentColor` works. Current ones are **placeholders** (font + wobble filter) until real traced drawings exist.
- Every front-matter field is validated; a wrong person/project slug fails the build.
- Sample content is marked SAMPLE; placeholder images are generated.
- `slides` block (Katya-style project pages): each slide fills the screen and scrolling settles on the next. Layouts: `full` (one photo, optional text on it), `split` (two photos), `text` (text panel + photo, can hold the title/credits). Per photo: `fit: cover|contain`, `focus`. Phones: halves stack, each still full-screen. Demo: Opening Ritual.
- Full-screen photos: a canvas with `aspect: viewport` fills the screen (home); any page (project, piece, about, home) can also set front matter `background: { image, dim, grayscale, blur }` for a fixed photo behind the whole page (demo: Night Garden).

- [x] 2.1 Scaffold Astro in `site/`, theme tokens from current design (colours, 3 fonts, grain, grayscale-until-hover)
- [x] 2.2 Content schemas (people, collections, projects, pieces, pages) with `reference()` validation
- [x] 2.3 Sample content: 1 collection, 2 people, 2–3 pieces, about page, placeholder images
- [x] 2.4 Page layouts + navigation
- [x] 2.5 Core blocks: `text`, `image`, `gallery` (+ GLightbox), `credits`, `video`, `audio`
- [x] 2.6 `canvas` block on the home page, placeholder SVG lettering, positions edited in YAML, mobile `scale | stack`. Build the home page in **two variants** (dark literary / Katya collage) to compare
- [x] 2.7 `sketch` block with a p5.js demo (sandboxed iframe, lazy, still fallback)
- [ ] 2.8 Review rounds by eye with Hiri

_Details: TBD_

## Phase 3 — Staging preview (old site stays live)

Options (decide here):
- **A. Cloudflare Pages preview URL** (`*.pages.dev`): connect repo, root dir `site/`. No DNS or server change. Free.
- **B. Namecheap subdomain** (e.g. `new.echulchul.art`): static folder in cPanel, upload `dist/`. Touches cPanel (ask first).

Either way: `noindex` meta / `robots.txt` on staging so search engines don't index it.
The choice here usually decides Q1 (final host) too.

**Chosen: B (Namecheap subdomain)**: everything stays on Namecheap, no new service.

How it works:
- Subdomain `test.echulchul.art` (cPanel), document root `~/test.echulchul.art/`. (First set up as `new.echulchul.art`; moved on 2026-12-11 because `test` already had a certificate.)
- The server builds the site itself (cPanel Node 22.24 at `/opt/alt/alt-nodejs22`), from its **own sparse clone** `~/echulchul-site` (only `site/`). The live Django checkout `~/echulchul.art` and `~/deploy.sh` are not touched.
- `~/deploy-new.sh` (copy of `deploy/deploy-new.sh`): fetch → if `main` moved: `npm ci` (only when the lockfile changed) → `SITE_NOINDEX=1` build → rsync `dist/` into the subdomain folder. A failed build leaves the previous version online. ~30 s.
- Cron every 5 minutes: `*/5 * * * * $HOME/deploy-new.sh >> $HOME/deploy-new.log 2>&1`. So Publish in the admin → online within ~5 min. Force a rebuild: `ssh … ~/deploy-new.sh --force`.
- Build with `SITE_NOINDEX=1` → noindex meta on every page + `robots.txt` `Disallow: /`.
- `site/public/.htaccess` (LiteSpeed): security headers (CSP, nosniff, referrer, permissions), 404 page, no folder listings; `sketches/.htaccess` loosens CSP for the sandboxed sketches. (`_headers` is kept for a possible Cloudflare host.)
- Disk: clone + node_modules ~250 MB, site ~7 MB.
- HTTPS: cPanel AutoSSL is off on this plan (`autossl: 0`); certificates come from the **Namecheap SSL** tool in cPanel (`ncssl`). `test.echulchul.art` reuses a stored Namecheap/Sectigo certificate, valid until **2027-03-01**. `.htaccess` redirects HTTP → HTTPS (except `/.well-known/`).
- Rehearsal for cutover (Phase 7): same script, pointed at `public_html`.

- [x] 3.1 noindex switch + robots.txt + security headers (`_headers` and `.htaccess`)
- [x] 3.2 Subdomain, server clone, build script, cron (2026-12-10)
- [x] 3.3 HTTPS: preview moved to test.echulchul.art (existing certificate), HTTP → HTTPS redirect

## Phase 4 — Admin v1

- [x] 4.1 Tech choice (Q9): **separate small Node server** (`admin/server.mjs`, `node:http`), bound to `127.0.0.1:4322`. Deps: yaml, sharp, moveable (all MIT/Apache).
- [x] 4.2 Project list + "New" (type + template: performance, object, text, empty)
- [x] 4.3 Page editor: front matter fields, block list (add / reorder by drag or arrows / delete), slides variants
- [x] 4.4 Image import: drag-and-drop or pick, bulk add, titles from filenames. Q10: **resize on import** (max 2400 px, JPEG q86, EXIF/GPS removed, orientation applied); the site makes responsive sizes at build.
- [x] 4.5 Canvas editor (Moveable.js): move / resize / rotate, arrow-key nudge, desktop ↔ phone (writes `mobile:`), add drawing / text / image, upload SVG (cleaned, black → currentColor)
- [x] 4.6 Live preview beside the editor (Astro dev server, started by the admin if needed)
- [x] 4.7 Sync & Publish: pull on open; Publish = build check → commit only content folders → `pull --rebase` → push; conflicts abort the rebase and name the files
- [ ] 4.8 Second OS account setup (Q7): see `admin/README.md`

How to use: `admin/README.md`. Tested: round-trip save of all entries (stable, style kept), create piece, photo import (4800 px with GPS → 2400 px, no EXIF), canvas drag/nudge/phone, Check, publish + conflict in a throwaway clone, host/origin/path-traversal checks.
Saving keeps the YAML's style and comments (the file is updated in place, not rewritten). Content files were normalized once to the YAML library's spacing (`{a: b}`), so later diffs show only real edits.

## Phase 5 — Migration (live data)

Done 2026-12-10, read-only on the server: `manage.py dumpdata` streamed to `migration/data/dump.json` and the 95 used originals rsynced to `migration/data/media/` (both gitignored, never committed; no user accounts exported).

Live content found: 2 artists (Setayesh, Hirbod), 14 artworks (all Setayesh), 158 images (95 used), 6 tags, 1 empty dynamic collection, 6 Wagtail redirects. Much smaller than the models suggest → migrated everything.

Mapping (`node migration/migrate.mjs`, re-runnable):
- Artwork → **project** (`/works/<same slug>/`; `words` → `night-quarters`), people `[setayesh]`, tags → collections.
- Body: rich text → `text` (Markdown), statement → `text`, runs of images → `gallery` (column) or `image`, YouTube → `video`.
- Photos copied like the admin imports them (≤2400 px, JPEG, metadata stripped) as `01.jpg`, `02.jpg`… Cover = first photo. Alt text = "<title>, image N" (to improve in review).
- Artist → person; **Hirbod → `hiri`** (name "Hiri"); role, photo, links (Instagram, email as shown on the old site).
- Prototype samples removed (Night Garden, Salt Archive and their pieces, sample tags/lettering). **Xatoxal kept**, tagged `clay`.
- Home canvas links now point at Faces, Baqarah, Golem (placeholder lettering).
- Redirects (in `site/public/.htaccess`): `/artists/…` → `/people/…`, `/works/?tag=x` → `/collections/x/`, `/works/?artist=x` → person, old Wagtail short links.

- [x] 5.1 Production data + media (read-only)
- [x] 5.3 Export script, report: 14 projects, 2 people, 95 photos, 0 missing, 0 unknown blocks
- [x] 5.4 Redirects
- [x] 5.5 WordPress images: not needed, Hiri confirmed the old content is complete (2026-12-10)
- [ ] 5.6 Review: alt texts, summaries, years, bios (empty on the old site), home/about text (still SAMPLE)

## Phase 6 — Content review

- [ ] Fill / fix content through the admin, review on staging
- [ ] Accessibility pass (alt / aria-labels on canvas items), mobile check

_Details: TBD_

## Phase 7 — Cutover

Server checkout state (checked 2026-12-10, read-only): HEAD `fc0ea20` = GitHub = local. Not in git, only on the server:
- `production.py`: `MEDIA_ROOT = '/home/echumggg/public_html/media/'` (live fix, uncommitted)
- modified tracked logs / `.pyc` files; untracked uploads in `~/echulchul.art/media/` (copy these in Phase 5)
- `stash@{0}` from July (old WIP on `ed35776`: trash setting, whitenoise, old hosts/paths), mostly superseded
→ a `git pull` on the server is fine as long as our commits don't touch those files.

- [x] Host: Namecheap (same server); cron build every 5 min (`~/deploy-new.sh` → `~/public_html`)
- [x] Tag `wagtail-final` + full cPanel backup (files + DB) in `~/backups/wagtail-2026-12-27/`, copy on Hiri's Mac
- [x] Switch: Wagtail app stopped (not deleted), old web files moved to the backup folder, static site in `public_html`
- [x] Verify: pages, old links, shortcuts, www → apex, HTTPS, headers, robots, 404
- [x] **Rollback** written (`docs/CUTOVER.md`) and rehearsed (app stop/start; `.htaccess` must be restored after start)

_Details: TBD_

## Phase 8 — Cleanup & security

- [ ] Remove Wagtail app, `.env`, MySQL DB, cPanel Python app config
- [x] `legacy.echulchul.art` (WordPress) removed 2026-12-11: files, database `echumggg_wp550` + user, certificate, stale Softaculous record (copy in `~/softaculous-record-backup-2026-12-11`). No backup kept (old content already migrated). Subdomain entry itself: remove in cPanel → Domains
- [ ] Delete Django code from `main` (history + tag keep it)
- [ ] 2FA on GitHub / Namecheap / Cloudflare; security headers; checklist from handover §6

_Details: TBD_

## Phase 9 — v2

Events (+ `.ics`), more blocks, lettering library, stroke-draw animation, sketch backgrounds, audio-reactive pages, admin as desktop app.

### Backlog: sketch (p5.js) with text over it

Two options, pick one later (est. ~1 h each):

- **A. Sketch as page background:** fixed behind the whole page, content scrolls over it. Admin: page **background** = photo *or* sketch, same **dim** slider.
- **B. Sketch section block:** a block where the sketch fills the screen (or a set height) with text on top, text position like slides.

Either way:
- Forward the mouse position to the sandboxed iframe (`postMessage`), so sketches like `drift` still react under the text.
- Phones show a still image by default (battery), with a per-page switch to live.
- Dim/scrim behind the text for readability.

---

## Decisions log

| Date | Decision |
|---|---|
| 2026-12-10 | Same repo, new work in isolated folders; Django untouched on `main` until cutover |
| 2026-12-10 | Real content = live production data; migration handled later (Phase 5) |
| 2026-12-10 | Prototype previewed on a staging URL/subdomain while old site stays live |
| 2026-12-10 | Q5: Project → Piece; collections are tags |
| 2026-12-10 | Q4: flat URLs under `/works/` |
| 2026-12-10 | Q2: nav = Works, People, About (+ Events v2) |
| 2026-12-10 | Q3: prototype home in both directions, choose by eye |
| 2026-12-10 | Q3 chosen: **variant A** (dark literary theme + canvases). Optional full-screen page background photos, Katya-style, per page |
| 2026-12-10 | Staging host: Namecheap subdomain (now `test.echulchul.art`), built on the server by cron, `SITE_NOINDEX=1` |
| 2026-12-10 | Q9: admin = separate small Node server on 127.0.0.1, never deployed |
| 2026-12-10 | Q10: images resized on import (2400 px, metadata stripped); responsive sizes at build |
| 2026-12-10 | Migration: each old artwork → a project under Setayesh; Hirbod → hiri; Xatoxal kept; samples removed |
| 2026-12-11 | Preview moved to `test.echulchul.art` (has a certificate until 2027-03-01); `new.echulchul.art` removed |
| 2026-12-11 | WordPress (`legacy.echulchul.art`) deleted without backup; content was already complete on the new site |
| 2026-12-27 | People get their own block page at `/people/<id>/` (canvas etc.; empty = classic page) plus a fixed `/people/<id>/works/` (profile + projects grid), linked by a Page · Works switch. New blocks: Works grid, Profile |
| 2026-12-27 | Site settings entry (`settings/site/index.md`): shortcuts (`/setayesh` → Astro redirects, checked against existing addresses) and favicon (SVG as is, PNG → 64 px + 180 px) |
| 2026-12-27 | Hide = one "hidden" checkbox for projects, pieces, people, pages (stored as `draft: true`); not built, still shown in the local preview with a note |
| 2026-12-27 | Cutover: echulchul.art serves the static site; Wagtail kept stopped with full backup, rollback in `docs/CUTOVER.md`; test.echulchul.art forwards to echulchul.art; Publish goes live directly |
| 2026-12-27 | `setayesh.echulchul.art` / `hirbod.echulchul.art` → people pages: cPanel subdomains sharing `~/subdomain-redirects/` (`deploy/subdomain-redirects.htaccess`); Let's Encrypt certificates via acme.sh on the server (Namecheap SSL only covers certificates already in the account) |
