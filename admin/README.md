# echulchul admin

A small editor for the site's content, running **only on your own computer**.
It edits the files in `site/src/content` (Markdown + front matter), shows a live
preview, and publishes by committing and pushing to GitHub.

It has no login on purpose: it listens on `127.0.0.1` only and must never be
deployed or exposed to a network.

## Start it

Once (and after `git pull` brings new dependencies):

```bash
npm --prefix site install
npm --prefix admin install
```

Then:

```bash
npm --prefix admin start
```

Open http://127.0.0.1:4322. The admin starts the site preview (port 4321) by
itself if it isn't running. Stop with Ctrl+C.

## Using it

- **Left:** projects with their pieces, people, collections (tags), pages.
  `+` makes a new one. Pieces start from a template (performance, object, text, empty).
- **People pages:** each person has two pages. `/people/<name>/` is their **own
  page**: add blocks (canvas, text, slides, sketch…) to design it. With no blocks
  it shows the classic profile + works. `/people/<name>/works/` always shows the
  profile and the grid of projects. Once someone has blocks, both pages get a
  small **Page · Works** switch. **works page** (next to preview) previews it.
- **New blocks:** **Works grid** (projects of a person, everyone, or one
  collection; optionally the pieces too) and **Profile** (photo, name, role, bio,
  links). Both can go on any page; on a person's page "this page's person" is the default.
- **Hidden:** tick **hidden** on a project, piece, person or page to take it off
  the site without deleting it (greyed out in the list; untick + Publish brings it
  back). Pieces of a hidden project are hidden too. The admin preview still shows
  hidden pages, with a note. Links pointing at a hidden page (e.g. on a canvas or
  a shortcut) lead to "not found" until it is shown again.
- **Site settings** (bottom of the left list): **shortcuts** such as
  `/setayesh` → `/people/setayesh` (or to a full `https://…` link). Check refuses
  a name the site already uses (`works`, `about`, …). **favicon**: upload a square SVG or
  PNG (PNG also gives the iPhone home-screen icon); empty = the default icon. The live preview only picks
  up new shortcuts after a restart of the admin; the online site after Publish.
- **Middle:** the fields and the blocks. Click a block to open it; drag `⠿`
  or use ↑ ↓ to reorder. **Save** with the button or ⌘S.
- **Right:** live preview of the page (reloads after saving).
- **Photos:** in any image field, pick a photo from the page's folder,
  **upload…**, or drop a file on it. Galleries and slides take many photos at
  once (titles come from file names). Photos are resized to at most 2400 px,
  turned the right way up, and stripped of camera data (including GPS).
- **Canvas:** open a canvas block → **Open canvas editor**. Drag to move, use the
  handles to resize/rotate, arrow keys to nudge (Shift for bigger steps).
  **Desktop / Phone** switches which position you edit; phone positions are kept
  separately, and items without one stack in a column ("auto").
  **+ drawing → add SVG…** uploads a traced drawing; black lines become
  `currentColor`, so its colour can be set per item.

## Top bar

- **Sync**: get the latest from GitHub (also runs when the admin opens).
- **Check**: builds the site to catch mistakes (a missing photo, a wrong link
  to a person…). Shows the error if something is wrong.
- **Publish**: Check → commit the content folders (`site/src/content`,
  `site/src/lettering`, `site/public/sketches`) → sync → push. Nothing else in
  the repo is committed. **echulchul.art** rebuilds itself within about 5
  minutes of a push: Publish goes live.

If two people changed the same line, Publish stops and lists the file. Nothing
is overwritten: your change stays in a local commit. Ask for help merging.

## Two people on one Mac (Q7)

Each person gets their own macOS user account, their own copy of the repo and
their own GitHub login, so commits show who did what:

1. System Settings → Users & Groups → add a user (Standard is fine).
2. In that account: install Node 22+ and git (`xcode-select --install`),
   then sign in to GitHub (e.g. `gh auth login`) and clone the repo.
3. `npm --prefix site install && npm --prefix admin install`, then start as above.

Both accounts can run the admin, but not at the same time on the same ports.

## Notes for developers

- `server.mjs`: the API (no framework). Refuses requests whose `Host` isn't
  127.0.0.1/localhost (DNS rebinding) and changes whose `Origin` isn't the admin
  itself (other websites can't post to it). Collections are allow-listed, slugs
  are `[a-z0-9-]`, file paths can't leave the content folders.
- `lib/schema.mjs`: which fields the editor shows. Keep it in step with
  `site/src/content.config.ts` and `site/src/lib/blocks-schema.ts`; the site's
  schema is the real validator.
- `public/`: plain JS UI, no build step. Moveable (MIT) for the canvas.
- Saving updates the YAML in place, so comments and one-line `{ … }` items survive.
