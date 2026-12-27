// Schema for page blocks. New block type = one entry here + one component in src/blocks/.
import { z } from 'astro/zod';
import type { SchemaContext } from 'astro:content';

type ImageFn = SchemaContext['image'];

// Percentages may be written as `42` or `"42%"`.
const pct = z.union([z.number(), z.string()]).transform((v) => parseFloat(String(v)));

export function blocksSchema(image: ImageFn) {
  const placement = z.object({
    x: pct,
    y: pct,
    width: pct.optional(),
    rotate: z.number().optional(),
    hidden: z.boolean().optional(),
  });

  const canvasItem = z.object({
    type: z.enum(['drawing', 'text', 'image']),
    /** drawing: name of an SVG in src/lettering (e.g. "works") */
    src: z.string().optional(),
    /** image: file next to the page's index.md */
    image: image().optional(),
    /** text: the words (Markdown inline allowed) */
    text: z.string().optional(),
    /** any item can be a link */
    link: z.string().optional(),
    /** accessible name; required for drawings and images */
    label: z.string().optional(),
    x: pct,
    y: pct,
    width: pct.default(20),
    rotate: z.number().default(0),
    z: z.number().default(1),
    color: z.string().optional(),
    hoverColor: z.string().optional(),
    /** text size in % of canvas width */
    size: z.number().optional(),
    font: z.enum(['display', 'body', 'mono', 'hand']).optional(),
    /** optional phone layout */
    mobile: placement.partial().optional(),
  });

  const canvas = z.object({
    type: z.literal('canvas'),
    /** "16/9", "4/5", … or "viewport" (fills the screen) */
    aspect: z.string().default('16/9'),
    mobileAspect: z.string().optional(),
    /** phones without per-item `mobile`: shrink everything, or stack items in a column */
    mobileMode: z.enum(['scale', 'stack']).default('stack'),
    background: z
      .object({
        kind: z.enum(['image', 'video', 'sketch', 'color']),
        image: image().optional(),
        src: z.string().optional(),
        poster: image().optional(),
        color: z.string().optional(),
        /** darken the background, 0–1 */
        dim: z.number().default(0),
        /** grayscale until hover, like the rest of the theme */
        grayscale: z.boolean().default(false),
      })
      .optional(),
    items: z.array(canvasItem).default([]),
  });

  const text = z.object({
    type: z.literal('text'),
    text: z.string(),
    align: z.enum(['left', 'center', 'right']).default('left'),
    width: z.enum(['narrow', 'normal', 'wide']).default('normal'),
    color: z.string().optional(),
  });

  const title = z.object({
    type: z.literal('title'),
    /** override the page title */
    text: z.string().optional(),
  });

  const img = z.object({
    type: z.literal('image'),
    image: image(),
    alt: z.string().default(''),
    caption: z.string().optional(),
    width: z.enum(['narrow', 'contained', 'full']).default('contained'),
  });

  const gallery = z.object({
    type: z.literal('gallery'),
    layout: z.enum(['column', 'grid']).default('column'),
    images: z.array(
      z.object({ image: image(), alt: z.string().default(''), caption: z.string().optional() }),
    ),
  });

  const video = z.object({
    type: z.literal('video'),
    /** Vimeo / YouTube page URL, or a direct .mp4/.webm URL */
    url: z.string().url(),
    title: z.string().optional(),
    poster: image().optional(),
    aspect: z.string().default('16/9'),
  });

  const audio = z.object({
    type: z.literal('audio'),
    /** SoundCloud track/playlist URL, or a direct audio file URL */
    url: z.string().url(),
    title: z.string().optional(),
  });

  const credits = z.object({
    type: z.literal('credits'),
    title: z.string().optional(),
    items: z.array(z.object({ label: z.string(), value: z.string() })),
  });

  const sketch = z.object({
    type: z.literal('sketch'),
    /** folder name in public/sketches/ */
    src: z.string(),
    title: z.string(),
    aspect: z.string().default('16/9'),
    /** shown before load, on phones (if phone: still), and if loading fails */
    still: image().optional(),
    phone: z.enum(['live', 'still']).default('still'),
  });

  // Recorded notes played with the number keys (or by tapping the numbers).
  const instrument = z.object({
    type: z.literal('instrument'),
    /** folder name in public/sounds/, holding 1.wav, 2.wav, … */
    sounds: z.string(),
    /** how many notes (one key and one file each) */
    notes: z.number().int().min(1).max(9),
  });

  // Full-screen slides (Katya-style project pages): each slide fills the screen.
  const photo = z.object({
    image: image(),
    alt: z.string().default(''),
    /** cover = fill and crop; contain = whole photo on black */
    fit: z.enum(['cover', 'contain']).default('cover'),
    /** which part stays visible when cropping, e.g. "50% 20%" */
    focus: z.string().default('50% 50%'),
  });
  const position = z.enum(['top-left', 'top-right', 'bottom-left', 'bottom-right', 'center']);
  const slide = z.discriminatedUnion('layout', [
    // one photo, edge to edge, optional text on top
    photo.extend({
      layout: z.literal('full'),
      text: z.string().optional(),
      textPosition: position.default('bottom-left'),
      textColor: z.string().optional(),
      dim: z.number().default(0),
    }),
    // two photos side by side
    z.object({ layout: z.literal('split'), images: z.array(photo).length(2) }),
    // a text panel next to a photo; `title: true` puts the page title in the panel
    photo.extend({
      layout: z.literal('text'),
      side: z.enum(['left', 'right']).default('left'),
      title: z.boolean().default(false),
      text: z.string().default(''),
      textColor: z.string().optional(),
    }),
  ]);
  const slides = z.object({
    type: z.literal('slides'),
    /** scrolling settles on each slide */
    snap: z.boolean().default(true),
    items: z.array(slide).min(1),
  });

  // Grid of projects (the "works" format), optionally with the pieces as rows.
  // person: empty = the person whose page this is (or everyone elsewhere), "all" = everyone.
  const optId = z.string().optional().transform((v) => v || undefined);
  const works = z.object({
    type: z.literal('works'),
    person: optId,
    /** only projects tagged with this collection, e.g. "clay" */
    collection: optId,
    /** at most this many projects */
    limit: z.number().optional(),
    /** also list the pieces below the grid */
    pieces: z.boolean().default(false),
    heading: z.string().optional(),
  });

  // Photo, name, role, bio and links of a person (empty = the person whose page this is).
  const profile = z.object({
    type: z.literal('profile'),
    person: optId,
  });

  const embed = z.object({
    type: z.literal('embed'),
    /** raw HTML: trusted content only */
    html: z.string(),
  });

  return z
    .array(z.discriminatedUnion('type', [canvas, text, title, img, gallery, video, audio, credits, sketch, instrument, slides, works, profile, embed]))
    .default([]);
}

export type Block = z.infer<ReturnType<typeof blocksSchema>>[number];

/** Optional full-screen photo behind a whole page (stays put while content scrolls over it). */
export function pageBackgroundSchema(image: ImageFn) {
  return z
    .object({
      image: image(),
      /** darken the photo so text stays readable, 0–1 */
      dim: z.number().default(0.55),
      grayscale: z.boolean().default(false),
      /** blur in px, softens busy photos behind text */
      blur: z.number().default(0),
    })
    .optional();
}
