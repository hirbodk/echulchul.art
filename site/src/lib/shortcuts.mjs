// Shortcuts (/setayesh → /people/setayesh) from the Site settings file, turned into
// Astro redirects at build time. Read here (not via astro:content) because the
// config needs them before content collections exist.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import YAML from 'yaml';

const SLUG = /^[a-z0-9][a-z0-9-]*$/;
// first path segments the site itself uses
const RESERVED = ['works', 'people', 'collections', 'sketches', 'lettering', '_astro', 'robots.txt', '404', 'favicon.svg', 'favicon.ico'];

/** @param {URL} contentDir site/src/content/ */
export function shortcutRedirects(contentDir) {
  const file = new URL('settings/site/index.md', contentDir);
  if (!existsSync(file)) return {};
  const front = readFileSync(file, 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '';
  const list = YAML.parse(front)?.shortcuts ?? [];
  const pages = readdirSync(new URL('pages/', contentDir)).map((n) => n.replace(/\.md$/, ''));
  const taken = new Set([...RESERVED, ...pages]);
  const out = {};
  for (const { from, to } of list) {
    const name = String(from ?? '').replace(/^\/+|\/+$/g, '');
    const where = `Site settings → shortcut "${from}"`;
    if (!SLUG.test(name)) throw new Error(`${where}: use one word of a–z, 0–9 and -`);
    if (`/${name}` in out) throw new Error(`${where}: this name is used twice`);
    if (taken.has(name)) throw new Error(`${where}: "/${name}" is already an address on the site`);
    if (!/^(\/|https?:\/\/)/.test(String(to ?? ''))) throw new Error(`${where}: "to" must start with / or https://`);
    out[`/${name}`] = to;
  }
  return out;
}
