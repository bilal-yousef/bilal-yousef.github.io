// Invented entries for testing the pages. They go to .fixtures/, which is never committed or published.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const root = '.fixtures/content';
rmSync('.fixtures', { recursive: true, force: true });
const picture = (w, h, file) =>
  sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#14110c"/>${Array.from({ length: Math.floor(h / 44) }, (_, i) => `<text x="40" y="${60 + i * 44}" font-family="monospace" font-size="26" fill="${i === 4 ? '#d4a94a' : '#b9b4a8'}">10:2${i % 10}:41  4688  FIXTURE process ${i}</text>`).join('')}</svg>`)).webp().toFile(file);

const front = (i, more = '') => `kind: ${i === 3 ? 'report' : 'writeup'}
summary: FIXTURE ${i}. One alert said a log had been cleared. Five sources explain the 28 minutes before it.
platform: ${['Hack The Box', 'Blue Team Labs Online', 'CyberDefenders', 'Own lab'][i % 4]}
status: retired
published: 2026-0${1 + (i % 9)}-1${i % 9}
draft: false
sanitized: true
${more}`;
const timed = `
The intro paragraph before the first event.

## 10:24:07 Word opens the attachment

A user opens \`invoice.docm\` from an email. It still carries its [Mark of the Web](https://attack.mitre.org/techniques/T1553/005/).

\`\`\`text title="invoice.docm, Zone.Identifier stream" mark="ZoneId=3"
[ZoneTransfer]
ZoneId=3
\`\`\`

## 10:25:41 A hidden PowerShell starts

Word starts PowerShell with a hidden window and an encoded command. A document has no reason to do that.

This is the event the whole case hangs on. Everything after it is a consequence.

\`\`\`text title="Security, event 4688" {3}
Creator Process Name   C:\\Program Files\\Microsoft Office\\root\\Office16\\WINWORD.EXE
New Process Name       C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe
Process Command Line   powershell.exe -w hidden -enc SQBFAFgA...
\`\`\`

![Process tree. Word starts a hidden PowerShell.](./tree.webp "Process tree on WS-07")

## 10:27:12 A service is installed

- It starts with Windows
- It runs as LocalSystem

### Why it matters

A restart no longer helps.

## 23:58:03 The log is cleared

The Security log is wiped. <script>document.title = 'FIXTURE broke out'</script>

![Forwarded copy on the log server](./events.webp)

## 00:10:20 The beacon stops

| Time | Record |
|---|---|
| 00:09:50 | a4.relay.example |

## How to detect it

\`\`\`yara title="loader.yar" {2}
rule Loader {
  strings: $a = "rundll32" nocase
  condition: uint16(0) == 0x5A4D and $a
}
\`\`\`
`;
const simple = `
## What happened

A case without times. ${'The archive opened a script that wrote a key and called home. '.repeat(20)}

## Detection

Write the rule here.
`;
const work = [];
for (let i = 1; i <= 8; i++) {
  const dir = `${root}/writeups/fixture-${i}`;
  mkdirSync(dir, { recursive: true });
  const title = { 1: 'FIXTURE 28 minutes, from macro to cleared log', 2: 'FIXTURE with a very long title that nearly reaches the limit of eighty letters!' }[i] ?? `FIXTURE writeup ${i}`;
  const more = i === 1 ? 'team: [Person A, Person B]\nupdated: 2026-09-20\nattack:\n  - { id: T1059.001, name: PowerShell }\n  - { id: T1070.001, name: Clear Windows Event Logs }\n' : '';
  writeFileSync(`${dir}/index.md`, `---\ntitle: "${title}"\n${front(i, more)}---\n${i === 1 ? timed : simple}`);
  if (i === 1) work.push(picture(1600, 900, `${dir}/tree.webp`), picture(1600, 900, `${dir}/events.webp`));
  if (i === 4) work.push(picture(1200, 500, `${dir}/cover.webp`));
}
mkdirSync(`${root}/writeups/fixture-draft`, { recursive: true });
writeFileSync(`${root}/writeups/fixture-draft/index.md`, `---\ntitle: FIXTUREDRAFT must stay hidden\n${front(5).replace('draft: false', 'draft: true')}---\nhidden`);
writeFileSync(`${root}/sealed.json`, JSON.stringify([{ id: '0a1b2c3d', platform: 'FIXTURE lab' }]));
writeFileSync(`${root}/competitions.json`, JSON.stringify([
  { event: 'FIXTURE event one', result: '4th', team: 'Team FIXTURE', when: '2026-10' },
  { event: 'FIXTURE event two', result: '12 of 15 solved', team: 'Solo', when: '2026-11' },
]));
await Promise.all(work);
