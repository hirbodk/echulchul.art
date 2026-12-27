// @ts-check
import { defineConfig, fontProviders } from 'astro/config';
import { shortcutRedirects } from './src/lib/shortcuts.mjs';

// Fonts are downloaded at build time and served from our own domain
// (no requests to Google from visitors' browsers).
const google = fontProviders.google();

// Dev server only: sketches run in <iframe sandbox="allow-scripts"> (an opaque,
// "cross-site" origin). Vite's dev server refuses cross-site script requests, which
// would stop sketches loading their own JS (e.g. p5). Static hosting has no such rule.
/** @type {import('vite').Plugin} */
const sketchesInDev = {
  name: 'sketches-in-dev',
  enforce: 'post',
  configureServer(server) {
    // runs after Astro has put its own guard first in the stack
    return () => {
      server.middlewares.stack.unshift({
        route: '',
        handle: (req, _res, next) => {
          if (req.url?.startsWith('/sketches/')) delete req.headers['sec-fetch-site'];
          next();
        },
      });
    };
  },
};

export default defineConfig({
  site: 'https://echulchul.art',
  vite: { plugins: [sketchesInDev] },
  // /setayesh → /people/setayesh etc., edited in the admin under Site settings
  redirects: shortcutRedirects(new URL('./src/content/', import.meta.url)),
  fonts: [
    { provider: google, name: 'IM Fell English', cssVariable: '--font-display', styles: ['normal', 'italic'], fallbacks: ['serif'] },
    { provider: google, name: 'Cormorant Garamond', cssVariable: '--font-body', weights: [300, 400, 600], styles: ['normal', 'italic'], fallbacks: ['serif'] },
    { provider: google, name: 'Courier Prime', cssVariable: '--font-mono', styles: ['normal', 'italic'], fallbacks: ['monospace'] },
    // Placeholder "hand-drawn" face, only until real scanned lettering SVGs exist.
    { provider: google, name: 'Reenie Beanie', cssVariable: '--font-hand', fallbacks: ['cursive'] },
  ],
});
