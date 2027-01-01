import { readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { defineCollection } from 'astro:content';
import { glob, type Loader } from 'astro/loaders';
import { content } from './lib/content-folder.ts';
import { certSchema, writeupSchema } from './schemas.ts';

const PICTURE = /^(icon|cover)\.(png|jpe?g|webp|svg)$/i;

/** Loads `<slug>/index.*` and picks up a picture called `icon` or `cover` from the same folder. */
function entries(folder: string, file: string): Loader {
  const base = glob({ base: pathToFileURL(`${resolve(folder)}/`), pattern: `*/${file}`, generateId: ({ entry }) => entry.split('/')[0]! });
  return {
    name: 'entries-with-picture',
    load: (ctx) => {
      const pictures = readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter((f) => /(icon|cover)\./i.test(f)).join();
      return base.load({
        ...ctx,
        // Adding or removing a picture must refresh the entry even if its text did not change.
        generateDigest: (data) => ctx.generateDigest(JSON.stringify(data) + pictures),
        parseData: (entry) => {
          const picture = entry.filePath && readdirSync(dirname(entry.filePath)).find((f) => PICTURE.test(f));
          return ctx.parseData(picture ? { ...entry, data: { ...entry.data, picture: `./${picture}` } } : entry);
        },
      });
    },
  };
}

export const collections = {
  writeups: defineCollection({ loader: entries(`${content}/writeups`, 'index.md'), schema: ({ image }) => writeupSchema(image()) }),
  certs: defineCollection({ loader: entries('./src/content/certs', 'index.yaml'), schema: ({ image }) => certSchema(image()) }),
};
