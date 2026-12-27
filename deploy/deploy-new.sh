#!/bin/bash
# Build the static site (site/) and publish it to echulchul.art (~/public_html).
# Lives on the Namecheap server as ~/deploy-new.sh (copy of deploy/deploy-new.sh);
# cron runs it every 5 minutes. Uses its own clone (~/echulchul-site).
#
#   ~/deploy-new.sh           build only if GitHub has something new (cron)
#   ~/deploy-new.sh --force   always build
#   OUT=~/some-folder NOINDEX=1 ~/deploy-new.sh --force   a hidden preview copy elsewhere
#
# Rollback to the old Wagtail site: docs/CUTOVER.md
set -euo pipefail
export PATH=/opt/alt/alt-nodejs22/root/usr/bin:$PATH
export NPM_CONFIG_UPDATE_NOTIFIER=false
REPO=$HOME/echulchul-site
OUT=${OUT:-$HOME/public_html}
NOINDEX=${NOINDEX:-}                      # 1 = tell search engines to stay away

exec 9>"$HOME/tmp/deploy-new.lock"
flock -n 9 || exit 0                      # a build is already running

cd "$REPO"
git fetch -q origin main
if [ "${1:-}" != "--force" ] && [ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ]; then
  exit 0                                  # nothing new
fi
git reset -q --hard origin/main
echo "$(date '+%F %T') building $(git rev-parse --short HEAD)"

cd site
LOCK_HASH=$(sha1sum package-lock.json | cut -d' ' -f1)
if [ ! -f node_modules/.lock-hash ] || [ "$(cat node_modules/.lock-hash)" != "$LOCK_HASH" ]; then
  npm ci --no-audit --no-fund --loglevel=error
  echo "$LOCK_HASH" > node_modules/.lock-hash
fi

SITE_NOINDEX=$NOINDEX npm run build --silent > /dev/null
# Only replaces the site after a successful build; keeps the host's own files.
rsync -a --delete --exclude .well-known --exclude cgi-bin --exclude .hcflag --exclude .litespeed_flag dist/ "$OUT"/
echo "$(date '+%F %T') deployed"
