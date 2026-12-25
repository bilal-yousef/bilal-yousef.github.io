import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import yara from './src/grammars/yara.json' with { type: 'json' };
import theme from './src/grammars/theme.json' with { type: 'json' };
import { codeMeta } from './src/lib/code-meta.mjs';

// FIXTURES=1 builds a throwaway copy with fake entries, for testing only.
const fixtures = process.env.FIXTURES === '1';

export default defineConfig({
  site: 'https://bilal-yousef.github.io',
  trailingSlash: 'always',
  outDir: fixtures ? './.fixtures/dist' : './dist',
  cacheDir: fixtures ? './.fixtures/cache' : './node_modules/.astro',
  integrations: [sitemap()],
  build: { inlineStylesheets: 'never' },
  devToolbar: { enabled: false },
  markdown: {
    shikiConfig: { theme, langs: [yara], transformers: [codeMeta()] },
  },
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
