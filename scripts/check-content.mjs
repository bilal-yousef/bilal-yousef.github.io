// Safety check: stops the build if anything private is about to be published.
// The repository is public, so this covers every file in it, not only the pages.
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import { pathToFileURL } from 'node:url';

const ALLOWED_EMAILS = ['belalyousef65@gmail.com'];

const rules = [
  ['a private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['a cloud or API key', /\b(AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{36,}|github_pat_\w{40,}|xox[abpr]-[\w-]{20,}|AIza[\w-]{35}|sk-[A-Za-z0-9_-]{32,})\b/],
  ['a Windows user SID', /\bS-1-5-21-\d+-\d+-\d+/],
  ['a nine-digit student number', /(?<![\d.\w-])\d{9}(?![\d\w])/],
  ['a Windows user folder', /\b[A-Za-z]:[\\/]+Users[\\/]+(?!(<|Public\b|Default\b|user\b|victim\b|analyst\b|redacted\b))[\w.-]+/i],
];
const EMAIL = /[\w.+-]+@(?:[a-z0-9-]+\.)+[a-z]{2,}/gi;

export function findInText(text) {
  const found = [];
  text.split('\n').forEach((line, i) => {
    for (const [what, rule] of rules) if (rule.test(line)) found.push(`line ${i + 1}: ${what}`);
    for (const mail of line.match(EMAIL) ?? [])
      if (!ALLOWED_EMAILS.includes(mail.toLowerCase()) && !/@(.+\.)?example\.(com|org|net)$/i.test(mail))
        found.push(`line ${i + 1}: an email address that is not on the allowed list`);
  });
  return found;
}

/** Looks for camera, author and location fields in a picture's EXIF block. */
export function findInExif(exif) {
  if (!exif) return [];
  const at = exif.subarray(0, 4).toString('latin1') === 'Exif' ? 6 : 0;
  const le = exif.toString('latin1', at, at + 2) === 'II';
  const u16 = (p) => (le ? exif.readUInt16LE(p) : exif.readUInt16BE(p));
  const u32 = (p) => (le ? exif.readUInt32LE(p) : exif.readUInt32BE(p));
  const names = { 0x010f: 'camera make', 0x0110: 'camera model', 0x013b: 'author', 0x8298: 'copyright', 0x8825: 'location' };
  try {
    const start = at + u32(at + 4);
    return Array.from({ length: u16(start) }, (_, i) => names[u16(start + 2 + i * 12)])
      .filter(Boolean)
      .map((n) => `picture carries hidden data: ${n}`);
  } catch {
    return ['picture carries hidden data that could not be read'];
  }
}

/** What a file would give away. Returns nothing when it is safe to publish. */
export async function findInFile(name, bytes, sharp) {
  const ext = extname(name).toLowerCase();
  if (ext === '.pdf') return findInPdf(bytes);
  if (/^\.(png|jpe?g|webp|avif|tiff?)$/.test(ext)) return findInExif((await sharp(bytes).metadata()).exif);
  return /^\.(woff2|ico|gif)$/.test(ext) ? [] : findInText(bytes.toString('utf8'));
}

export async function findInPdf(bytes) {
  const { inflateSync } = await import('node:zlib');
  const raw = bytes.toString('latin1');
  let text = raw;
  for (const m of raw.matchAll(/stream\r?\n/g)) {
    const from = m.index + m[0].length;
    const to = raw.indexOf('endstream', from);
    try {
      text += inflateSync(bytes.subarray(from, to)).toString('latin1');
    } catch {}
  }
  // The CV may carry the name that is on the site anyway.
  const own = text.replace(/\/Author\s*\(Bilal Yousef\)/g, '').replace(/(<dc:creator>[\s\S]*?<rdf:li[^>]*>)Bilal Yousef</g, '');
  return /\/Author\s*(\((?!\))|<(?!>))/.test(own) || /<dc:creator>[\s\S]*?<rdf:li[^>]*>[^<]+/.test(own)
    ? ['PDF names an author in its hidden properties']
    : [];
}

async function main() {
  const { default: sharp } = await import('sharp');
  const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { encoding: 'utf8' })
    .split('\n')
    .filter((f) => f && existsSync(f) && f !== 'package-lock.json' && !f.startsWith('src/logos/'));
  const problems = [];
  await Promise.all(
    files.map(async (file) => {
      const found = await findInFile(file, readFileSync(join(process.cwd(), file)), sharp);
      problems.push(...found.map((f) => `${file}: ${f}`));
    }),
  );
  if (problems.length) {
    console.error(`Safety check failed. Remove these before publishing:\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
  console.log(`Safety check passed (${files.length} files).`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
