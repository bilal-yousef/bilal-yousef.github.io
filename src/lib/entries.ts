import { existsSync, readFileSync } from 'node:fs';
import { getCollection, type CollectionEntry } from 'astro:content';
import { z } from 'astro/zod';
import { competitionSchema, sealedSchema } from '../schemas.ts';
import { content } from './content-folder.ts';

export type Writeup = CollectionEntry<'writeups'>;
export type Cert = CollectionEntry<'certs'>;

const list = <T extends z.ZodType>(name: string, schema: T): z.infer<T>[] => {
  const path = `${content}/${name}.json`;
  return existsSync(path) ? z.array(schema).parse(JSON.parse(readFileSync(path, 'utf8'))) : [];
};

export const getWriteups = async () =>
  (await getCollection('writeups', ({ data }) => !data.draft)).sort((a, b) => +b.data.published - +a.data.published);
export const getCerts = async () => (await getCollection('certs')).sort((a, b) => +b.data.issued - +a.data.issued);
export const getSealed = () => list('sealed', sealedSchema);
export const getCompetitions = () => list('competitions', competitionSchema).sort((a, b) => b.when.localeCompare(a.when));

const format = (options: Intl.DateTimeFormatOptions) => (d: Date) =>
  new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC', ...options }).format(d);
export const day = format({ day: 'numeric' });
export const month = format({});

export const minutes = (body = '') =>
  Math.max(1, Math.round(body.replace(/```[\s\S]*?```/g, ' code '.repeat(40)).split(/\s+/).length / 200));

/** Every entry keeps its own fingerprint: the same id always gives the same number, from 1 to 7. */
export const seed = (id: string) => (1 + ((([...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7) * 6173) % 9973) / 9973) * 6).toFixed(3);
