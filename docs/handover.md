# Handover: echulchul.art rebuild (Wagtail → lightweight static site + local admin)

> For a Claude Code session. Start with **Phase 1 (prototype)**. Don't run the migration or touch the production server until the prototype has been reviewed.
> Owner: Hiri (data scientist / experimental musician, Berlin). Prefers concise, step-by-step guidance and feel-based iteration over heavy upfront theory: show things early and tweak by eye.

---

## 1. Goal in one paragraph

Rebuild **echulchul.art**, an art collective's portfolio, as a **static site with no database**. All content lives as folders of Markdown and media in a git repo. Hiri edits through a **small local-only admin app** that runs on one computer (two user accounts) and publishes by pushing to GitHub. The site needs **templates plus layout freedom**: a "free canvas" block where hand-drawn lettering, text, images and links can be dragged anywhere over an image, video or live sketch background, with Ohii Katya's site (https://www.ohiikatya.com/) as the reference. It also needs room for **interactive JS pages** (p5.js, three.js, shaders, Tone.js, sliders). It should be simpler than the current site, have fewer navigation links, cost nothing apart from the domain, and be secure.

---

## 2. What exists today (current site)

**Repo:** GitHub `hirbodk/echulchul.art` (the server uses an SSH remote). Cloned on the server at `~/echulchul.art`.

**Stack**
- Wagtail 7.3 on Django 6.0, Python 3.12
- MySQL in production via PyMySQL (not mysqlclient); `production.py` must start with the PyMySQL version-spoof lines. SQLite locally.
- Settings split: `base.py`, `dev.py`, `production.py`. Secrets (`SECRET_KEY`, `DB_*`) live in `.env` on the server and are loaded with python-dotenv.
- Frontend: Django templates, hand-written CSS at `echulchul/static/css/main.css`, GLightbox for fullscreen images.

**Hosting:** Namecheap shared hosting (cPanel, LiteSpeed, CloudLinux Python Selector)
- SSH: `ssh -p 21098 echumggg@echulchul.art`
- The Python app serves the main domain `echulchul.art`. `test.echulchul.art` has been removed from `ALLOWED_HOSTS`.
- **Old WordPress** is at `legacy.echulchul.art`, in a folder outside `public_html`.
- Deploy flow: push locally, then on the server `git pull`, run `migrate` / `collectstatic` if needed, then `touch ~/echulchul.art/tmp/restart.txt`. Use the cPanel venv `~/virtualenv/echulchul.art/3.12/`.
- Known pitfalls: `passenger_wsgi.py` is committed in git (recreating the app in cPanel overwrites it with a broken stub). It needs `SetEnv VIRTUAL_ENV` in `public_html/.htaccess`, which comes from `cloudlinux-selector set --env-vars`.
- `STATIC_ROOT=public_html/static`, served directly by LiteSpeed (whitenoise was removed). `MEDIA_ROOT=public_html/media`.
- Logs: `~/echulchul.art/django_error.log`, `stderr.log`

**Models** (`portfolio/models.py`; home in `home/models.py`)
- `HomePage`: tagline, intro, editable nav links (`HomePageLink`)
- `AboutPage`: a single page with photo and body
- `PeopleIndexPage` → `PersonPage` (role, photo, bio); also lists that person's collections and projects
- `CollectionIndexPage` → `CollectionPage` (description, `people` M2M) → `ProjectPage` (description, `people` M2M) → `ArtPiecePage` (thumbnail, `artists` M2M, body StreamField)
- StreamField block types: **image, text, audio URL, SoundCloud URL, raw embed** (the raw embed was meant for p5.js)
- A project belongs to exactly one collection (via the page tree). A collection can have several people.
- Planned v2 (never built): **Events** (poster, info, calendar link)

**Current design** (carry it over as the starting theme; Hiri may change it)
- Dark, experimental, literary. Background `#0a0a08`, off-white text, warm tan accent, subtle grain.
- Fonts: IM Fell English (titles), Cormorant Garamond (body), Courier Prime (labels/nav), all free Google Fonts.
- Images are grayscale until hover. The header is a fixed frosted bar. Collection pages show projects as rows of thumbnails, and text pieces show an excerpt.

**Content status:** most collections and pages had **not** been filled in yet. Images from the old WordPress site still need to come over (download a zip of them).

**Old open items that the new setup makes unnecessary**
- Bulk upload asking for a title per image → filenames become titles.
- `WAGTAIL_TRASH_ENABLED` (unverified setting) and a mysqldump cron job → git history replaces both.

---

## 3. Decisions made

| Area | Decision |
|---|---|
| Architecture | Static site, **no database**. Content = folders of Markdown + front matter + media in git. |
| Generator | **Astro**, using content collections with schema validation and `reference()` for relations |
| Admin | **Our own small local admin app**, bound to `127.0.0.1` only, never deployed. Used from **2 user accounts on 1 computer**, each with its own clone of the repo. |
| Sync | The admin runs `git pull` when it opens; **Publish** = commit + push. Conflicts are surfaced, never silently overwritten. |
| Hosting | Static output. Serve it from Namecheap `public_html` **or** Cloudflare Pages (free). See open question Q1. |
| Layout freedom | A **free canvas** block: positioned items over a background, with an optional separate phone layout. |
| Templates | **Block-based pages.** A "template" is a starting set of blocks, which can then be added to, removed or reordered per page. |
| Lettering | Hand-drawn words as **SVG** (scan → Inkscape Trace Bitmap). Colour is set in CSS via `currentColor` so one drawing works in any colour. |
| Interactive work | A **sketch** block (self-contained HTML in a sandboxed iframe, lazy-loaded, still image as fallback), sketches as canvas backgrounds, and fully custom code pages. |
| Navigation | **Fewer links, simpler structure** than the current site. |
| Big media | Images in git are fine. **Video and large audio go to Vimeo / SoundCloud or object storage (e.g. Cloudflare R2), not the repo.** |
| Migration | A one-off script exports Wagtail content to the new folder format (Phase 3). |
| Cost | Free, apart from the domain. |

---

## 4. Target architecture

### 4.1 Repo layout (proposal; adjust if something reads better)

```
echulchul-site/
  site/                      # Astro project (public website)
    src/
      content/
        people/<slug>/index.md (+ photo)
        collections/<slug>/index.md
          projects/<slug>/index.md
            pieces/<slug>/index.md + images/
        events/<slug>/index.md        # v2
        pages/about.md, home.md
      blocks/                # one component per block type
      layouts/
      styles/theme.css       # colours, fonts, spacing tokens
    public/lettering/*.svg
    public/sketches/<slug>/index.html
  admin/                     # local admin app (Node, localhost only)
  migration/                 # one-off Wagtail export script
  docs/
```

Decide during Phase 1 whether nested folders or flat collections with a `collection:` / `project:` reference field work better with Astro. Flat with references is probably simpler; the URLs can still be nested.

### 4.2 Content model (front matter sketch)

```yaml
# collections/<slug>/index.md
title: …
people: [hiri, setayesh]          # references → people
description: …
cover: cover.jpg
blocks: [...]

# pieces/<slug>/index.md
title: …
project: <project-slug>
artists: [hiri]
year: 2025
thumbnail: thumb.jpg
template: performance             # which starting block set was used
blocks: [...]
```

Relations are slug lists, validated at build time, so a misspelled name fails the build. Reverse lists (a person's collections and projects) are computed at build time.

### 4.3 Block types (v1)

- `canvas`: free layout (see 4.4)
- `text`: Markdown, plus options for alignment, width and colour
- `image`: one image, with an option for full-bleed or contained width
- `gallery`: single column (Katya style) or grid, with a GLightbox fullscreen view
- `video`: Vimeo/YouTube embed, or a self-hosted file URL
- `audio`: URL, or a SoundCloud embed
- `credits`: label/value list
- `sketch`: sandboxed iframe for an HTML/p5.js piece. It loads lazily when scrolled into view and shows a still image on phones or if loading fails.
- `embed`: raw HTML (trusted content only)

Page templates are just preset block lists, e.g. **performance** (canvas hero, title, credits, gallery, video), **object** (image, text, gallery) and **text** (text). New block type = one component and one schema entry.

### 4.4 Free canvas spec

```yaml
- type: canvas
  aspect: 16/9              # or "viewport"
  background:
    kind: image | video | sketch
    src: bg.jpg
    poster: bg-still.jpg    # for video/sketch
  items:
    - type: drawing | text | image | link
      src: lettering/feast.svg
      text: …               # for text items
      link: /works/feast
      x: 42%   y: 30%   width: 18%   rotate: -6   z: 2
      color: "#d9c9a3"
      mobile: { x: 10%, y: 20%, width: 60% }   # optional override
```

- Positions are **percentages of the canvas**, so the layout scales with the screen.
- **Phones:** use the `mobile` override if it's set. Otherwise either scale everything down or stack the items in a column; choose per canvas with `mobileMode: scale | stack`.
- The home page is one big canvas. Project pages can start with one.
- Items use `aria-label` / `alt` text so the hand-drawn navigation stays accessible (the reference site doesn't do this; we should).

### 4.5 Local admin app

- Node app (e.g. a small Express/Hono server, or Astro in server mode) **listening on 127.0.0.1 only**. It reads and writes the content folders directly. No auth is needed because it's local.
- Screens:
  1. **Project list** → "New" → choose a type (collection / project / piece / person / event) and a template
  2. **Page editor:** front matter fields, a block list (add, reorder by dragging, delete), image drag-and-drop with bulk add (titles taken from filenames), and image resizing/optimisation on import
  3. **Canvas editor:** the background with items on top. Drag to move, use handles to resize and rotate (via **Moveable.js**, MIT licence), toggle between desktop and phone views, and add a lettering SVG from a library panel. Saves positions to front matter.
  4. **Preview:** the live Astro dev server shown alongside the editor
  5. **Publish:** `git pull --rebase`, then commit (with an auto message) and push. Show conflicts clearly.
- Two OS accounts on one machine: each has its own clone, and each needs GitHub access (a collaborator account or its own SSH key).

### 4.6 Deploy

- `astro build` produces `dist/`.
- **Option A, Cloudflare Pages:** connect the repo, and every push builds and deploys automatically. Point DNS at Cloudflare.
- **Option B, Namecheap:** a GitHub Action builds and uploads `dist/` to `public_html` over SSH/rsync (secrets kept in GitHub Actions). Or a simple deploy script run from the admin.
- Either way: HTTPS (AutoSSL or Cloudflare), plus optional security headers (CSP, `X-Content-Type-Options`, `Referrer-Policy`, `frame-ancestors`).

---

## 5. Migration (Phase 3, one-off)

**Approach:** a Django management command run inside the existing Wagtail project, against a copy of the production database (a MySQL dump loaded locally, or run on the server with read-only intent).

1. Walk the page tree using the Wagtail models (`.specific`).
2. For each People / Collection / Project / ArtPiece / About / Home page, write `index.md` with the front matter mapped as in 4.2.
3. Turn M2M fields (`people`, `artists`) into slug lists.
4. StreamField → `blocks`:
   - image → `image` (copy the **original** file from `media/original_images/` and skip the renditions)
   - text (rich text) → Markdown. Resolve `<embed embedtype="image" id=…>` and `<a linktype="page" id=…>` to paths.
   - audio URL / SoundCloud → `audio`
   - raw embed → `embed`, or `sketch` if it's p5.js
5. Copy thumbnails and photos into the page folders with sensible filenames.
6. Write `redirects` (old URL → new URL) in a form the chosen host understands (`_redirects` for Cloudflare, `.htaccess` for LiteSpeed).
7. Write a report: pages exported, missing images, unknown block types.
8. Review manually afterwards. Because most content was never filled in, consider **starting fresh** if the export turns out tiny.

Needed from Hiri: access to the repo (`models.py` is in it), a DB dump, and the `media/` folder (or SSH access to fetch them).

**Also migrate:** the WordPress images (unzip into the right piece folders; the admin's bulk add handles titles).

---

## 6. Security checklist

- [ ] The admin binds to `127.0.0.1` only. It is never deployed and has no network exposure.
- [ ] No secrets in the repo. Deploy secrets go in GitHub Actions or Cloudflare settings.
- [ ] 2FA on GitHub, Namecheap/cPanel and Cloudflare.
- [ ] **Delete the old WordPress install (`legacy.echulchul.art`), or freeze it as static HTML.** It's the biggest current risk because it shares the cPanel account.
- [ ] After cutover, remove the Wagtail Python app, its `.env`, the MySQL database and the cPanel Python app config. Keep a final DB dump offline.
- [ ] HTTPS on, plus security headers.
- [ ] Sketches load in `<iframe sandbox="allow-scripts">`. Raw embeds are for trusted code only.
- [ ] No contact forms, so no form spam. Show an email address, lightly obfuscated if wanted.

---

## 7. Phases

1. **Prototype (start here)**
   - Scaffold the Astro site and the theme from the current design tokens.
   - Create 2–3 sample pieces with placeholder images, one collection, two people and an about page.
   - Build the core blocks (`text`, `image`, `gallery`, `credits`, `video`, `audio`).
   - Render the **canvas** block on the home page with a few placeholder SVG words. Positions can be edited by hand in YAML at this stage.
   - Add one **sketch** block with a simple p5.js demo.
   - Run it locally and review the look with Hiri. Iterate by eye.
2. **Admin v1:** project list, page/block editor, image import, canvas drag editor, Publish.
3. **Migration:** export script, WordPress images, redirects.
4. **Deploy and cutover:** choose a host, set up CI, point DNS, check, then clean up the old Wagtail and WordPress installs (security checklist).
5. **v2:** Events (poster, info, generated `.ics` calendar file), more block types, lettering library, animated "being drawn" SVG effect, and other ideas.

---

## 8. Open questions (decide as we go)

- **Q1 Hosting:** Cloudflare Pages (simplest, with auto deploys) or keep Namecheap `public_html` (an Action uploads the build)? Either way the domain stays at Namecheap.
- **Q2 Navigation:** which few links stay? (Probably Works/Collections, People, About, plus Events in v2.) Hand-drawn SVG nav or plain type?
- **Q3 Design direction:** keep the current dark literary theme as is, or move toward the Katya-style collage look? Most likely the current theme with canvases where wanted.
- **Q4 URL structure:** `/collections/<c>/<project>/<piece>` vs. flatter `/works/<piece>`. This affects the redirects.
- **Q5 Content structure:** keep the full Collection → Project → Piece hierarchy, or simplify it, given the wish for something simpler?
- **Q6 Media hosting:** where self-hosted video and audio live (R2 vs. Vimeo/SoundCloud only).
- **Q7 Second editor:** whose GitHub identity does the second OS account use?
- **Q8 Migrate or start fresh:** decide after seeing how much real content exists in the Wagtail database.
- **Q9 Admin tech details:** a separate Node server, or the editor built into Astro's dev mode? Pick whichever is simplest to maintain.
- **Q10 Image pipeline:** optimise at import (sharp) vs. at build (`astro:assets`). Probably both: resize large originals on import, generate responsive sizes at build.

## 9. Ideas parked for later

- Lettering drawn on as an SVG stroke animation
- Sketch-driven home background (reaction-diffusion or turbulence sims) with the titles floating on top
- Audio-reactive pages (Web Audio / Tone.js)
- Exporting the admin as a desktop app

## 10. Working style notes for the Claude Code session

- Show visible results early: run the dev server and give Hiri screenshots or a local URL.
- Keep dependencies minimal and stick to open-source licences (MIT etc.).
- Explain steps concisely and one at a time.
- Don't touch the production server, the DNS or the database without asking first.
