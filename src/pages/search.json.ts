import { getImage } from 'astro:assets';
import type { ImageMetadata } from 'astro';
import { getCerts, getReports, getWriteups, initials } from '../lib/entries.ts';

const small = async (icon?: ImageMetadata) => icon && (await getImage({ src: icon, height: Math.min(90, icon.height), quality: 75 })).src;
const words = (...parts: unknown[]) => parts.flat().filter(Boolean).join(' ').toLowerCase();

export async function GET() {
  const [writeups, reports, certs] = await Promise.all([getWriteups(), getReports(), getCerts()]);
  const list = await Promise.all([
    ...[...writeups, ...reports].map(async (e) => ({
      title: e.data.title,
      kind: e.collection === 'reports' ? 'Report' : 'Writeup',
      url: `/${e.collection}/${e.id}/`,
      icon: await small(e.data.icon),
      short: initials(e.data.title),
      text: words(
        e.data.title, e.data.summary, e.data.tools, e.data.tags, e.data.source.platform,
        e.data.attack.map((t) => [t.id, t.name]).flat(),
        e.collection === 'reports' ? [e.data.id, e.data.type, e.data.severity] : e.data.category,
      ),
    })),
    ...certs.map(async ({ id, data: c }) => ({
      title: c.credential, kind: 'Certificate', url: `/certs/#${id}`, icon: await small(c.icon), short: initials(c.credential),
      text: words(c.credential, c.short, c.issuer, c.credentialId, c.scope, 'certificate'),
    })),
  ]);
  return new Response(JSON.stringify(list), { headers: { 'Content-Type': 'application/json' } });
}
