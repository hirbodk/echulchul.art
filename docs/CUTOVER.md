# Cutover: echulchul.art from Wagtail to the static site — and back

Server: Namecheap shared hosting, `ssh -p 21098 echumggg@echulchul.art`.
Switched on **2026-12-27**. DNS, email and certificates were not touched.

## What lives where

| | Where | Touched by the switch? |
|---|---|---|
| New site (built) | `~/public_html/` | yes: replaced |
| New site build: clone + script | `~/echulchul-site/`, `~/deploy-new.sh`, cron every 5 min | script now targets `~/public_html` |
| **Wagtail** code + `.env` | `~/echulchul.art/` (git checkout, HEAD = tag `wagtail-final`) | no |
| **Wagtail** Python env | `~/virtualenv/echulchul.art/3.12/` | no |
| **Wagtail** database | MySQL `echumggg_echulchul_art` | no |
| **Wagtail** web files (`.htaccess`, `media/`, `static/`) | moved to `~/backups/wagtail-2026-12-27/public_html/` | moved, not deleted |
| Wagtail app in cPanel (Setup Python App) | app `echulchul.art` | **stopped**, not deleted |
| Full cPanel backup (files + database) | `~/backups/wagtail-2026-12-27/backup-*.tar.gz`, copy on Hiri's Mac | — |
| Old deploy script | `~/backups/wagtail-2026-12-27/deploy.sh` (was `~/deploy.sh`) | moved |

`~/backups/wagtail-2026-12-27/` also holds `public_html.htaccess` (the original
Wagtail `.htaccess`), `server-only-changes.diff` (uncommitted server edits, e.g.
`MEDIA_ROOT` in `production.py`) and the old git stash as `stash-0.diff`.

Never delete the cPanel Python app (that also deletes its Python env) and never
run the old `deploy.sh`: `main` no longer matches the Wagtail site.

## Going back to Wagtail (about 5 minutes)

```bash
ssh -p 21098 echumggg@echulchul.art
B=~/backups/wagtail-2026-12-27

# 1. stop automatic publishing of the new site
crontab -l > $B/crontab-new-site && crontab -r

# 2. move the new site aside (keeps the host's own files)
mkdir -p ~/backups/static-site-$(date +%F)
cd ~/public_html && mv $(ls -A | grep -vxE '\.well-known|cgi-bin|\.hcflag|\.litespeed_flag') ~/backups/static-site-$(date +%F)/

# 3. put the Wagtail web files back
mv $B/public_html/media $B/public_html/static ~/public_html/

# 4. start the Wagtail app, THEN restore its original .htaccess
#    (starting the app writes its own .htaccess, which lacks the /media/ and
#    /static/ rules: images and CSS would then go through Django)
cloudlinux-selector start --json --interpreter python --app-root echulchul.art
cp -p $B/public_html.htaccess ~/public_html/.htaccess

# 5. check
curl -s https://echulchul.art/ | grep -o '<title>[^<]*'      # "Home — Echulchul"
```

cPanel instead of step 4's first line: **Setup Python App** → `echulchul.art` → **Start**.
To return to the new site afterwards: undo in reverse (stop the app, move
`media`/`static` back into `$B/public_html/`, move the new site back, `crontab $B/crontab-new-site`).

If the files themselves were lost: restore the full backup in cPanel
(**Backup** → restore home directory / MySQL database) and do steps 3–5.

## The switch (as done)

1. Full cPanel backup; tag `wagtail-final` (= `fc0ea20`) on GitHub; server-only changes saved.
2. Rehearsal: `cloudlinux-selector stop` / `start` — site came back; found the
   `.htaccess` regeneration above and restored the original.
3. `~/deploy.sh` moved into the backup folder.
4. New site built in `~/echulchul-site` (without noindex).
5. App stopped: `cloudlinux-selector stop --json --interpreter python --app-root echulchul.art`.
6. `~/public_html/{.htaccess,.htaccess.bk,media,static}` moved to `$B/public_html/`.
7. `dist/` synced into `~/public_html/`; `~/deploy-new.sh` now publishes there.
8. `test.echulchul.art` forwards to `echulchul.art`.
9. Checked: pages, old Wagtail links, www → echulchul.art, HTTPS, headers, robots, 404.

## Certificates

Namecheap's free hosting certificates renew by themselves (echulchul.art was
renewed 2026-12-22, valid until 2027-07-08). They belong to the domain, not to a
folder, so switching sites does not affect them.

`setayesh.echulchul.art` and `hirbod.echulchul.art` use **Let's Encrypt**
instead: Namecheap's SSL page lists only certificates already in the Namecheap
account, and none exist for new subdomains. Set up 2026-12-27 with
[acme.sh](https://github.com/acmesh-official/acme.sh) (GPL) in `~/.acme.sh`
on the server:

- cron `3 3,9,15,21 * * * ~/.acme.sh/acme.sh --cron …` renews each certificate
  about 30 days before it expires (90-day certificates) and installs it through
  cPanel (`cpanel_uapi` deploy hook).
- Validation uses `http://<sub>/.well-known/acme-challenge/` in
  `~/subdomain-redirects`; the redirect `.htaccess` must keep `.well-known` open.
- Status: `~/.acme.sh/acme.sh --list`. Add one:
  `~/.acme.sh/acme.sh --issue -d NEW.echulchul.art -w ~/subdomain-redirects`, then
  `~/.acme.sh/acme.sh --deploy -d NEW.echulchul.art --deploy-hook cpanel_uapi`.
- Remove one: `~/.acme.sh/acme.sh --remove -d NEW.echulchul.art` (stops renewal).
