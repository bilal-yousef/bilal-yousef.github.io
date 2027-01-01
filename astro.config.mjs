import { resolve } from 'node:path';
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { markdown } from './src/lib/markdown.mjs';

// The tests and the workspace preview build a throwaway copy from their own folder (see src/lib/content-folder.ts).
const copy = process.env.CONTENT;
const beside = (name) => resolve(copy, '..', name);

export default defineConfig({
  site: 'https://bilal-yousef.github.io',
  trailingSlash: 'always',
  outDir: copy ? beside('dist') : './dist',
  cacheDir: copy ? beside('cache') : './node_modules/.astro',
  integrations: [sitemap()],
  build: { inlineStylesheets: 'never' },
  devToolbar: { enabled: false },
  markdown,
  security: {
    csp: {
      directives: [
        "default-src 'none'",
        "img-src 'self' data:",
        "font-src 'self'",
        "connect-src 'self'",
        "manifest-src 'self'",
        "base-uri 'none'",
        "object-src 'none'",
        "form-action 'none'",
      ],
      scriptDirective: { resources: ["'self'"] },
      styleDirective: {
        // Syntax colours are inline style attributes; stylesheets stay locked down.
        resources: ["'self'", { resource: "'unsafe-inline'", kind: 'attribute' }],
      },
    },
  },
});
