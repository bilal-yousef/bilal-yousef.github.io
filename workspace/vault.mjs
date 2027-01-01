// The drafts folder is an Obsidian vault: ordinary notes, a folder for pictures, and a few templates.
// It lies outside this public repository. Files the workspace needs for itself are in the hidden folder .workspace.
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, parse, relative, resolve } from 'node:path';

export const repo = resolve(import.meta.dirname, '..');
export const home = resolve(process.env.WORKSPACE_HOME ?? join(homedir(), 'Documents', 'Writeup drafts'));
export const within = (folder, root) => !relative(root, folder).startsWith('..') && parse(folder).root === parse(root).root;
if (within(home, repo)) throw new Error('Drafts may not be kept inside the public repository.');
export const hidden = (...path) => join(home, '.workspace', ...path);
export const PICTURES = 'Pictures', TEMPLATES = 'Templates';

const code = '```';
const note = (type) => `---
type: ${type}
platform: Hack The Box
status: active
team: []
techniques: []
---
One or two sentences about what happened. They become the summary.

## 10:25:41 The first event

What happened, and which log proves it.
`;
const files = {
  [TEMPLATES]: {
    'Writeup.md': note('writeup'),
    'Report.md': note('report'),
    'Event.md': '## {{time:HH:mm:ss}} What happened\n\n',
    'Evidence.md': `${code}text title="Where this comes from" mark="words to light up"\nPaste the log lines here\n${code}\n`,
    'Code.md': `${code}powershell title="What this is" {1}\nGet-WinEvent -LogName Security\n${code}\n`,
    'Table.md': '| Time | Source | What |\n| :--- | :--- | :--- |\n|  |  |  |\n',
    'Callout.md': '> [!warning] Title\n> Text\n',
    'Cheat sheet.md': `The name of a note is its title. If the title needs a colon, start the text with \`# The title\`.

| On the site | Write |
| :--- | :--- |
| Event on the timeline | \`## 10:25:41 What happened\` |
| Event, case over days | \`## 2026-03-01 10:25 What happened\` |
| Screenshot with caption | \`![[shot.png\\|What it shows]]\` |
| Private remark, never online | \`%% text %%\` |
| Lit words | \`==words==\` |
| Coloured code | the language after the three backticks |
| Label on code | \`title="Security, event 4688"\` after the language |
| Lit words in code | \`mark="powershell.exe"\` after the language |
| Lit lines in code | \`{2}\` or \`{2-4}\` after the language |
| Folded box | \`> [!tip]- Title\` |

Languages: powershell, bash, batch, python, javascript, vb, c, csharp, go, sql, json, xml, yaml, http, log, diff, nasm, kusto, splunk-spl and many more. Use \`text\` for plain lines. The site also colours reg, sigma, yara and suricata, which Obsidian shows plain.

Status is one of: active, retired, public, own-lab, coursework. Only active stays private.
`,
  },
  '.obsidian': {
    'app.json': JSON.stringify({ attachmentFolderPath: PICTURES, alwaysUpdateLinks: true, promptDelete: true }, null, 2),
    'core-plugins.json': JSON.stringify(Object.fromEntries(['file-explorer', 'global-search', 'switcher', 'backlink', 'outline', 'tag-pane', 'properties', 'page-preview', 'templates', 'command-palette', 'slash-command', 'graph', 'canvas', 'outgoing-link', 'note-composer', 'bookmarks', 'editor-status', 'word-count', 'file-recovery'].map((p) => [p, true])), null, 2),
    'templates.json': JSON.stringify({ folder: TEMPLATES }, null, 2),
    'types.json': JSON.stringify({ types: { type: 'text', platform: 'text', status: 'text', title: 'text', team: 'multitext', techniques: 'multitext', cover: 'text' } }, null, 2),
    'hotkeys.json': JSON.stringify({ 'insert-template': [{ modifiers: ['Alt'], key: 'T' }] }, null, 2),
    'appearance.json': JSON.stringify({ theme: 'obsidian', accentColor: '#d4a94a', enabledCssSnippets: ['site'] }, null, 2),
    'snippets/site.css': `/* The colours of the website. */
.theme-dark {
  --background-primary: #070706;
  --background-primary-alt: #100f0d;
  --background-secondary: #100f0d;
  --background-secondary-alt: #070706;
  --background-modifier-border: #26241f;
  --text-normal: #d3cec2;
  --text-muted: #b9b4a8;
  --text-faint: #8f897c;
  --text-highlight-bg: #4a3a14;
  --h1-color: #f5f2ea;
  --h2-color: #f5f2ea;
  --h3-color: #f5f2ea;
  --code-background: #100f0d;
  --code-normal: #d3cec2;
  --code-comment: #8f897c;
  --code-string: #a9cc8b;
  --code-keyword: #c9a6f2;
  --code-function: #86bdea;
  --code-value: #f0ac6e;
  --code-property: #f2a58c;
  --code-tag: #f28f98;
  --code-important: #f2dfae;
  --code-operator: #b9b4a8;
  --code-punctuation: #b9b4a8;
}
`,
  },
};
/** Only folders that are missing are filled. Settings and templates that were changed later stay as they are. */
export function prepare() {
  for (const dir of [hidden(), join(home, PICTURES)]) mkdirSync(dir, { recursive: true });
  for (const [folder, list] of Object.entries(files)) {
    if (existsSync(join(home, folder))) continue;
    for (const [name, text] of Object.entries(list)) {
      mkdirSync(join(home, folder, name, '..'), { recursive: true });
      writeFileSync(join(home, folder, name), text);
    }
  }
}

/* ---- is Obsidian here, and does it know this vault? ---- */
const ask = (...args) => new Promise((done) => execFile('reg', ['query', ...args], { windowsHide: true }, (error) => done(!error)));
let seen = { at: 0 };
export async function obsidian() {
  if (Date.now() - seen.at < 5000) return seen.state;
  const installed = process.platform === 'win32' && ((await ask('HKCU\\Software\\Classes\\obsidian')) || (await ask('HKLM\\Software\\Classes\\obsidian')));
  let vault = false;
  try {
    const { vaults } = JSON.parse(readFileSync(join(process.env.APPDATA, 'obsidian', 'obsidian.json'), 'utf8'));
    vault = Object.values(vaults).some((v) => resolve(v.path).toLowerCase() === home.toLowerCase());
  } catch {}
  seen = { at: Date.now(), state: { installed, vault, folder: home } };
  return seen.state;
}
export const openInObsidian = (path) => execFile('explorer.exe', [`obsidian://open?path=${encodeURIComponent(path)}`], () => {});
