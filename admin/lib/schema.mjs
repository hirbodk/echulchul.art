// What the editor shows for each content type and block type.
// Keep in step with site/src/content.config.ts and site/src/lib/blocks-schema.ts
// (the site's schema is the real validator: the "Check" button runs a build).

const f = (key, kind, extra = {}) => ({ key, kind, label: extra.label ?? key, ...extra });

// stored as `draft: true`; hidden entries stay in git and come back when unticked
const hidden = f('draft', 'boolean', { label: 'hidden (not on the site, kept here)' });

const pct = (key, extra) => f(key, 'number', { step: 0.1, ...extra });
const positions = ['top-left', 'top-right', 'bottom-left', 'bottom-right', 'center'];
const photoFields = [
  f('image', 'image', { required: true }),
  f('alt', 'string', { label: 'alt text (describe the photo)' }),
  f('fit', 'select', { options: ['cover', 'contain'], default: 'cover' }),
  f('focus', 'string', { placeholder: '50% 50%', label: 'focus (when cropped)' }),
];

const pageBackground = f('background', 'object', {
  optional: true,
  label: 'full-screen photo behind the page',
  fields: [
    f('image', 'image', { required: true }),
    f('dim', 'number', { step: 0.05, default: 0.55, label: 'dim (0–1)' }),
    f('grayscale', 'boolean'),
    f('blur', 'number', { label: 'blur (px)' }),
  ],
});

export const canvasItemFields = [
  f('type', 'select', { options: ['drawing', 'text', 'image'], required: true }),
  f('src', 'lettering', { label: 'drawing', showIf: { type: 'drawing' } }),
  f('image', 'image', { showIf: { type: 'image' } }),
  f('text', 'string', { showIf: { type: 'text' }, label: 'text (Markdown allowed)' }),
  f('label', 'string', { label: 'accessible name (what it says / shows)' }),
  f('link', 'string', { placeholder: '/works/…' }),
  pct('x', { label: 'x %' }),
  pct('y', { label: 'y %' }),
  pct('width', { label: 'width %' }),
  f('rotate', 'number', { label: 'rotate °' }),
  f('z', 'number', { label: 'layer (z)' }),
  f('color', 'color'),
  f('hoverColor', 'color', { label: 'hover colour' }),
  f('size', 'number', { step: 0.1, label: 'text size (% of width)', showIf: { type: 'text' } }),
  f('font', 'select', { options: ['', 'display', 'body', 'mono', 'hand'], showIf: { type: 'text' } }),
  f('mobile', 'object', {
    optional: true,
    label: 'phone position (optional)',
    fields: [pct('x'), pct('y'), pct('width'), f('rotate', 'number'), f('hidden', 'boolean', { label: 'hide on phones' })],
  }),
];

export const blockTypes = {
  canvas: {
    label: 'Canvas (free layout)',
    fields: [
      f('aspect', 'string', { default: '16/9', placeholder: '16/9 or viewport' }),
      f('mobileAspect', 'string', { placeholder: 'e.g. 4/5' }),
      f('mobileMode', 'select', { options: ['stack', 'scale'], default: 'stack', label: 'on phones' }),
      f('background', 'object', {
        optional: true,
        fields: [
          f('kind', 'select', { options: ['image', 'video', 'sketch', 'color'], default: 'image' }),
          f('image', 'image', { showIf: { kind: 'image' } }),
          f('src', 'string', { label: 'video URL / sketch folder', showIf: { kind: ['video', 'sketch'] } }),
          f('poster', 'image', { showIf: { kind: ['video', 'sketch'] } }),
          f('color', 'color', { showIf: { kind: 'color' } }),
          f('dim', 'number', { step: 0.05, label: 'dim (0–1)' }),
          f('grayscale', 'boolean'),
        ],
      }),
      f('items', 'canvas-items'),
    ],
  },
  slides: {
    label: 'Full-screen slides',
    fields: [
      f('snap', 'boolean', { default: true, label: 'settle on each slide' }),
      f('items', 'list', {
        label: 'slides',
        of: f('slide', 'variant', {
          key: 'layout',
          variants: {
            full: [...photoFields, f('text', 'markdown'), f('textPosition', 'select', { options: positions, default: 'bottom-left' }),
              f('textColor', 'color'), f('dim', 'number', { step: 0.05 })],
            split: [f('images', 'list', { of: f('photo', 'object', { fields: photoFields }), fixed: 2 })],
            text: [f('side', 'select', { options: ['left', 'right'], default: 'left' }), f('title', 'boolean', { label: 'show page title' }),
              f('text', 'markdown'), f('textColor', 'color'), ...photoFields],
          },
        }),
      }),
    ],
  },
  title: { label: 'Title', fields: [f('text', 'string', { label: 'override title (optional)' })] },
  text: {
    label: 'Text',
    fields: [
      f('text', 'markdown', { required: true }),
      f('align', 'select', { options: ['left', 'center', 'right'], default: 'left' }),
      f('width', 'select', { options: ['narrow', 'normal', 'wide'], default: 'normal' }),
      f('color', 'color'),
    ],
  },
  image: {
    label: 'Image',
    fields: [
      f('image', 'image', { required: true }),
      f('alt', 'string', { label: 'alt text' }),
      f('caption', 'string'),
      f('width', 'select', { options: ['narrow', 'contained', 'full'], default: 'contained' }),
    ],
  },
  gallery: {
    label: 'Gallery',
    fields: [
      f('layout', 'select', { options: ['column', 'grid'], default: 'column' }),
      f('images', 'list', { of: f('photo', 'object', { fields: [f('image', 'image', { required: true }), f('alt', 'string'), f('caption', 'string')] }), photos: true }),
    ],
  },
  video: {
    label: 'Video',
    fields: [f('url', 'string', { required: true, placeholder: 'https://vimeo.com/…' }), f('title', 'string'), f('poster', 'image'), f('aspect', 'string', { default: '16/9' })],
  },
  audio: { label: 'Audio', fields: [f('url', 'string', { required: true, placeholder: 'https://soundcloud.com/…' }), f('title', 'string')] },
  credits: {
    label: 'Credits',
    fields: [f('title', 'string'), f('items', 'list', { of: f('line', 'object', { fields: [f('label', 'string'), f('value', 'string')] }) })],
  },
  sketch: {
    label: 'Sketch (p5.js / HTML)',
    fields: [
      f('src', 'string', { required: true, label: 'folder in site/public/sketches' }),
      f('title', 'string', { required: true }),
      f('aspect', 'string', { default: '16/9' }),
      f('still', 'image', { label: 'still image' }),
      f('phone', 'select', { options: ['still', 'live'], default: 'still', label: 'on phones' }),
    ],
  },
  instrument: {
    label: 'Instrument (number keys play sounds)',
    fields: [
      f('sounds', 'string', { required: true, label: 'folder in site/public/sounds (1.wav, 2.wav, …)' }),
      f('notes', 'number', { required: true, default: 5, label: 'number of notes (1–9)' }),
    ],
  },
  works: {
    label: 'Works grid (projects)',
    fields: [
      f('person', 'ref', { collection: 'people', extra: [{ value: 'all', label: 'everyone' }], empty: "this page's person / everyone",
        label: 'whose works' }),
      f('collection', 'ref', { collection: 'collections', empty: 'any collection', label: 'only collection' }),
      f('limit', 'number', { label: 'at most (empty = all)' }),
      f('pieces', 'boolean', { label: 'also list pieces' }),
      f('heading', 'string', { placeholder: 'Projects' }),
    ],
  },
  profile: {
    label: 'Profile (photo, name, bio, links)',
    fields: [f('person', 'ref', { collection: 'people', empty: "this page's person", label: 'person' })],
  },
  embed: { label: 'Raw HTML (trusted only)', fields: [f('html', 'markdown', { label: 'HTML' })] },
};

export const collections = {
  projects: {
    label: 'Projects', folder: true, url: (id) => `/works/${id}`,
    fields: [
      f('title', 'string', { required: true }), f('year', 'number'), f('summary', 'string'),
      f('people', 'refs', { collection: 'people' }), f('collections', 'refs', { collection: 'collections' }),
      f('cover', 'image'), pageBackground, f('order', 'number'), hidden,
    ],
    blocks: true,
  },
  pieces: {
    label: 'Pieces', folder: true, url: (id, data) => `/works/${data.project}/${id}`,
    fields: [
      f('title', 'string', { required: true }), f('project', 'ref', { collection: 'projects', required: true }),
      f('artists', 'refs', { collection: 'people' }), f('year', 'number'), f('thumbnail', 'image'),
      f('excerpt', 'string'), f('template', 'readonly'), pageBackground, f('order', 'number'),
      hidden,
    ],
    blocks: true,
  },
  people: {
    label: 'People', folder: true, url: (id) => `/people/${id}`,
    // the fixed overview page; /people/<id>/ shows the blocks once there are any
    links: (id) => [{ label: 'works page', url: `/people/${id}/works` }],
    fields: [
      f('title', 'string', { required: true, label: 'name' }), f('role', 'string'), f('photo', 'image'),
      f('links', 'list', { label: 'links (Instagram, website, mailto:…)', of: f('link', 'object', { fields: [f('label', 'string'), f('url', 'string', { placeholder: 'https://… or mailto:…' })] }) }),
      f('order', 'number'), hidden,
      f('theme', 'select', { options: ['dark', 'collage'], default: 'dark', label: 'theme (own page)' }),
      f('header', 'boolean', { default: true, label: 'show header (own page)' }), pageBackground,
    ],
    body: 'bio (Markdown)',
    blocks: true,
    blocksNote: 'Own page at /people/…/ — leave empty for the classic page (profile + works). The works page /people/…/works/ always shows profile + works.',
  },
  collections: {
    label: 'Collections (tags)', folder: false, url: (id) => `/collections/${id}`,
    fields: [f('title', 'string', { required: true }), f('description', 'string'), f('order', 'number')],
  },
  pages: {
    label: 'Pages', folder: true, url: (id) => (id === 'home' ? '/' : `/${id}`),
    fields: [
      f('title', 'string', { required: true }), f('theme', 'select', { options: ['dark', 'collage'], default: 'dark' }),
      f('header', 'boolean', { default: true, label: 'show header' }), pageBackground,
      f('draft', 'boolean', { label: 'hidden (not on the site; the home page always shows)' }),
    ],
    blocks: true,
  },
};

// Site-wide options: a single entry (settings/site/index.md), no "+ new".
collections.settings = {
  label: 'Site settings', folder: true, single: true,
  fields: [
    f('favicon', 'image', { label: 'favicon: browser tab icon (square SVG or PNG; empty = default)' }),
    f('shortcuts', 'list', {
      label: 'shortcuts: /from → to (e.g. /setayesh → /people/setayesh)',
      of: f('shortcut', 'object', { fields: [
        f('from', 'string', { placeholder: 'setayesh (one word: a–z, 0–9, -)' }),
        f('to', 'string', { placeholder: '/people/setayesh or https://…' }),
      ] }),
    }),
  ],
};

// Templates = starting block lists. Every block here must already be valid.
export const templates = {
  performance: {
    label: 'Performance (canvas hero, title, credits, text, gallery)',
    blocks: [
      { type: 'canvas', aspect: '16/9', items: [] },
      { type: 'title' },
      { type: 'credits', items: [{ label: 'Performance', value: '…' }, { label: 'Sound', value: '…' }] },
      { type: 'text', width: 'narrow', text: 'Text to come.' },
      { type: 'gallery', layout: 'column', images: [] },
    ],
  },
  object: {
    label: 'Object (title, text, photo grid)',
    blocks: [{ type: 'title' }, { type: 'text', width: 'narrow', text: 'Text to come.' }, { type: 'gallery', layout: 'grid', images: [] }],
  },
  text: { label: 'Text (title, text)', blocks: [{ type: 'title' }, { type: 'text', width: 'narrow', text: 'Text to come.' }] },
  empty: { label: 'Empty', blocks: [] },
};

/** JSON-safe version for the browser (drops functions). */
export function describe() {
  const cols = Object.fromEntries(
    Object.entries(collections).map(([k, v]) => [k, { label: v.label, folder: v.folder, fields: v.fields, blocks: !!v.blocks, blocksNote: v.blocksNote ?? null, body: v.body ?? null, single: !!v.single }]),
  );
  return { collections: cols, blockTypes, templates, canvasItemFields };
}
