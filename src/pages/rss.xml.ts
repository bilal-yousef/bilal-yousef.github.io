import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { getWriteups } from '../lib/entries.ts';
import { site } from '../site.config.ts';

export async function GET(context: APIContext) {
  return rss({
    title: `${site.name}: writeups`,
    description: site.description,
    site: context.site!,
    items: (await getWriteups()).map(({ id, data }) => ({ title: data.title, description: data.summary, pubDate: data.published, link: `/writeups/${id}/` })),
  });
}
