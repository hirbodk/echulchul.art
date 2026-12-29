// Canvas editor: drag, resize and rotate items over the background (Moveable.js).
// Positions are saved as % of the canvas, desktop or phone (item.mobile).
import { h, form, imgUrl, markDirty, state, log } from './app.js';

const svgCache = new Map();
async function svgOf(name) {
  if (!name) return '';
  if (!svgCache.has(name)) {
    const res = await fetch(`/files/lettering/${name}.svg`);
    const txt = res.ok ? await res.text() : '';
    // inline it: strip comments/scripts, keep currentColor
    svgCache.set(name, txt.replace(/<!--[\s\S]*?-->/g, '').replace(/<script[\s\S]*?<\/script>/gi, ''));
  }
  return svgCache.get(name);
}

const ratio = (s, fallback) => {
  const m = String(s ?? '').match(/^\s*([\d.]+)\s*\/\s*([\d.]+)\s*$/);
  return m ? Number(m[1]) / Number(m[2]) : fallback;
};
const round = (n) => Math.round(n * 10) / 10;
/** Positions may be written as 42 or "42%". */
const num = (v, d = 0) => { const n = parseFloat(v); return Number.isFinite(n) ? n : d; };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function openCanvasEditor(block, ctx) {
  block.items ??= [];
  const items = block.items;
  let phone = false;
  let selected = null;
  let moveable = null;

  const stage = h('div', { class: 'stage' });
  const area = h('div', { class: 'cv-area' }, stage);
  const inspector = h('aside', { class: 'cv-inspector' });
  const note = h('span', { class: 'note' });
  const modeBtn = h('button', { onclick: () => { phone = !phone; modeBtn.textContent = phone ? '📱 Phone' : '🖥 Desktop'; select(null); layout(); } }, '🖥 Desktop');

  const letterSel = h('select', {}, h('option', { value: '' }, '+ drawing…'), state.lettering.map((n) => h('option', { value: n }, n)));
  letterSel.onchange = () => {
    if (!letterSel.value) return;
    add({ type: 'drawing', src: letterSel.value, label: letterSel.value.replace(/-/g, ' '), x: 40, y: 40, width: 20, rotate: 0, z: 2, color: '#d9c9a3' });
    letterSel.value = '';
  };
  const imgSel = h('select', {}, h('option', { value: '' }, '+ image…'), ctx.files.map((f) => h('option', { value: `./${f}` }, f)));
  imgSel.onchange = () => {
    if (!imgSel.value) return;
    add({ type: 'image', image: imgSel.value, label: '', x: 40, y: 40, width: 15, rotate: 0, z: 2 });
    imgSel.value = '';
  };

  const overlay = h('div', { class: 'cv' },
    h('div', { class: 'cv-bar' },
      h('strong', {}, 'Canvas'), modeBtn, letterSel,
      h('button', { onclick: () => add({ type: 'text', text: 'new text', x: 40, y: 40, width: 25, rotate: 0, z: 3, size: 1.6, font: 'body', color: '#e8e4d9' }) }, '+ text'),
      imgSel, note, h('div', { style: { flex: 1 } }),
      h('button', { class: 'primary', onclick: close }, 'Done')),
    h('div', { class: 'cv-main' }, area, inspector));
  document.body.append(overlay);

  function close() {
    moveable?.destroy();
    window.removeEventListener('resize', layout);
    window.removeEventListener('keydown', onKey);
    overlay.remove();
    ctx.redraw?.();
  }

  function add(item) { items.push(item); markDirty(); render().then(() => select(items.length - 1)); }

  // size the stage to fit the area at the right aspect ratio
  function layout() {
    const viewport = block.aspect === 'viewport';
    const deskRatio = viewport ? 16 / 10 : ratio(block.aspect, 16 / 9);
    const r = phone ? ratio(block.mobileAspect, viewport ? 375 / 740 : deskRatio) : deskRatio;
    const maxW = phone ? 375 : area.clientWidth - 64;
    const maxH = area.clientHeight - 64;
    let w = Math.min(maxW, maxH * r);
    stage.style.width = `${w}px`;
    stage.style.height = `${w / r}px`;
    note.textContent = phone
      ? (block.mobileMode === 'stack'
        ? 'Phone: items marked “auto” stack in a column. Move one to give it a fixed phone position.'
        : 'Phone: everything scales down. Move an item to give it its own phone position.')
      : 'Drag to move · handles to resize/rotate · arrow keys nudge';
    render();
  }

  const pos = (it) => {
    const m = it.mobile ?? {};
    return phone
      ? { x: num(m.x ?? it.x), y: num(m.y ?? it.y), w: num(m.width ?? it.width, 20), r: num(m.rotate ?? it.rotate), auto: m.x === undefined && m.y === undefined, hidden: !!m.hidden }
      : { x: num(it.x), y: num(it.y), w: num(it.width, 20), r: num(it.rotate), auto: false, hidden: false };
  };

  async function render() {
    const keep = selected;
    moveable?.destroy(); moveable = null;
    stage.replaceChildren();
    const bg = block.background;
    if (bg) {
      const b = h('div', { class: 'bg', style: { background: bg.color ?? '#0a0a08' } });
      const src = bg.kind === 'image' ? bg.image : bg.poster;
      if (src) b.append(h('img', { src: imgUrl(src, ctx), alt: '', style: { filter: bg.grayscale ? 'grayscale(1)' : '' } }));
      if (bg.dim) b.append(h('div', { class: 'dim', style: { opacity: bg.dim } }));
      stage.append(b);
    }
    for (const [i, it] of items.entries()) {
      const p = pos(it);
      const el = h('div', { class: `it ${it.type}${phone && block.mobileMode === 'stack' && p.auto ? ' auto' : ''}${p.hidden ? ' hidden-m' : ''}`, 'data-i': i });
      Object.assign(el.style, { left: `${p.x}%`, top: `${p.y}%`, width: `${p.w}%`, transform: `rotate(${p.r}deg)`, zIndex: it.z ?? 1, color: it.color ?? '#e8e4d9' });
      if (it.type === 'drawing') el.innerHTML = await svgOf(it.src);
      else if (it.type === 'image') el.append(h('img', { src: imgUrl(it.image, ctx), alt: '' }));
      else {
        // line breaks as on the site: Enter or <br>
        el.innerHTML = esc(it.text).replace(/&lt;br\s*\/?&gt;|\r?\n/gi, '<br>');
        const fam = { display: 'Georgia, serif', body: 'Georgia, serif', mono: 'Courier, monospace', hand: 'cursive' }[it.font] ?? 'Georgia, serif';
        Object.assign(el.style, { fontSize: `${it.size ?? 1.4}cqw`, fontFamily: fam });
      }
      el.addEventListener('pointerdown', () => { if (selected !== i) select(i); });
      stage.append(el);
    }
    if (keep !== null && keep < items.length) select(keep, true);
  }

  function select(i, silent = false) {
    selected = i;
    moveable?.destroy(); moveable = null;
    stage.querySelectorAll('.it').forEach((el) => el.classList.toggle('sel', Number(el.dataset.i) === i));
    if (i === null) { inspector.replaceChildren(h('p', { style: { color: 'var(--dim)' } }, 'Click an item to edit it, or add one from the bar above.')); return; }
    const el = stage.querySelector(`.it[data-i="${i}"]`);
    const keepRatio = items[i].type !== 'text';
    moveable = new window.Moveable(stage, {
      target: el, draggable: true, resizable: true, rotatable: true, keepRatio, origin: false,
      renderDirections: keepRatio ? ['nw', 'ne', 'sw', 'se'] : ['e', 'w'], throttleRotate: 1,
    });
    moveable.on('drag', (e) => { e.target.style.left = `${e.left}px`; e.target.style.top = `${e.top}px`; })
      .on('resize', (e) => { e.target.style.width = `${e.width}px`; e.target.style.left = `${e.drag.left}px`; e.target.style.top = `${e.drag.top}px`; })
      .on('rotate', (e) => { e.target.style.transform = e.drag.transform; })
      .on('dragEnd', commit).on('resizeEnd', commit).on('rotateEnd', commit);
    if (!silent || !inspector.firstChild?.dataset?.i || inspector.firstChild.dataset.i !== String(i)) drawInspector(i);
  }

  function commit({ target }) {
    const i = Number(target.dataset.i);
    const it = items[i];
    const W = stage.clientWidth, H = stage.clientHeight;
    const rot = Number((target.style.transform.match(/rotate\(([-\d.]+)deg\)/) ?? [])[1] ?? 0);
    const vals = { x: round(target.offsetLeft / W * 100), y: round(target.offsetTop / H * 100), width: round(target.offsetWidth / W * 100), rotate: round(rot) };
    if (phone) it.mobile = { ...(it.mobile ?? {}), ...vals };
    else Object.assign(it, vals);
    markDirty();
    drawInspector(i);
    render();
  }

  function drawInspector(i) {
    const it = items[i];
    const fields = state.schema.canvasItemFields.filter((f) => f.key !== 'mobile');
    const box = h('div', { 'data-i': i },
      h('div', { style: { display: 'flex', gap: '.4rem', marginBottom: '.6rem', flexWrap: 'wrap' } },
        h('strong', { style: { flex: 1 } }, `Item ${i + 1}`),
        h('button', { class: 'mini', title: 'bring forward', onclick: () => { it.z = num(it.z, 1) + 1; markDirty(); render(); drawInspector(i); } }, 'z+'),
        h('button', { class: 'mini', title: 'send back', onclick: () => { it.z = num(it.z, 1) - 1; markDirty(); render(); drawInspector(i); } }, 'z−'),
        h('button', { class: 'mini', onclick: () => { items.push(structuredClone({ ...it, x: num(it.x) + 3, y: num(it.y) + 3 })); markDirty(); render().then(() => select(items.length - 1)); } }, 'duplicate'),
        h('button', { class: 'mini danger', onclick: () => { items.splice(i, 1); markDirty(); selected = null; render(); select(null); } }, 'delete')),
      form(fields, it, { ...ctx, onChange: () => render() }));
    // phone position block
    const m = it.mobile ?? {};
    const hasPos = m.x !== undefined || m.y !== undefined;
    box.append(h('div', { class: 'group', style: { marginTop: '.8rem' } },
      h('div', { class: 'group-head' }, h('span', { class: 'grow' }, 'On phones')),
      h('p', { style: { margin: '0 0 .4rem', fontSize: '12px', color: 'var(--dim)' } },
        hasPos ? `Own phone position: ${num(m.x)}% / ${num(m.y)}%, width ${num(m.width ?? it.width, 20)}%` : `No phone position: follows “${block.mobileMode ?? 'stack'}”.`),
      h('div', { style: { display: 'flex', gap: '.4rem', flexWrap: 'wrap' } },
        hasPos && h('button', { class: 'mini', onclick: () => { const { hidden } = m; it.mobile = hidden ? { hidden } : undefined; if (!it.mobile) delete it.mobile; markDirty(); render(); drawInspector(i); } }, 'remove phone position'),
        h('label', { style: { display: 'flex', gap: '.3rem', alignItems: 'center', fontSize: '12px' } },
          h('input', { type: 'checkbox', checked: !!m.hidden, onchange: (e) => { it.mobile = { ...(it.mobile ?? {}), hidden: e.target.checked || undefined }; if (!e.target.checked) delete it.mobile.hidden; if (!Object.keys(it.mobile).length) delete it.mobile; markDirty(); render(); } }),
          'hide on phones'))));
    inspector.replaceChildren(box);
  }

  function onKey(e) {
    if (selected === null || e.target.closest('input, textarea, select')) return;
    const d = e.shiftKey ? 2 : 0.5;
    const k = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key];
    if (!k) return;
    e.preventDefault();
    const it = items[selected];
    const p = pos(it);
    const tgt = phone ? (it.mobile = { ...(it.mobile ?? {}) }) : it;
    tgt.x = round(p.x + k[0]); tgt.y = round(p.y + k[1]);
    markDirty(); render(); drawInspector(selected);
  }

  window.addEventListener('resize', layout);
  window.addEventListener('keydown', onKey);
  requestAnimationFrame(() => { layout(); select(null); });
}
