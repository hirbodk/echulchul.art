// Image size presets. The browser picks the smallest file that is sharp enough
// for the screen (srcset + sizes), so phones and thumbnails get small files.

/**
 * WebP quality for all photos: ~22% smaller than the default (80), no visible
 * difference on our photos. Set per image (not in astro.config) so that changing
 * it also renews Astro's image cache.
 */
export const quality = 72;

/** Widths to generate, per use. More steps = closer fit = fewer wasted bytes. */
export const widths = {
  /** full-screen photos (slides, backgrounds) */
  screen: [640, 960, 1280, 1600, 2000, 2400],
  /** photos in the text column */
  column: [480, 800, 1280, 1720],
  /** images up to the page width */
  content: [480, 800, 1280, 1600, 2000, 2400],
  /** grid tiles, covers */
  tile: [320, 480, 800, 1200],
  /** small list thumbnails */
  thumb: [160, 320],
};

/**
 * `sizes` for a photo shown whole (object-fit: contain) in a box `share` of the
 * screen wide and about a screen tall. When the screen is wider than the photo,
 * the photo is limited by height and only needs (height × aspect) pixels across.
 */
export function containSizes(img: ImageMetadata, share = 1): string {
  const r = img.width / img.height;
  const vh = `${Math.round(r * 100)}vh`;
  const wider = (s: number) => `(min-aspect-ratio: ${Math.round((r / s) * 1000)}/1000)`;
  if (share === 1) return `${wider(1)} ${vh}, 100vw`;
  // split view: two photos side by side on wide screens, stacked on phones
  return [
    `(min-width: 701px) and ${wider(share)} ${vh}`,
    `(min-width: 701px) ${Math.round(share * 100)}vw`,
    `${wider(1)} ${vh}`,
    '100vw',
  ].join(', ');
}
