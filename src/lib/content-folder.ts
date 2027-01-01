import { resolve } from 'node:path';

/** The tests and the workspace preview build the site from a folder of their own. */
export const content = resolve(process.env.CONTENT ?? './src/content');
