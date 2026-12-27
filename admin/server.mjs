// echulchul admin: a small local editor for the site's content folders.
// Listens on 127.0.0.1 only. Never deploy this; it has no login on purpose.
import http from 'node:http';
import net from 'node:net';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import { existsSync, createReadStream } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import sharp from 'sharp';
import { collections, describe, templates } from './lib/schema.mjs';

const run = promisify(execFile);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const SITE = path.join(ROOT, 'site');
const CONTENT = path.join(SITE, 'src/content');
const LETTERING = path.join(SITE, 'src/lettering');
const HOST = '127.0.0.1';
const PORT = Number(process.env.ADMIN_PORT ?? 4322);
const PREVIEW_PORT = 4321;
const PUBLISH_PATHS = ['site/src/content', 'site/src/lettering', 'site/public/sketches', 'site/public/sounds'];

const SLUG = /^[a-z0-9][a-z0-9-]*$/;
const MAX_UPLOAD = 80 * 1024 * 1024;

// ───────────────────────── content files ─────────────────────────

function entryFile(collection, id) {
  if (!collections[collection]) throw httpError(400, 'unknown collection');
  if (!SLUG.test(id)) throw httpError(400, 'bad id');
  const dir = path.join(CONTENT, collection);
  const inFolder = path.join(dir, id, 'index.md');
  const flat = path.join(dir, `${id}.md`);
  if (existsSync(inFolder)) return inFolder;
  if (existsSync(flat)) return flat;
  return collections[collection].folder ? inFolder : flat;
}

function parseMd(src) {
  const m = src.match(/^---\r?\n([\s\S]*?)\r?\n---[ \t]*\r?\n?([\s\S]*)$/);
  if (!m) return { data: {}, body: src };
  return { data: YAML.parse(m[1]) ?? {}, body: m[2] };
}

function orderKeys(collection, data) {
  const out = {};
  for (const fld of collections[collection].fields) if (fld.key in data) out[fld.key] = data[fld.key];
  for (const [k, v] of Object.entries(data)) if (!(k in out) && k !== 'blocks') out[k] = v;
  if ('blocks' in data) out.blocks = data.blocks;
  return out;
}

/**
 * Write front matter. If the file exists, update its YAML document in place so
 * untouched parts keep their style (one-line { … } items) and comments.
 */
function stringifyMd(collection, data, body, previous) {
  const value = orderKeys(collection, data);
  let yaml;
  const m = previous?.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (m) {
    const doc = YAML.parseDocument(m[1]);
    doc.contents = syncNode(doc, doc.contents, value);
    yaml = doc.toString({ lineWidth: 0, flowCollectionPadding: false });
  } else {
    yaml = YAML.stringify(value, { lineWidth: 0, flowCollectionPadding: false });
  }
  return `---\n${yaml}---\n${body?.trim() ? body.replace(/\s+$/, '') + '\n' : ''}`;
}

const isPlain = (v) => v && typeof v === 'object' && !Array.isArray(v);

/** Return `node` changed to hold `value`, reusing existing nodes where they match. */
function syncNode(doc, node, value) {
  if (isPlain(value) && YAML.isMap(node)) {
    for (const pair of [...node.items]) {
      const k = YAML.isScalar(pair.key) ? pair.key.value : pair.key;
      if (!(k in value)) node.delete(k);
    }
    for (const [k, v] of Object.entries(value)) {
      const pair = node.items.find((p) => (YAML.isScalar(p.key) ? p.key.value : p.key) === k);
      if (pair) pair.value = syncNode(doc, pair.value, v);
      else node.add(doc.createPair(k, v));
    }
    // keep the order the editor sends
    const order = Object.keys(value);
    node.items.sort((a, b) => order.indexOf(a.key?.value ?? a.key) - order.indexOf(b.key?.value ?? b.key));
    return node;
  }
  if (Array.isArray(value) && YAML.isSeq(node)) {
    // match list items by content where they moved (block reorder), else by position
    const old = [...node.items];
    const used = new Set();
    node.items = value.map((v, i) => {
      const j = old.findIndex((n, jj) => !used.has(jj) && JSON.stringify(n?.toJSON?.() ?? n) === JSON.stringify(v));
      const pick = j >= 0 ? j : (!used.has(i) && i < old.length ? i : -1);
      if (pick < 0) return doc.createNode(v);
      used.add(pick);
      return syncNode(doc, old[pick], v);
    });
    return node;
  }
  if (YAML.isScalar(node) && !isPlain(value) && !Array.isArray(value)) {
    if (node.value !== value) node.value = value;
    return node;
  }
  const fresh = doc.createNode(value);
  if (YAML.isCollection(fresh) && YAML.isCollection(node) && node.flow) fresh.flow = true;
  return fresh;
}

async function listEntries() {
  const out = {};
  for (const [name, def] of Object.entries(collections)) {
    const dir = path.join(CONTENT, name);
    const items = [];
    for (const ent of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) {
      let id, file;
      if (ent.isDirectory() && existsSync(path.join(dir, ent.name, 'index.md'))) { id = ent.name; file = path.join(dir, ent.name, 'index.md'); }
      else if (ent.isFile() && ent.name.endsWith('.md')) { id = ent.name.slice(0, -3); file = path.join(dir, ent.name); }
      else continue;
      const { data } = parseMd(await fs.readFile(file, 'utf8'));
      items.push({ id, title: data.title ?? id, project: data.project ?? null, draft: !!data.draft, order: data.order ?? 0, url: safeUrl(def, id, data) });
    }
    items.sort((a, b) => (a.order - b.order) || String(a.title).localeCompare(String(b.title)));
    out[name] = items;
  }
  return out;
}

const safeUrl = (def, id, data) => { try { return def.url(id, data); } catch { return null; } };
const extraLinks = (def, id) => { try { return def.links?.(id) ?? []; } catch { return []; } };

async function readEntry(collection, id) {
  const file = entryFile(collection, id);
  if (!existsSync(file)) throw httpError(404, 'not found');
  const { data, body } = parseMd(await fs.readFile(file, 'utf8'));
  return { collection, id, data, body, files: await folderImages(file), url: safeUrl(collections[collection], id, data), links: extraLinks(collections[collection], id) };
}

async function folderImages(file) {
  if (path.basename(file) !== 'index.md') return [];
  const dir = path.dirname(file);
  return (await fs.readdir(dir)).filter((n) => /\.(jpe?g|png|webp|gif|avif|svg)$/i.test(n)).sort();
}

async function writeEntry(collection, id, { data, body }) {
  const file = entryFile(collection, id);
  await fs.mkdir(path.dirname(file), { recursive: true });
  const previous = existsSync(file) ? await fs.readFile(file, 'utf8') : null;
  await fs.writeFile(file, stringifyMd(collection, data ?? {}, body ?? '', previous));
}

function slugify(s) {
  return String(s).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'untitled';
}

async function createEntry(collection, { title, template, project }) {
  const def = collections[collection];
  if (!def) throw httpError(400, 'unknown collection');
  if (def.single) throw httpError(400, 'this has only one entry');
  if (!title?.trim()) throw httpError(400, 'title is required');
  let id = slugify(title);
  for (let n = 2; existsSync(entryFile(collection, id)); n++) id = `${slugify(title)}-${n}`;
  const data = { title: title.trim() };
  if (collection === 'pieces') {
    if (!project) throw httpError(400, 'choose a project for the piece');
    data.project = project;
  }
  if (def.blocks && collection !== 'people') { // new people start with the classic page
    const t = templates[template] ?? templates.empty;
    if (collection === 'pieces' && template && template !== 'empty') data.template = template;
    data.blocks = structuredClone(t.blocks);
  }
  await writeEntry(collection, id, { data, body: collection === 'people' ? 'Bio to come.' : '' });
  return { id };
}

// ───────────────────────── images & lettering ─────────────────────────

/** Resolve a path inside site/src (content or lettering) or fail. */
function insideSite(rel) {
  const abs = path.resolve(SITE, 'src', rel);
  if (!abs.startsWith(CONTENT + path.sep) && !abs.startsWith(LETTERING + path.sep)) throw httpError(403, 'outside content');
  return abs;
}

async function uniqueName(dir, base, ext) {
  let name = `${base}${ext}`;
  for (let n = 2; existsSync(path.join(dir, name)); n++) name = `${base}-${n}${ext}`;
  return name;
}

async function importImage(collection, id, filename, buf) {
  const file = entryFile(collection, id);
  if (path.basename(file) !== 'index.md') throw httpError(400, 'this entry has no folder for images');
  const dir = path.dirname(file);
  const rawExt = path.extname(filename);
  const ext = rawExt.toLowerCase();
  const base = slugify(path.basename(filename, rawExt));
  if (ext === '.svg') { // e.g. a favicon: kept as a vector, colours untouched
    const name = await uniqueName(dir, base, '.svg');
    await fs.writeFile(path.join(dir, name), safeSvg(buf));
    return { file: `./${name}`, title: humanize(base) };
  }
  let img = sharp(buf, { failOn: 'none' }).rotate() // apply camera orientation; metadata (GPS etc.) is dropped
    .resize({ width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true });
  let outExt;
  if (ext === '.png') { img = img.png({ compressionLevel: 9 }); outExt = '.png'; } // keeps transparency
  else if (ext === '.gif') { outExt = '.gif'; }
  else { img = img.jpeg({ quality: 86, mozjpeg: true }); outExt = '.jpg'; }
  const name = await uniqueName(dir, base, outExt);
  if (outExt === '.gif') await fs.writeFile(path.join(dir, name), buf);
  else await img.toFile(path.join(dir, name));
  return { file: `./${name}`, title: humanize(base) };
}

const humanize = (s) => s.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^./, (c) => c.toUpperCase());

/** Strip anything executable from an SVG. */
function safeSvg(svg) {
  let s = svg.toString('utf8');
  if (!/<svg[\s>]/i.test(s)) throw httpError(400, 'not an SVG');
  s = s.replace(/<\?xml[\s\S]*?\?>/g, '').replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*')/gi, '').replace(/(href\s*=\s*["'])\s*javascript:[^"']*/gi, '$1#')
    .replace(/<metadata[\s\S]*?<\/metadata>/gi, '').replace(/<sodipodi:[\s\S]*?\/>/gi, '');
  return s.trim() + '\n';
}

/** Make a traced drawing safe to inline and recolourable. */
function cleanSvg(svg) {
  let s = safeSvg(svg);
  // black (Inkscape's Trace Bitmap default) → currentColor, so CSS can colour it
  s = s.replace(/(fill|stroke)\s*=\s*["'](#000000|#000|black)["']/gi, '$1="currentColor"')
    .replace(/(fill|stroke)\s*:\s*(#000000|#000|black)/gi, '$1:currentColor');
  return s.trim() + '\n';
}

// ───────────────────────── git & build ─────────────────────────

const clean = (s) => String(s ?? '').replace(/\x1b\[[0-9;]*m/g, '');

async function git(...args) {
  try {
    const { stdout, stderr } = await run('git', args, { cwd: ROOT, maxBuffer: 8e6 });
    return { ok: true, out: clean(stdout + stderr) };
  } catch (e) {
    return { ok: false, out: clean((e.stdout ?? '') + (e.stderr ?? '') || e.message) };
  }
}

async function gitStatus() {
  const changes = await git('status', '--porcelain', '--', ...PUBLISH_PATHS);
  const branch = await git('rev-parse', '--abbrev-ref', 'HEAD');
  const ahead = await git('rev-list', '--count', '@{u}..HEAD');
  return {
    branch: branch.out.trim(),
    changes: changes.out.split('\n').filter(Boolean),
    unpushed: ahead.ok ? Number(ahead.out.trim()) : null,
  };
}

async function sync() {
  const r = await git('pull', '--rebase', '--autostash');
  if (!r.ok) {
    if (existsSync(path.join(ROOT, '.git', 'rebase-merge')) || existsSync(path.join(ROOT, '.git', 'rebase-apply'))) {
      const conflicts = await git('diff', '--name-only', '--diff-filter=U');
      await git('rebase', '--abort');
      return { ok: false, conflict: true, files: conflicts.out.split('\n').filter(Boolean), out: r.out };
    }
    return { ok: false, out: r.out };
  }
  return { ok: true, out: r.out };
}

let building = null;
async function buildCheck() {
  if (building) return building;
  building = (async () => {
    try {
      await run('npm', ['--prefix', 'site', 'run', 'build'], { cwd: ROOT, maxBuffer: 2e7, timeout: 300_000 });
      return { ok: true };
    } catch (e) {
      const out = clean((e.stdout ?? '') + '\n' + (e.stderr ?? ''));
      const lines = out.split('\n').filter((l) => !/^\s+at /.test(l)); // drop stack traces
      const i = lines.findIndex((l) => /error/i.test(l));
      return { ok: false, out: lines.slice(Math.max(0, i - 2), i + 25).join('\n') || out.slice(-4000) };
    } finally { building = null; }
  })();
  return building;
}

async function publish(message) {
  const check = await buildCheck();
  if (!check.ok) return { ok: false, step: 'check', out: check.out };
  await git('add', '--', ...PUBLISH_PATHS);
  const staged = await git('diff', '--cached', '--name-only', '--', ...PUBLISH_PATHS);
  const files = staged.out.split('\n').filter(Boolean);
  if (files.length) {
    const msg = (message?.trim() || `Update content (${files.length} file${files.length > 1 ? 's' : ''})`).slice(0, 200);
    const c = await git('commit', '-m', msg, '--', ...PUBLISH_PATHS);
    if (!c.ok) return { ok: false, step: 'commit', out: c.out };
  }
  const s = await sync();
  if (!s.ok) return { ok: false, step: 'sync', ...s };
  const p = await git('push');
  if (!p.ok) return { ok: false, step: 'push', out: p.out };
  return { ok: true, files, out: p.out };
}

// ───────────────────────── preview server ─────────────────────────

function portOpen(port, host) {
  return new Promise((resolve) => {
    const s = net.connect(port, host, () => { s.end(); resolve(true); });
    s.on('error', () => resolve(false));
  });
}

async function ensurePreview() {
  // Astro's dev server listens on "localhost" (::1 or 127.0.0.1): local only.
  if ((await portOpen(PREVIEW_PORT, '127.0.0.1')) || (await portOpen(PREVIEW_PORT, '::1'))) return;
  const child = spawn('npm', ['--prefix', 'site', 'run', 'dev', '--', '--port', String(PREVIEW_PORT)], {
    cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', (d) => process.stdout.write(`[preview] ${d}`));
  child.stderr.on('data', (d) => process.stderr.write(`[preview] ${d}`));
  process.on('exit', () => child.kill());
  process.on('SIGINT', () => process.exit());
}

// ───────────────────────── http ─────────────────────────

function httpError(status, message) { return Object.assign(new Error(message), { status }); }

async function readBody(req, limit = 2e6) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw httpError(413, 'too large');
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}
const readJson = async (req) => JSON.parse((await readBody(req)).toString('utf8') || '{}');

function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(type.startsWith('application/json') ? JSON.stringify(body) : body);
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif', '.svg': 'image/svg+xml' };

function sendFile(res, file) {
  if (!existsSync(file)) return send(res, 404, { error: 'not found' });
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream', 'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff', ...(file.endsWith('.svg') ? { 'Content-Security-Policy': "script-src 'none'" } : {}) });
  createReadStream(file).pipe(res);
}

const allowedHosts = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);

const server = http.createServer(async (req, res) => {
  try {
    // Only answer requests addressed to this machine (blocks DNS-rebinding tricks) …
    if (!allowedHosts.has(req.headers.host ?? '')) return send(res, 403, { error: 'forbidden host' });
    // … and only accept changes from this page (blocks other websites posting to localhost).
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      const origin = req.headers.origin;
      if (!origin || !allowedHosts.has(origin.replace(/^http:\/\//, ''))) return send(res, 403, { error: 'forbidden origin' });
    }
    const url = new URL(req.url, `http://${req.headers.host}`);
    const p = url.pathname;
    const m = (re) => p.match(re);
    let r;

    if (req.method === 'GET' && (p === '/' || p === '/index.html')) return sendFile(res, path.join(HERE, 'public/index.html'));
    if (req.method === 'GET' && (r = m(/^\/(app\.js|style\.css|canvas\.js)$/))) return sendFile(res, path.join(HERE, 'public', r[1]));
    if (req.method === 'GET' && p === '/vendor/moveable.js') return sendFile(res, path.join(HERE, 'node_modules/moveable/dist/moveable.min.js'));
    if (req.method === 'GET' && p.startsWith('/files/')) return sendFile(res, insideSite(decodeURIComponent(p.slice('/files/'.length))));

    if (req.method === 'GET' && p === '/api/schema') return send(res, 200, describe());
    if (req.method === 'GET' && p === '/api/entries') return send(res, 200, await listEntries());
    if ((r = m(/^\/api\/entry\/([a-z]+)\/([a-z0-9-]+)$/))) {
      if (req.method === 'GET') return send(res, 200, await readEntry(r[1], r[2]));
      if (req.method === 'PUT') { await writeEntry(r[1], r[2], await readJson(req)); return send(res, 200, await readEntry(r[1], r[2])); }
    }
    if (req.method === 'POST' && (r = m(/^\/api\/entry\/([a-z]+)$/))) return send(res, 200, await createEntry(r[1], await readJson(req)));
    if (req.method === 'POST' && (r = m(/^\/api\/upload\/([a-z]+)\/([a-z0-9-]+)$/))) {
      const name = decodeURIComponent(req.headers['x-filename'] ?? 'image.jpg');
      return send(res, 200, await importImage(r[1], r[2], name, await readBody(req, MAX_UPLOAD)));
    }
    if (req.method === 'GET' && p === '/api/lettering') {
      const names = (await fs.readdir(LETTERING)).filter((n) => n.endsWith('.svg')).map((n) => n.slice(0, -4)).sort();
      return send(res, 200, names);
    }
    if (req.method === 'POST' && p === '/api/lettering') {
      const name = slugify(path.basename(decodeURIComponent(req.headers['x-filename'] ?? 'drawing'), '.svg'));
      const target = path.join(LETTERING, await uniqueName(LETTERING, name, '.svg'));
      await fs.writeFile(target, cleanSvg(await readBody(req, 5e6)));
      return send(res, 200, { name: path.basename(target, '.svg') });
    }
    if (req.method === 'GET' && p === '/api/git/status') return send(res, 200, await gitStatus());
    if (req.method === 'POST' && p === '/api/git/sync') return send(res, 200, await sync());
    if (req.method === 'POST' && p === '/api/check') return send(res, 200, await buildCheck());
    if (req.method === 'POST' && p === '/api/publish') return send(res, 200, await publish((await readJson(req)).message));
    if (req.method === 'GET' && p === '/api/preview') return send(res, 200, { url: `http://localhost:${PREVIEW_PORT}` });

    send(res, 404, { error: 'not found' });
  } catch (e) {
    send(res, e.status ?? 500, { error: e.message });
    if (!e.status) console.error(e);
  }
});

server.listen(PORT, HOST, async () => {
  console.log(`\n  echulchul admin → http://${HOST}:${PORT}\n  (local only; stop with Ctrl+C)\n`);
  await ensurePreview();
});
