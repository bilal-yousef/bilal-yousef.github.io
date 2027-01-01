import { getCerts, getCompetitions, getWriteups } from '../lib/entries.ts';
import { site } from '../site.config.ts';

const entry = (title: string, kind: string, url: string, ...more: string[]) => ({ title, kind, url, words: [title, kind, ...more].join(' ').toLowerCase() });

export async function GET() {
  const [writeups, certs, competitions] = [await getWriteups(), await getCerts(), getCompetitions()];
  const list = [
    ...writeups.map(({ id, data: d }) => entry(d.title, d.platform, `/writeups/${id}/`, d.summary, d.kind, ...d.attack.flatMap((t) => [t.id, t.name]))),
    ...competitions.map((c) => entry(c.event, 'Competition', '/#competitions', c.team, c.result)),
    ...certs.map(({ id, data: c }) => entry(c.credential, 'Certificate', `/certs/#${id}`, c.short, c.issuer, c.credentialId ?? '')),
    entry('Writeups', 'Section', '/#writeups'),
    ...(competitions.length ? [entry('Competitions', 'Section', '/#competitions')] : []),
    entry('Certificates', 'Section', '/#certificates'),
    entry('About', 'Section', '/#about'),
    entry('CV', 'PDF', site.cv),
  ];
  return new Response(JSON.stringify(list), { headers: { 'Content-Type': 'application/json' } });
}
