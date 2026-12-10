// One-off export: old Wagtail site (live data) → new site content (Markdown + photos).
//
// Input (local only, gitignored):
//   migration/data/dump.json   `manage.py dumpdata wagtailcore.page collective home wagtailimages.image taggit wagtailredirects`
//   migration/data/media/      original_images/… for the images the pages use
// Run from the repo root:  node migration/migrate.mjs
// Safe to re-run: it rewrites the migrated entries and leaves Xatoxal and pages alone.
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../admin/package.json', import.meta.url));
const YAML = require('yaml');
const sharp = require('sharp');

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DATA = path.join(ROOT, 'migration/data');
const CONTENT = path.join(ROOT, 'site/src/content');
const LETTERING = path.join(ROOT, 'site/src/lettering');
const HTACCESS = path.join(ROOT, 'site/public/.htaccess');

// ── decisions (see docs/REBUILD_PLAN.md, Phase 5) ──
const PERSON_SLUG = { hirbod: 'hiri' };          // old artist slug → new person id
const PERSON_TITLE = { hirbod: 'Hiri' };
const PROJECT_SLUG = { words: 'night-quarters' }; // old slug that no longer matches the title
const SAMPLES = {                                  // prototype sample content to remove
  projects: ['night-garden', 'salt-archive'],
  pieces: ['opening-ritual', 'drift', 'vessel-no-3', 'notes-on-salt'],
  collections: ['performance', 'objects', 'sound'],
  lettering: ['night-garden', 'salt-archive', 'drift', 'opening-ritual', 'vessel'],
};
const KEEP_PROJECT = { xatoxal: { collections: ['clay'] } }; // new-only project: keep, retag
const HOME_LINKS = { 'night-garden': 'faces', 'salt-archive': 'baqarah', drift: 'golem' }; // home canvas: sample → real

// ── load ──
const dump = JSON.parse(await fs.readFile(path.join(DATA, 'dump.json'), 'utf8'));
const by = {};
for (const r of dump) (by[r.model] ??= new Map()).set(r.pk, r.fields);
const pages = by['wagtailcore.page'];
const images = by['wagtailimages.image'];
const tagName = new Map([...by['taggit.tag']].map(([k, v]) => [k, v.name]));
const report = { projects: [], people: [], images: 0, missing: [], unknownBlocks: new Set(), redirects: 0 };

const slugify = (s) => String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const title = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const body = (b) => (Array.isArray(b) ? b : JSON.parse(b || '[]'));

/** Wagtail rich text (p, br, b, i, h3) → Markdown. */
function md(html) {
  if (!html) return '';
  return html
    .replace(/\s*data-block-key="[^"]*"/g, '')
    .replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, n, t) => `\n\n${'#'.repeat(Math.max(3, Number(n)))} ${t.trim()}\n\n`)
    .replace(/<br\s*\/?>\s*/gi, '  \n')
    .replace(/<\/?(b|strong)>/gi, '**')
    .replace(/<\/?(i|em)>/gi, '*')
    .replace(/<a [^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)')
    .replace(/<p[^>]*>/gi, '').replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\*\*\s+\*\*/g, ' ')
    .replace(/[ \t]+\n/g, (m) => (m.startsWith('  ') ? '  \n' : '\n'))
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Copy an original image into `dir`, resized like the admin does (≤2400 px, no metadata). */
async function copyImage(imageId, dir, base) {
  const img = images.get(imageId);
  const src = img && path.join(DATA, 'media', img.file);
  if (!img || !existsSync(src)) { report.missing.push(`${base}: image ${imageId} ${img?.file ?? ''}`); return null; }
  const meta = await sharp(src).metadata();
  const keepPng = meta.format === 'png' && meta.hasAlpha;
  const name = `${base}${keepPng ? '.png' : '.jpg'}`;
  let pipe = sharp(src, { failOn: 'none' }).rotate().resize({ width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true });
  pipe = keepPng ? pipe.png({ compressionLevel: 9 }) : pipe.flatten({ background: '#000' }).jpeg({ quality: 86, mozjpeg: true });
  await pipe.toFile(path.join(dir, name));
  report.images++;
  return `./${name}`;
}

const yamlDoc = (data, text = '') =>
  `---\n${YAML.stringify(data, { lineWidth: 0, flowCollectionPadding: false })}---\n${text ? `${text.trim()}\n` : ''}`;

async function resetDir(dir) {
  await fs.rm(dir, { recursive: true, force: true });
  await fs.mkdir(dir, { recursive: true });
}

// ── 1. remove prototype samples ──
for (const [col, ids] of Object.entries(SAMPLES)) {
  for (const id of ids) {
    if (col === 'lettering') await fs.rm(path.join(LETTERING, `${id}.svg`), { force: true });
    else if (col === 'collections') await fs.rm(path.join(CONTENT, col, `${id}.md`), { force: true });
    else await fs.rm(path.join(CONTENT, col, id), { recursive: true, force: true });
  }
}

// ── 2. collections (from tags) ──
const artworkTags = new Map();
for (const t of by['collective.artworktag'].values()) {
  const list = artworkTags.get(t.content_object) ?? [];
  list.push(slugify(tagName.get(t.tag)));
  artworkTags.set(t.content_object, list);
}
const tagSlugs = [...new Set([...artworkTags.values()].flat())].sort();
for (const [i, slug] of tagSlugs.entries()) {
  const name = [...tagName.values()].find((n) => slugify(n) === slug);
  await fs.writeFile(path.join(CONTENT, 'collections', `${slug}.md`), yamlDoc({ title: title(name), order: i }));
}

// ── 3. people ──
const personId = new Map(); // old page pk → new id
const links = new Map();
for (const l of by['collective.artistpagelink'].values()) (links.get(l.page) ?? links.set(l.page, []).get(l.page)).push(l);
for (const [pk, a] of by['collective.artistpage']) {
  const old = pages.get(pk);
  const id = PERSON_SLUG[old.slug] ?? old.slug;
  personId.set(pk, id);
  const dir = path.join(CONTENT, 'people', id);
  await resetDir(dir);
  const data = { title: PERSON_TITLE[old.slug] ?? old.title };
  if (a.role) data.role = a.role;
  if (a.photo) data.photo = await copyImage(a.photo, dir, 'photo') ?? undefined;
  const ls = (links.get(pk) ?? []).sort((x, y) => x.sort_order - y.sort_order).map((l) => ({ label: l.label, url: l.url.replace(/\?.*$/, '') }));
  if (a.website) ls.push({ label: 'Website', url: a.website });
  if (a.email) ls.push({ label: 'Email', url: `mailto:${a.email}` });
  if (ls.length) data.links = ls;
  data.order = [...by['collective.artistpage'].keys()].sort((x, y) => pages.get(x).path.localeCompare(pages.get(y).path)).indexOf(pk) + 1;
  await fs.writeFile(path.join(dir, 'index.md'), yamlDoc(data, md(a.bio)));
  report.people.push(`${old.title} → people/${id}`);
}

// ── 4. projects (one per old artwork) ──
const projectSlug = new Map(); // old page pk → new slug
for (const pk of by['collective.artwork'].keys()) {
  const old = pages.get(pk);
  projectSlug.set(pk, PROJECT_SLUG[old.slug] ?? old.slug);
}
for (const [pk, art] of by['collective.artwork']) {
  const old = pages.get(pk);
  const slug = projectSlug.get(pk);
  const dir = path.join(CONTENT, 'projects', slug);
  await resetDir(dir);

  // Photos become full-screen slides (whole work visible: fit contain). The first
  // slide carries the title and the intro text; a photo followed by a caption
  // ("statement") becomes a text + photo slide. Video etc. sit between slides.
  const items = body(art.body);
  const blocks = [];
  let slides = null;          // slides block being filled
  let titled = false;         // the first slide shows the title
  let pendingText = null;     // intro text waiting for the first photo
  let introText = '';
  let side = 'left';
  let n = 0;
  const caption = (st) => [st.heading && `### ${st.heading}`, md(st.body)].filter(Boolean).join('\n\n');
  for (let i = 0; i < items.length; i++) {
    const b = items[i];
    if (b.type === 'image') {
      const file = await copyImage(b.value, dir, String(++n).padStart(2, '0'));
      if (!file) continue;
      const photo = { image: file, alt: `${old.title}, image ${n}`, fit: 'contain' };
      if (!slides) { slides = { type: 'slides', items: [] }; blocks.push(slides); }
      const capt = items[i + 1]?.type === 'statement' ? caption(items[++i].value) : null;
      if (!titled) {
        slides.items.push({ layout: 'text', side: 'left', title: true, text: [pendingText, capt].filter(Boolean).join('\n\n'), ...photo });
        titled = true; pendingText = null;
      } else if (capt) {
        side = side === 'left' ? 'right' : 'left';
        slides.items.push({ layout: 'text', side, text: capt, ...photo });
      } else {
        slides.items.push({ layout: 'full', ...photo });
      }
      continue;
    }
    if (b.type === 'rich_text') {
      const t = md(b.value);
      introText ||= t;
      if (!titled) { pendingText = pendingText ? `${pendingText}\n\n${t}` : t; continue; }
      const first = slides?.items[0];
      if (first?.title && !first.text && slides.items.length === 1) { first.text = t; continue; } // text right after the first photo
      slides = null;
      blocks.push({ type: 'text', width: 'narrow', text: t });
      continue;
    }
    slides = null;
    if (b.type === 'statement') blocks.push({ type: 'text', width: 'narrow', text: caption(b.value) });
    else if (b.type === 'video_embed') blocks.push({ type: 'video', url: b.value, title: old.title });
    else if (b.type === 'audio') blocks.push({ type: 'audio', url: b.value.file, title: b.value.title || old.title });
    else if (b.type === 'external_link') blocks.push({ type: 'text', width: 'narrow', text: `[${b.value.text}](${b.value.url})${b.value.note ? ` · ${b.value.note}` : ''}` });
    else report.unknownBlocks.add(b.type);
  }
  if (pendingText) blocks.unshift({ type: 'text', width: 'narrow', text: pendingText }); // text but no photos
  if (!titled) blocks.unshift({ type: 'title' });

  const summary = introText.replace(/[*#_[\]]|\(.*?\)/g, '').split(/(?<=[.!?])\s/)[0].slice(0, 160);
  const data = {
    title: old.title,
    ...(summary ? { summary } : {}),
    people: art.artists.map((a) => personId.get(a)).filter(Boolean),
    collections: artworkTags.get(pk) ?? [],
    ...(n ? { cover: './01.jpg' } : {}),
    order: 0,
    blocks,
  };
  if (n && !existsSync(path.join(dir, '01.jpg'))) data.cover = './01.png';
  await fs.writeFile(path.join(dir, 'index.md'), yamlDoc(data));
  report.projects.push(`${old.title} → works/${slug} (${n} photos: ${blocks.map((b) => b.type === 'slides' ? `${b.items.length} slides` : b.type).join(', ')})`);
}

// ── 5. keep new-only projects, retag ──
for (const [id, patch] of Object.entries(KEEP_PROJECT)) {
  const file = path.join(CONTENT, 'projects', id, 'index.md');
  if (!existsSync(file)) continue;
  const src = await fs.readFile(file, 'utf8');
  const m = src.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  const doc = YAML.parseDocument(m[1]);
  for (const [k, v] of Object.entries(patch)) doc.set(k, doc.createNode(v, { flow: true }));
  await fs.writeFile(file, `---\n${doc.toString({ lineWidth: 0, flowCollectionPadding: false })}---\n${m[2]}`);
}

// ── 6. home canvas: point sample links at real projects, placeholder lettering ──
const placeholder = (word, seed) => `<!-- PLACEHOLDER lettering: replace with a traced hand-drawn SVG (Inkscape → Trace Bitmap). Keep fill="currentColor". -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Math.max(160, word.length * 48 + 20)} 120">
  <defs>
    <filter id="scratch-${slugify(word)}" x="-5%" y="-20%" width="110%" height="140%">
      <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="${seed}"/>
      <feDisplacementMap in="SourceGraphic" scale="5"/>
    </filter>
  </defs>
  <text x="10" y="88" fill="currentColor" textLength="${Math.max(140, word.length * 48)}" lengthAdjust="spacingAndGlyphs"
        style="font-family: var(--font-hand), cursive; font-size: 104px" filter="url(#scratch-${slugify(word)})">${word}</text>
</svg>
`;
const homeFile = path.join(CONTENT, 'pages/home/index.md');
let home = await fs.readFile(homeFile, 'utf8');
for (const [from, to] of Object.entries(HOME_LINKS)) {
  const t = [...by['collective.artwork']].map(([k]) => pages.get(k)).find((p) => (PROJECT_SLUG[p.slug] ?? p.slug) === to).title;
  await fs.writeFile(path.join(LETTERING, `${to}.svg`), placeholder(t.toLowerCase(), to.length));
  home = home.replace(new RegExp(`src: ${from}, label: [^,]+, link: /works/[^,]+,`), `src: ${to}, label: ${t}, link: /works/${to},`);
}
await fs.writeFile(homeFile, home);

// ── 7. redirects (old URL → new URL), into site/public/.htaccess ──
const rules = [
  ['^artists/?$', '/people/'],
  ...[...by['collective.artistpage'].keys()].map((pk) => [`^artists/${pages.get(pk).slug}/?$`, `/people/${personId.get(pk)}/`]),
  ...[...projectSlug].filter(([pk, s]) => pages.get(pk).slug !== s).map(([pk, s]) => [`^works/${pages.get(pk).slug}/?$`, `/works/${s}/`]),
];
for (const r of by['wagtailredirects.redirect'].values()) {
  const to = r.redirect_page && projectSlug.get(r.redirect_page);
  if (to) rules.push([`^${r.old_path.replace(/^\//, '').replace(/[.]/g, '\\.')}/?$`, `/works/${to}/`]);
}
const lines = [
  '# BEGIN old-site redirects (generated by migration/migrate.mjs)',
  '<IfModule mod_rewrite.c>',
  '  RewriteEngine On',
  ...tagSlugs.flatMap((t) => [`  RewriteCond %{QUERY_STRING} (^|&)tag=${t}(&|$) [NC]`, `  RewriteRule ^works/?$ /collections/${t}/? [R=301,L]`]),
  ...[...personId].flatMap(([pk, id]) => [`  RewriteCond %{QUERY_STRING} (^|&)artist=${pages.get(pk).slug}(&|$) [NC]`, `  RewriteRule ^works/?$ /people/${id}/? [R=301,L]`]),
  ...rules.map(([from, to]) => `  RewriteRule ${from} ${to} [R=301,L]`),
  '</IfModule>',
  '# END old-site redirects',
];
report.redirects = rules.length + tagSlugs.length + personId.size;
let ht = await fs.readFile(HTACCESS, 'utf8');
ht = ht.replace(/\n?# BEGIN old-site redirects[\s\S]*# END old-site redirects\n?/, '\n');
await fs.writeFile(HTACCESS, `${ht.trimEnd()}\n\n${lines.join('\n')}\n`);

// ── report ──
console.log(`People:\n  ${report.people.join('\n  ')}`);
console.log(`Projects (${report.projects.length}):\n  ${report.projects.join('\n  ')}`);
console.log(`Collections: ${tagSlugs.join(', ')}`);
console.log(`Images copied: ${report.images}`);
console.log(`Redirects: ${report.redirects}`);
if (report.missing.length) console.log(`MISSING images:\n  ${report.missing.join('\n  ')}`);
if (report.unknownBlocks.size) console.log(`Unknown block types: ${[...report.unknownBlocks].join(', ')}`);
