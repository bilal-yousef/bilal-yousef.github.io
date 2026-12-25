// npm run new writeup my-title     npm run new report my-title
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';

const [kind, ...name] = process.argv.slice(2);
const slug = name.join('-').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
if (!['writeup', 'report'].includes(kind) || !slug) {
  console.error('Use: npm run new writeup my-title   or   npm run new report my-title');
  process.exit(1);
}
const root = `src/content/${kind}s`;
const folder = `${root}/${slug}`;
if (existsSync(folder)) {
  console.error(`${folder} already exists.`);
  process.exit(1);
}
const used = kind === 'report'
  ? readdirSync(root, { withFileTypes: true })
      .filter((d) => d.isDirectory() && existsSync(`${root}/${d.name}/index.md`))
      .map((d) => Number(readFileSync(`${root}/${d.name}/index.md`, 'utf8').match(/^id: R-(\d{3})/m)?.[1] ?? 0))
  : [];
const text = readFileSync(`templates/${kind}.md`, 'utf8')
  .replace('YYYY-MM-DD', new Date().toISOString().slice(0, 10))
  .replace('R-000', `R-${String(Math.max(0, ...used) + 1).padStart(3, '0')}`);
mkdirSync(folder, { recursive: true });
writeFileSync(`${folder}/index.md`, text);
console.log(`Created ${folder}/index.md as a draft.\nPut a picture called icon.png beside it, then set draft: false and sanitized: true when it is ready.`);
