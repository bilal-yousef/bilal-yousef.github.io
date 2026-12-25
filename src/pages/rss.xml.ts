import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { getReports, getWriteups } from '../lib/entries.ts';
import { site } from '../site.config.ts';

export async function GET(context: APIContext) {
  const entries = [...(await getWriteups()), ...(await getReports())];
  return rss({
    title: `${site.name}: writeups and reports`,
    description: site.description,
    site: context.site!,
    items: entries
      .sort((a, b) => +b.data.published - +a.data.published)
      .map((e) => ({ title: e.data.title, description: e.data.summary, pubDate: e.data.published, link: `/${e.collection}/${e.id}/` })),
  });
}
