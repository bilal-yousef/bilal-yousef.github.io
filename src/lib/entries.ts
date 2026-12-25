import { getCollection, type CollectionEntry } from 'astro:content';

export type Writeup = CollectionEntry<'writeups'>;
export type Report = CollectionEntry<'reports'>;
export type Cert = CollectionEntry<'certs'>;

const newest = <T extends { data: { published: Date } }>(a: T, b: T) => +b.data.published - +a.data.published;

export const getWriteups = async () => (await getCollection('writeups', ({ data }) => !data.draft)).sort(newest);

export async function getReports() {
  const every = await getCollection('reports');
  const numbers = new Map<string, string>();
  for (const { id, data } of every) {
    const other = numbers.get(data.id);
    if (other) throw new Error(`Report number ${data.id} is used twice: ${other} and ${id}`);
    numbers.set(data.id, id);
  }
  return every.filter(({ data }) => !data.draft).sort(newest);
}

export const getCerts = async () => (await getCollection('certs')).sort((a, b) => +b.data.issued - +a.data.issued);

export const day = (d: Date) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(d);
export const month = (d: Date) =>
  new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(d);

export const minutes = (body = '') => Math.max(1, Math.round(body.replace(/```[\s\S]*?```/g, ' code '.repeat(40)).split(/\s+/).length / 220));

/** Stand-in for a missing picture: initials, and a purple that stays the same for each entry. */
export const initials = (text: string) =>
  text.split(/\s+/).filter((w) => /^[A-Za-z0-9]/.test(w)).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');
export const tint = (id: string) => `t${([...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % 4) + 1}`;
