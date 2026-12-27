// echulchul admin: editor UI (plain JS, no build step).
import { openCanvasEditor } from './canvas.js';

// ───────────────────────── helpers ─────────────────────────

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'class') el.className = v;
    else if (k === 'value') el.value = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

async function api(path, opts = {}) {
  const res = await fetch(path, {
    ...opts,
    headers: { ...(opts.body && !(opts.body instanceof Blob) ? { 'Content-Type': 'application/json' } : {}), ...opts.headers },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? res.statusText);
  return data;
}

export function log(text, kind = '') {
  const box = document.getElementById('log');
  box.className = `log ${kind}`;
  box.hidden = false;
  box.querySelector('pre').textContent = text;
  if (kind === 'ok') setTimeout(() => { if (box.querySelector('pre').textContent === text) box.hidden = true; }, 4000);
}
document.querySelector('#log .close').onclick = () => (document.getElementById('log').hidden = true);

/** Drop empty values so the site's schema sees "not set" instead of "". */
function prune(v) {
  if (Array.isArray(v)) return v.map(prune);
  if (v && typeof v === 'object') {
    const out = {};
    for (const [k, x] of Object.entries(v)) {
      const p = prune(x);
      if (p === '' || p == null || (typeof p === 'number' && Number.isNaN(p))) continue;
      if (p && typeof p === 'object' && !Array.isArray(p) && !Object.keys(p).length) continue;
      out[k] = p;
    }
    return out;
  }
  return v;
}

// ───────────────────────── state ─────────────────────────

const S = { schema: null, entries: {}, lettering: [], cur: null, dirty: false, open: new Set(), previewBase: '',
  expanded: new Set(JSON.parse(localStorage.getItem('admin.expanded') ?? '[]')) };
export const state = S;

export function markDirty() {
  if (!S.dirty) { S.dirty = true; renderHead(); }
}
window.addEventListener('beforeunload', (e) => { if (S.dirty) { e.preventDefault(); e.returnValue = ''; } });

// ───────────────────────── fields ─────────────────────────

const shown = (fld, obj) => {
  if (!fld.showIf) return true;
  return Object.entries(fld.showIf).every(([k, v]) => (Array.isArray(v) ? v.includes(obj[k] ?? '') : (obj[k] ?? '') === v));
};

/** Render a set of fields editing `obj` in place. Re-renders itself when a choice changes what is shown. */
export function form(fields, obj, ctx) {
  const box = h('div', { class: 'form' });
  const draw = () => {
    box.replaceChildren();
    const small = [];
    const flush = () => { if (small.length) box.append(h('div', { class: 'row2' }, small.splice(0))); };
    for (const fld of fields) {
      if (!shown(fld, obj)) continue;
      const el = field(fld, obj, { ...ctx, redraw: draw });
      if (['number', 'select', 'boolean', 'color'].includes(fld.kind)) small.push(el);
      else { flush(); box.append(el); }
    }
    flush();
  };
  draw();
  return box;
}

function wrap(fld, control, inline = false) {
  return h('div', { class: `field${inline ? ' inline' : ''}` }, h('div', { class: 'lbl' }, fld.label, fld.required ? ' *' : ''), control);
}

export function imgUrl(value, ctx) {
  if (!value) return '';
  const base = `http://x/content/${ctx.collection}/${ctx.id}/`;
  return `/files${new URL(value, base).pathname.replace(/^\/content/, '/content')}`;
}

async function upload(file, ctx) {
  const r = await api(`/api/upload/${ctx.collection}/${ctx.id}`, { method: 'POST', body: file, headers: { 'X-Filename': encodeURIComponent(file.name) } });
  if (!ctx.files.includes(r.file.slice(2))) ctx.files.push(r.file.slice(2));
  return r;
}

function dropZone(el, onFiles) {
  el.classList.add('drop');
  el.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); el.classList.add('over'); } });
  el.addEventListener('dragleave', () => el.classList.remove('over'));
  el.addEventListener('drop', (e) => {
    if (!e.dataTransfer.files.length) return;
    e.preventDefault(); e.stopPropagation(); el.classList.remove('over');
    onFiles([...e.dataTransfer.files].filter((f) => f.type.startsWith('image/')));
  });
}

function pickFiles(multiple, accept = 'image/*') {
  return new Promise((resolve) => {
    const inp = h('input', { type: 'file', accept, multiple });
    inp.onchange = () => resolve([...inp.files]);
    inp.click();
  });
}

function field(fld, obj, ctx) {
  const set = (v) => { obj[fld.key] = v; markDirty(); ctx.onChange?.(); };
  const val = obj[fld.key] ?? (fld.default ?? '');
  switch (fld.kind) {
    case 'string':
      return wrap(fld, h('input', { value: val, placeholder: fld.placeholder ?? '', oninput: (e) => set(e.target.value) }));
    case 'readonly':
      return wrap(fld, h('input', { value: val, disabled: true }));
    case 'markdown':
      return wrap(fld, h('textarea', { value: val, oninput: (e) => set(e.target.value) }));
    case 'number':
      return wrap(fld, h('input', { type: 'number', step: fld.step ?? 1, value: typeof obj[fld.key] === 'string' ? parseFloat(obj[fld.key]) : (obj[fld.key] ?? ''), placeholder: fld.default ?? '',
        oninput: (e) => set(e.target.value === '' ? undefined : Number(e.target.value)) }));
    case 'color': {
      const txt = h('input', { value: obj[fld.key] ?? '', placeholder: '#e8e4d9', oninput: (e) => { set(e.target.value); pick.value = /^#[0-9a-f]{6}$/i.test(e.target.value) ? e.target.value : '#000000'; } });
      const pick = h('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(obj[fld.key] ?? '') ? obj[fld.key] : '#000000', oninput: (e) => { txt.value = e.target.value; set(e.target.value); } });
      return wrap(fld, h('div', { style: { display: 'flex', gap: '.3rem' } }, pick, txt));
    }
    case 'select':
      return wrap(fld, h('select', { onchange: (e) => { set(e.target.value || undefined); ctx.redraw(); } },
        fld.options.map((o) => h('option', { value: o, selected: (obj[fld.key] ?? fld.default ?? '') === o }, o || '—'))));
    case 'boolean':
      return wrap(fld, h('input', { type: 'checkbox', checked: obj[fld.key] ?? fld.default ?? false, onchange: (e) => { set(e.target.checked); ctx.redraw(); } }), true);
    case 'ref': {
      const list = S.entries[fld.collection] ?? [];
      return wrap(fld, h('select', { onchange: (e) => set(e.target.value || undefined) },
        h('option', { value: '' }, fld.empty ? `— ${fld.empty} —` : '— choose —'),
        (fld.extra ?? []).map((x) => h('option', { value: x.value, selected: x.value === val }, x.label)),
        list.map((x) => h('option', { value: x.id, selected: x.id === val }, x.title))));
    }
    case 'refs': {
      const list = S.entries[fld.collection] ?? [];
      const cur = new Set(obj[fld.key] ?? []);
      return wrap(fld, h('div', { class: 'refs' }, list.map((x) => h('label', {},
        h('input', { type: 'checkbox', checked: cur.has(x.id), onchange: (e) => {
          e.target.checked ? cur.add(x.id) : cur.delete(x.id);
          set(list.map((y) => y.id).filter((id) => cur.has(id)));
        } }), x.title))));
    }
    case 'image': return imageField(fld, obj, ctx, set);
    case 'lettering': return letteringField(fld, obj, ctx, set);
    case 'object': {
      const present = obj[fld.key] && typeof obj[fld.key] === 'object';
      const head = h('div', { class: 'group-head' }, h('span', { class: 'grow' }, fld.label));
      const g = h('div', { class: 'group' }, head);
      if (fld.optional) {
        head.append(h('button', { class: 'mini', onclick: () => {
          if (present) delete obj[fld.key]; else obj[fld.key] = defaults(fld.fields);
          markDirty(); ctx.redraw();
        } }, present ? 'remove' : 'add'));
      }
      if (present || !fld.optional) {
        obj[fld.key] ??= defaults(fld.fields);
        g.append(form(fld.fields, obj[fld.key], ctx));
      }
      return g;
    }
    case 'list': return listField(fld, obj, ctx);
    case 'variant': return variantForm(fld, obj, ctx);
    case 'canvas-items': {
      const n = (obj.items ?? []).length;
      return h('div', { class: 'field' }, h('button', { class: 'primary', onclick: () => openCanvasEditor(obj, ctx) }, `Open canvas editor (${n} item${n === 1 ? '' : 's'})`));
    }
    default:
      return wrap(fld, h('em', {}, `unsupported: ${fld.kind}`));
  }
}

const defaults = (fields) => Object.fromEntries(fields.filter((f) => f.default !== undefined && f.required).map((f) => [f.key, f.default]));

function imageField(fld, obj, ctx, set) {
  const val = obj[fld.key] ?? '';
  const thumb = h('img', { class: 'thumb', src: imgUrl(val, ctx), alt: '' });
  thumb.onerror = () => { thumb.removeAttribute('src'); };
  const text = h('input', { value: val, placeholder: './photo.jpg', oninput: (e) => { set(e.target.value); thumb.src = imgUrl(e.target.value, ctx); } });
  const sel = h('select', { onchange: (e) => { if (!e.target.value) return; text.value = e.target.value; set(e.target.value); thumb.src = imgUrl(e.target.value, ctx); } },
    h('option', { value: '' }, ctx.files.length ? 'pick from this folder…' : '(no photos in this folder yet)'),
    ctx.files.map((f) => h('option', { value: `./${f}`, selected: val === `./${f}` }, f)));
  const doUpload = async (files) => {
    if (!files[0]) return;
    try { const r = await upload(files[0], ctx); text.value = r.file; set(r.file); thumb.src = imgUrl(r.file, ctx); ctx.redraw(); }
    catch (e) { log(`Upload failed: ${e.message}`, 'err'); }
  };
  const box = h('div', { class: 'img-field' }, thumb, h('div', { class: 'ctl' }, h('div', { class: 'row' }, sel,
    h('button', { class: 'mini', onclick: async () => doUpload(await pickFiles(false)) }, 'upload…')), text));
  dropZone(box, doUpload);
  return wrap(fld, box);
}

function letteringField(fld, obj, ctx, set) {
  const val = obj[fld.key] ?? '';
  const prev = h('img', { src: val ? `/files/lettering/${val}.svg` : '', alt: '', style: { height: '2.4rem', filter: 'invert(1)', background: '#fff', borderRadius: '3px' } });
  const sel = h('select', { onchange: (e) => { set(e.target.value); prev.src = `/files/lettering/${e.target.value}.svg`; ctx.redraw?.(); } },
    h('option', { value: '' }, '— choose a drawing —'), S.lettering.map((n) => h('option', { value: n, selected: n === val }, n)));
  const up = h('button', { class: 'mini', onclick: async () => {
    const [file] = await pickFiles(false, '.svg,image/svg+xml');
    if (!file) return;
    try {
      const r = await api('/api/lettering', { method: 'POST', body: file, headers: { 'X-Filename': encodeURIComponent(file.name) } });
      S.lettering = await api('/api/lettering');
      set(r.name); ctx.redraw?.();
      log(`Added drawing “${r.name}”. Black lines were switched to “currentColor”, so you can colour it.`, 'ok');
    } catch (e) { log(`Upload failed: ${e.message}`, 'err'); }
  } }, 'add SVG…');
  return wrap(fld, h('div', { style: { display: 'flex', gap: '.4rem', alignItems: 'center' } }, sel, up, prev));
}

function listField(fld, obj, ctx) {
  obj[fld.key] ??= [];
  const arr = obj[fld.key];
  const isVariant = fld.of.kind === 'variant';
  const g = h('div', { class: 'group' });
  const draw = () => {
    g.replaceChildren(h('div', { class: 'group-head' }, h('span', { class: 'grow' }, `${fld.label} (${arr.length})`)));
    arr.forEach((item, i) => {
      const move = (d) => { const j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; markDirty(); draw(); };
      const name = isVariant ? item[fld.of.key] : (item.label ?? item.alt ?? item.image ?? '');
      const head = h('div', { class: 'li-head' }, h('span', { class: 'grow' }, `${i + 1}. ${name ?? ''}`));
      if (!fld.fixed) head.append(
        h('button', { class: 'mini', title: 'up', onclick: () => move(-1) }, '↑'),
        h('button', { class: 'mini', title: 'down', onclick: () => move(1) }, '↓'),
        h('button', { class: 'mini danger', title: 'remove', onclick: () => { arr.splice(i, 1); markDirty(); draw(); } }, '✕'));
      const body = isVariant ? variantForm(fld.of, item, { ...ctx, redraw: draw }) : form(fld.of.fields, item, { ...ctx, onChange: undefined });
      g.append(h('div', { class: 'listitem' }, head, body));
    });
    if (fld.fixed) { while (arr.length < fld.fixed) arr.push({}); return; }
    const foot = h('div', { style: { display: 'flex', gap: '.4rem', marginTop: '.5rem', flexWrap: 'wrap' } });
    if (isVariant) {
      for (const v of Object.keys(fld.of.variants)) foot.append(h('button', { class: 'mini', onclick: () => { arr.push({ [fld.of.key]: v }); markDirty(); draw(); } }, `+ ${v}`));
    } else {
      foot.append(h('button', { class: 'mini', onclick: () => { arr.push({}); markDirty(); draw(); } }, '+ add'));
    }
    const hasImage = isVariant || fld.of.fields?.some((f) => f.key === 'image');
    if (hasImage) {
      const addPhotos = async (files) => {
        for (const file of files) {
          try {
            const r = await upload(file, ctx);
            arr.push(isVariant ? { [fld.of.key]: 'full', image: r.file, alt: r.title } : { image: r.file, alt: r.title });
          } catch (e) { log(`Upload failed for ${file.name}: ${e.message}`, 'err'); }
        }
        markDirty(); draw();
      };
      foot.append(h('button', { class: 'mini', onclick: async () => addPhotos(await pickFiles(true)) }, isVariant ? '+ photos as full slides…' : '+ photos…'),
        h('span', { class: 'lbl', style: { color: 'var(--dim)', fontSize: '12px' } }, 'or drop photos here'));
      dropZone(g, addPhotos);
    }
    g.append(foot);
  };
  draw();
  return g;
}

function variantForm(fld, obj, ctx) {
  const box = h('div');
  const draw = () => {
    const kind = obj[fld.key];
    const sel = h('select', { onchange: (e) => { obj[fld.key] = e.target.value; markDirty(); draw(); } },
      Object.keys(fld.variants).map((v) => h('option', { value: v, selected: v === kind }, v)));
    box.replaceChildren(h('div', { class: 'field inline', style: { marginBottom: '.4rem' } }, h('div', { class: 'lbl' }, fld.key), sel),
      form(fld.variants[kind] ?? [], obj, ctx));
  };
  draw();
  return box;
}

// ───────────────────────── sidebar ─────────────────────────

const saveExpanded = () => localStorage.setItem('admin.expanded', JSON.stringify([...S.expanded]));

function renderSidebar() {
  const nav = document.getElementById('sidebar');
  nav.replaceChildren();
  const projectIds = new Set((S.entries.projects ?? []).map((p) => p.id));
  for (const [name, def] of Object.entries(S.schema.collections)) {
    // pieces live inside their project; a Pieces section only appears for strays
    const orphans = name === 'pieces' ? (S.entries.pieces ?? []).filter((x) => !projectIds.has(x.project)) : null;
    if (orphans && !orphans.length) continue;
    nav.append(h('h3', {}, orphans ? 'Pieces without a project' : def.label,
      !orphans && !def.single && h('button', { title: `New in ${def.label}`, onclick: () => newDialog(name) }, '+')));
    const ul = h('ul');
    const items = S.entries[name] ?? [];
    const link = (col, x, sub = false) => h('li', { class: sub ? 'sub' : '' }, h('a', {
      href: `#${col}/${x.id}`, class: [S.cur?.collection === col && S.cur?.id === x.id ? 'active' : '', x.draft ? 'draft' : ''].join(' '),
    }, x.title));
    if (name === 'projects') {
      for (const p of items) {
        const pieces = (S.entries.pieces ?? []).filter((x) => x.project === p.id);
        const open = S.expanded.has(p.id);
        const li = link('projects', p);
        const toggle = h('button', {
          class: 'fold', title: open ? 'Hide pieces' : `Show ${pieces.length} piece${pieces.length === 1 ? '' : 's'}`,
          'aria-expanded': String(open),
          onclick: () => {
            open ? S.expanded.delete(p.id) : S.expanded.add(p.id);
            saveExpanded();
            renderSidebar();
          },
        }, open ? '−' : '+');
        li.classList.add('project');
        li.prepend(toggle);
        li.querySelector('a').append(h('span', { class: 'count' }, pieces.length));
        ul.append(li);
        if (open) {
          for (const pc of pieces) ul.append(link('pieces', pc, true));
          ul.append(h('li', { class: 'sub add' }, h('button', { onclick: () => newDialog('pieces', p.id) }, '+ new piece')));
        }
      }
    } else if (orphans) {
      orphans.forEach((x) => ul.append(link('pieces', x)));
    } else items.forEach((x) => ul.append(link(name, x)));
    nav.append(ul);
  }
}

// ───────────────────────── editor ─────────────────────────

function renderHead() {
  const el = document.querySelector('.entry-head');
  if (!el || !S.cur) return;
  el.querySelector('.dirty-dot').textContent = S.dirty ? '● unsaved' : '';
  el.querySelector('.save').disabled = !S.dirty;
}

function summary(b) {
  switch (b.type) {
    case 'text': return (b.text ?? '').slice(0, 80);
    case 'canvas': return `${(b.items ?? []).length} items · ${b.aspect ?? '16/9'}`;
    case 'slides': return `${(b.items ?? []).length} slides`;
    case 'gallery': return `${(b.images ?? []).length} photos · ${b.layout ?? 'column'}`;
    case 'image': return b.image ?? '';
    case 'video': case 'audio': return b.url ?? '';
    case 'credits': return (b.items ?? []).map((i) => i.label).join(', ');
    case 'sketch': return b.src ?? '';
    case 'instrument': return b.sounds ?? '';
    case 'works': return [b.person === 'all' ? 'everyone' : b.person, b.collection, b.limit && `max ${b.limit}`].filter(Boolean).join(' · ');
    case 'profile': return b.person ?? '';
    default: return '';
  }
}

function renderEditor() {
  const ed = document.getElementById('editor');
  const cur = S.cur;
  if (!cur) return;
  const def = S.schema.collections[cur.collection];
  const ctx = { collection: cur.collection, id: cur.id, files: cur.files };
  const head = h('div', { class: 'entry-head' },
    h('div', {}, h('div', { class: 'kind' }, def.label), h('h2', {}, cur.data.title ?? cur.id)),
    h('span', { class: 'dirty-dot' }),
    cur.url && h('button', { onclick: () => showPreview(cur.url) }, 'preview'),
    ...(cur.links ?? []).map((l) => h('button', { onclick: () => showPreview(l.url) }, l.label)),
    h('button', { class: 'primary save', onclick: save, title: 'Save (⌘S)' }, 'Save'));
  const parts = [head, form(def.fields, cur.data, ctx)];
  if (def.body) parts.push(h('div', { class: 'field', style: { marginTop: '.6rem' } }, h('div', { class: 'lbl' }, def.body),
    h('textarea', { value: cur.body ?? '', style: { minHeight: '9rem' }, oninput: (e) => { cur.body = e.target.value; markDirty(); } })));
  if (def.blocksNote) parts.push(h('p', { class: 'hint' }, def.blocksNote));
  if (def.blocks) parts.push(blocksEditor(cur.data, ctx));
  ed.replaceChildren(...parts);
  renderHead();
}

function blocksEditor(data, ctx) {
  data.blocks ??= [];
  const blocks = data.blocks;
  const box = h('section', { class: 'blocks' });
  let dragFrom = null;
  const draw = () => {
    box.replaceChildren(h('h3', {}, 'Blocks'));
    blocks.forEach((b, i) => {
      const bt = S.schema.blockTypes[b.type];
      const key = `${S.cur.collection}/${S.cur.id}/${i}`;
      const open = S.open.has(key);
      const move = (d) => { const j = i + d; if (j < 0 || j >= blocks.length) return; [blocks[i], blocks[j]] = [blocks[j], blocks[i]]; markDirty(); draw(); };
      const card = h('div', { class: 'block' });
      const handle = h('span', { class: 'handle', title: 'drag to reorder', draggable: true }, '⠿');
      handle.addEventListener('dragstart', (e) => { dragFrom = i; card.classList.add('dragging'); e.dataTransfer.setData('text/plain', String(i)); });
      handle.addEventListener('dragend', () => card.classList.remove('dragging'));
      card.addEventListener('dragover', (e) => { if (dragFrom !== null) { e.preventDefault(); card.classList.add('drop-before'); } });
      card.addEventListener('dragleave', () => card.classList.remove('drop-before'));
      card.addEventListener('drop', (e) => {
        if (dragFrom === null) return;
        e.preventDefault();
        const [moved] = blocks.splice(dragFrom, 1);
        blocks.splice(dragFrom < i ? i - 1 : i, 0, moved);
        dragFrom = null; markDirty(); draw();
      });
      const headEl = h('div', { class: 'block-head', onclick: (e) => {
        if (e.target.closest('button') || e.target.classList.contains('handle')) return;
        open ? S.open.delete(key) : S.open.add(key); draw();
      } }, handle, h('span', { class: 'type' }, bt?.label ?? b.type), h('span', { class: 'sum' }, summary(b)),
        h('button', { class: 'mini', title: 'up', onclick: () => move(-1) }, '↑'),
        h('button', { class: 'mini', title: 'down', onclick: () => move(1) }, '↓'),
        h('button', { class: 'mini danger', title: 'delete block', onclick: () => { if (confirm(`Delete this ${bt?.label ?? b.type} block?`)) { blocks.splice(i, 1); markDirty(); draw(); } } }, '✕'));
      card.append(headEl);
      if (open && bt) card.append(h('div', { class: 'block-body' }, form(bt.fields, b, { ...ctx, onChange: () => { headEl.querySelector('.sum').textContent = summary(b); } })));
      box.append(card);
    });
    const sel = h('select', {}, Object.entries(S.schema.blockTypes).map(([k, v]) => h('option', { value: k }, v.label)));
    box.append(h('div', { class: 'add-block' }, sel, h('button', { onclick: () => {
      const t = sel.value;
      const nb = { type: t };
      for (const f of S.schema.blockTypes[t].fields) if (f.default !== undefined) nb[f.key] = f.default;
      if (t === 'text') nb.text = 'Text to come.';
      if (t === 'canvas') nb.items = [];
      if (['gallery'].includes(t)) nb.images = [];
      if (t === 'credits') nb.items = [];
      blocks.push(nb);
      S.open.add(`${S.cur.collection}/${S.cur.id}/${blocks.length - 1}`);
      markDirty(); draw();
    } }, '+ add block')));
  };
  draw();
  return box;
}

async function save() {
  const cur = S.cur;
  try {
    const r = await api(`/api/entry/${cur.collection}/${cur.id}`, { method: 'PUT', body: JSON.stringify({ data: prune(cur.data), body: cur.body }) });
    Object.assign(cur, { data: r.data, body: r.body, files: r.files, url: r.url });
    S.dirty = false;
    S.entries = await api('/api/entries');
    renderSidebar(); renderEditor(); refreshGit();
    if (cur.url) setTimeout(() => showPreview(cur.url), 700);
    log('Saved.', 'ok');
  } catch (e) { log(`Could not save: ${e.message}`, 'err'); }
}
window.addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); if (S.cur && S.dirty) save(); } });

async function openEntry(collection, id) {
  if (S.dirty && !confirm('You have unsaved changes. Leave without saving?')) { history.replaceState(null, '', `#${S.cur.collection}/${S.cur.id}`); return; }
  try {
    const e = await api(`/api/entry/${collection}/${id}`);
    S.cur = e; S.dirty = false;
    // show the piece being edited: open its project in the tree
    if (collection === 'pieces' && e.data.project && !S.expanded.has(e.data.project)) { S.expanded.add(e.data.project); saveExpanded(); }
    renderSidebar(); renderEditor();
    if (e.url) showPreview(e.url);
  } catch (err) { log(`Could not open: ${err.message}`, 'err'); }
}

function route() {
  const [c, id] = location.hash.slice(1).split('/');
  if (c && id) openEntry(c, id);
}
window.addEventListener('hashchange', route);

// ───────────────────────── new entry ─────────────────────────

function newDialog(collection, project) {
  const def = S.schema.collections[collection];
  const v = { title: '', template: collection === 'pieces' ? 'object' : 'empty', project: project ?? (S.cur?.collection === 'projects' ? S.cur.id : '') };
  const fields = [{ key: 'title', kind: 'string', label: 'title', required: true }];
  if (collection === 'pieces') fields.push({ key: 'project', kind: 'ref', collection: 'projects', label: 'project', required: true });
  const templated = def.blocks && collection !== 'people'; // new people start with the classic page
  if (templated) fields.push({ key: 'template', kind: 'select', label: 'template', options: Object.keys(S.schema.templates) });
  const dlg = h('dialog', {}, h('h3', {}, `New: ${def.label}`), form(fields, v, { redraw() {} }),
    templated && h('p', { class: 'hint', style: { color: 'var(--dim)', fontSize: '12px' } },
      Object.entries(S.schema.templates).map(([k, t]) => `${k}: ${t.label}`).join(' · ')),
    h('menu', {}, h('button', { onclick: () => dlg.close() }, 'Cancel'), h('button', { class: 'primary', onclick: async () => {
      try {
        const r = await api(`/api/entry/${collection}`, { method: 'POST', body: JSON.stringify(v) });
        dlg.close(); dlg.remove();
        S.entries = await api('/api/entries');
        S.dirty = false;
        location.hash = `${collection}/${r.id}`;
      } catch (e) { log(e.message, 'err'); }
    } }, 'Create')));
  document.body.append(dlg);
  dlg.showModal();
}

// ───────────────────────── preview & git ─────────────────────────

function showPreview(url) {
  const frame = document.getElementById('preview-frame');
  const full = S.previewBase + url;
  frame.src = full;
  document.getElementById('preview-url').textContent = url;
  document.getElementById('preview-open').href = full;
}
export function reloadPreview() { if (S.cur?.url) showPreview(S.cur.url); }
document.getElementById('btn-reload').onclick = reloadPreview;
document.getElementById('btn-preview').onclick = () => document.querySelector('.layout').classList.toggle('no-preview');

async function refreshGit() {
  try {
    const g = await api('/api/git/status');
    const el = document.getElementById('git-status');
    const parts = [`branch ${g.branch}`];
    parts.push(g.changes.length ? `${g.changes.length} unpublished change${g.changes.length > 1 ? 's' : ''}` : 'no unpublished changes');
    if (g.unpushed) parts.push(`${g.unpushed} commit${g.unpushed > 1 ? 's' : ''} not pushed`);
    el.textContent = parts.join(' · ');
    el.classList.toggle('dirty', g.changes.length > 0 || g.unpushed > 0);
  } catch {}
}

async function busy(btn, label, fn) {
  const old = btn.textContent;
  document.querySelectorAll('.topbar button').forEach((b) => (b.disabled = true));
  btn.textContent = label;
  try { await fn(); } finally {
    document.querySelectorAll('.topbar button').forEach((b) => (b.disabled = false));
    btn.textContent = old;
  }
}

async function doSync(quiet = false) {
  const r = await api('/api/git/sync', { method: 'POST' });
  if (r.ok) { if (!quiet) log(r.out.trim() || 'Up to date.', 'ok'); }
  else if (r.conflict) log(`Someone else changed the same files. Nothing was overwritten; your copy is as it was.\n\nFiles: ${r.files.join(', ')}\n\nAsk for help merging these.\n\n${r.out}`, 'err');
  else log(`Sync failed (are you online?)\n\n${r.out}`, 'err');
  S.entries = await api('/api/entries');
  renderSidebar(); refreshGit();
  if (S.cur && !S.dirty) openEntry(S.cur.collection, S.cur.id);
}

document.getElementById('btn-sync').onclick = (e) => busy(e.target, 'Syncing…', () => doSync());
document.getElementById('btn-check').onclick = (e) => busy(e.target, 'Checking…', async () => {
  const r = await api('/api/check', { method: 'POST' });
  r.ok ? log('All good: the site builds without errors.', 'ok') : log(`The site does not build yet:\n\n${r.out}`, 'err');
});
document.getElementById('btn-publish').onclick = (e) => {
  if (S.dirty) { log('Save first (⌘S), then publish.', 'err'); return; }
  const message = prompt('Describe the change (optional):', '');
  if (message === null) return;
  busy(e.target, 'Publishing…', async () => {
    const r = await api('/api/publish', { method: 'POST', body: JSON.stringify({ message }) });
    if (r.ok) log(r.files.length ? `Published ${r.files.length} file(s). The live site updates in a minute or two.` : 'Nothing new to publish; pushed any waiting commits.', 'ok');
    else if (r.step === 'check') log(`Not published: the site does not build.\n\n${r.out}`, 'err');
    else if (r.conflict) log(`Not published: someone else changed the same files. Your changes are saved in a local commit; nothing was overwritten.\n\nFiles: ${r.files.join(', ')}`, 'err');
    else log(`Not published (step: ${r.step}).\n\n${r.out}`, 'err');
    refreshGit();
  });
};

// ───────────────────────── start ─────────────────────────

(async () => {
  [S.schema, S.entries, S.lettering] = await Promise.all([api('/api/schema'), api('/api/entries'), api('/api/lettering')]);
  S.previewBase = (await api('/api/preview')).url;
  renderSidebar();
  refreshGit();
  doSync(true).catch(() => {});
  route();
})();
