import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// Content Security Policy for the built site. GitHub Pages cannot send HTTP headers,
// so the policy ships as a <meta> tag. It is added at build time only, because the
// dev server injects inline scripts for hot reload.
// When a feature needs a new external host (map tiles, geocoder, model API), add it to
// connect-src / img-src here in the same PR and say why (see docs/ARCHITECTURE.md).
const csp = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  // OpenFreeMap (D-14): the day review map fetches its style JSON, vector tiles, glyphs and sprites
  // from this host. Sprite images are decoded to blobs, which img-src already allows.
  "connect-src 'self' https://tiles.openfreemap.org",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');

const cspMeta = (): Plugin => ({
  name: 'csp-meta',
  apply: 'build',
  transformIndexHtml: (html) =>
    html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />`),
});

export default defineConfig({
  // The Pages workflow sets BASE_PATH to "/<repository>/"; locally the app is served from "/".
  base: process.env.BASE_PATH ?? '/',
  plugins: [react(), cspMeta()],
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
