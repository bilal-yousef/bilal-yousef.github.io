// Checks the finished site: size limits, broken links, page basics, and that no test entries slipped in.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { findInText } from './check-content.mjs';

const root = process.argv[2] ?? 'dist';
const fixtures = process.argv.includes('--test-entries');
const KB = 1024;
const problems = [];
const files = readdirSync(root, { recursive: true, encoding: 'utf8' }).map((f) => f.replaceAll('\\', '/')).filter((f) => statSync(join(root, f)).isFile());
const read = (f) => readFileSync(join(root, f), 'utf8');
const gz = (f) => gzipSync(readFileSync(join(root, f))).length;
const limit = (what, bytes, max) => {
  if (bytes > max * KB) problems.push(`${what} is ${(bytes / KB).toFixed(1)} KB, limit ${max} KB`);
};

const pages = files.filter((f) => f.endsWith('.html'));
const ids = new Map(pages.map((p) => [p, new Set([...read(p).matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]))]));
for (const page of pages) {
  const html = read(page);
  const need = { title: /<title>[^<]{5,}<\/title>/, description: /<meta name="description" content="[^"]{30,}"/, CSP: /http-equiv="content-security-policy"/i, language: /<html lang="en"/ };
  for (const [name, rule] of Object.entries(need)) if (!rule.test(html)) problems.push(`${page}: missing ${name}`);
  if ((html.match(/<h1[\s>]/g) ?? []).length !== 1) problems.push(`${page}: needs exactly one h1`);
  if (/<script(?![^>]*(src=|ld\+json))[^>]*>[^<]/.test(html) && !/sha256-/.test(html)) problems.push(`${page}: inline script without a hash`);

  const own = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1].slice(1));
  // Follow imports so shared chunks count too.
  const scripts = new Set(own);
  for (const s of scripts) for (const m of read(s).matchAll(/(?:from|import)\s*"\.\/([^"]+)"/g)) scripts.add(`_astro/${m[1]}`);
  limit(`${page}: script`, [...scripts].reduce((n, s) => n + gz(s), 0), page === 'index.html' ? 16 : 8);
  if (/<img[^>]+src="(?!\/|data:)/.test(html)) problems.push(`${page}: a picture is not stored on the site`);

  for (const [, href] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    if (/^(https:|mailto:|data:)/.test(href)) continue;
    if (/^http:/.test(href)) { problems.push(`${page}: insecure link ${href}`); continue; }
    const [path, hash] = href.replaceAll('&amp;', '&').split('#');
    const target = !path ? page : path.endsWith('/') ? `${path}index.html`.slice(1) : path.slice(1);
    if (!existsSync(join(root, target))) problems.push(`${page}: broken link ${href}`);
    else if (hash && ids.has(target) && !ids.get(target).has(decodeURIComponent(hash))) problems.push(`${page}: nothing on the page is named #${hash}`);
  }
}
limit('styles', files.filter((f) => f.endsWith('.css')).reduce((n, f) => n + gz(f), 0), 12);
limit('fonts', files.filter((f) => f.endsWith('.woff2')).reduce((n, f) => n + statSync(join(root, f)).size, 0), 130);
for (const f of files.filter((f) => /_astro\/icon\./.test(f))) limit(f, statSync(join(root, f)).size, 45);
if (!fixtures)
  for (const f of files.filter((f) => /\.(html|json|xml|js|txt)$/.test(f))) {
    if (/fixture/i.test(f) || /FIXTURE/.test(read(f))) problems.push(`${f}: test entry in the real site`);
    if (!f.endsWith('.js')) problems.push(...findInText(read(f)).map((p) => `${f}: ${p}`));
  }

if (problems.length) {
  console.error(`Site check failed:\n  ${[...new Set(problems)].join('\n  ')}`);
  process.exit(1);
}
const size = (ext) => (files.filter((f) => f.endsWith(ext)).reduce((n, f) => n + gz(f), 0) / KB).toFixed(1);
console.log(`Site check passed (${root}): ${pages.length} pages, scripts ${size('.js')} KB, styles ${size('.css')} KB.`);
