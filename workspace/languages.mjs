// The languages for code blocks. The editor loads the same grammars and colours that the website is built with.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { bundledLanguagesInfo } from 'shiki/langs';
import theme from '../src/grammars/theme.json' with { type: 'json' };
import { alias, extra, languages } from '../src/lib/markdown.mjs';

/** Written the way Obsidian knows them too, so most are coloured there as well. */
const COMMON = ['powershell', 'bash', 'batch', 'python', 'log', 'json', 'xml', 'yaml', 'sql', 'kusto', 'splunk-spl', 'sigma', 'yara', 'suricata', 'reg', 'http', 'vb', 'javascript', 'csharp', 'c', 'nasm', 'go', 'php', 'ini', 'diff', 'regex'];
const named = { ...languages, ...Object.fromEntries(extra.map((g) => [g.name, g.displayName ?? g.name])), yara: 'YARA rule' };
const files = new Map(bundledLanguagesInfo.flatMap((l) => [l.id, ...(l.aliases ?? [])].map((name) => [name, l.id])));
const grammar = (name) => files.get(alias[name] ?? name) ?? alias[name] ?? name;
const have = new Set(COMMON.map(grammar));
/** What the language menu shows: the ones for security work first, then everything else. */
export const menu = [{ id: 'text', name: 'Plain text' }, ...COMMON.map((id) => ({ id, name: named[id] ?? id })), ...bundledLanguagesInfo.filter((l) => !have.has(l.id)).map((l) => ({ id: l.id, name: l.name, more: true }))];

/** One language as a script the page can load. A name that is not known yet, like a half-typed one, is an empty list. */
export async function script(name) {
  if (name === 'theme') return `export default ${JSON.stringify(theme)}`;
  const id = grammar(name), own = extra.find((g) => g.name === id || g.aliases?.includes(id));
  if (own) return `export default [${JSON.stringify(own)}]`;
  // Languages also load the smaller parts they are made of, which are not in the list.
  try {
    if (/^[a-z0-9+#-]+$/.test(id)) return await readFile(fileURLToPath(import.meta.resolve(`@shikijs/langs/${id}`)), 'utf8');
  } catch {}
  return 'export default []';
}
