import { readdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { defineCollection } from 'astro:content';
import { glob, type Loader } from 'astro/loaders';
import { certSchema, reportSchema, writeupSchema } from './schemas.ts';

const fixtures = process.env.FIXTURES === '1';
const ICON = /^icon\.(png|jpe?g|webp|svg)$/i;

/** Loads `<slug>/index.*` and picks up a picture called `icon` from the same folder. */
function entries(folder: string, file: string): Loader {
  const base = glob({ base: folder, pattern: `*/${file}`, generateId: ({ entry }) => entry.split('/')[0]! });
  return {
    name: 'entries-with-icon',
    load: (ctx) => {
      const pictures = readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter((f) => /icon\./i.test(f)).join();
      return base.load({
        ...ctx,
        // Adding or removing a picture must refresh the entry even if its text did not change.
        generateDigest: (data) => ctx.generateDigest(JSON.stringify(data) + pictures),
        parseData: (entry) => {
          const icon = entry.filePath && readdirSync(dirname(entry.filePath)).find((f) => ICON.test(f));
          return ctx.parseData(icon ? { ...entry, data: { ...entry.data, icon: `./${icon}` } } : entry);
        },
      });
    },
  };
}

const from = (name: string) => (fixtures ? `./.fixtures/content/${name}` : `./src/content/${name}`);

export const collections = {
  reports: defineCollection({ loader: entries(from('reports'), 'index.md'), schema: ({ image }) => reportSchema(image()) }),
  writeups: defineCollection({ loader: entries(from('writeups'), 'index.md'), schema: ({ image }) => writeupSchema(image()) }),
  certs: defineCollection({ loader: entries('./src/content/certs', 'index.yaml'), schema: ({ image }) => certSchema(image()) }),
};
