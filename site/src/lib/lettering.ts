// Hand-drawn lettering lives in src/lettering/*.svg and is inlined into the page,
// so `fill="currentColor"` picks up the colour set in CSS.
const files = import.meta.glob('/src/lettering/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

export const letteringNames = Object.keys(files).map((f) => f.split('/').pop()!.replace(/\.svg$/, ''));

export function lettering(name: string): string {
  const key = `/src/lettering/${name.replace(/^lettering\//, '').replace(/\.svg$/, '')}.svg`;
  const svg = files[key];
  if (!svg) {
    throw new Error(`Lettering "${name}" not found. Available: ${letteringNames.join(', ')}`);
  }
  return svg
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\?xml[^>]*>/, '')
    .replace('<svg', '<svg aria-hidden="true" focusable="false"')
    .trim();
}
