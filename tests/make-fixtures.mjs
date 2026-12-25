// Fake entries for testing the layouts. They go to .fixtures/, which is never committed or published.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const root = '.fixtures/content';
rmSync(root, { recursive: true, force: true });
const platforms = ['Hack The Box', 'TryHackMe', 'Splunk', 'Own lab', 'Wireshark'];
const add = async (kind, slug, text, icon) => {
  const dir = `${root}/${kind}/${slug}`;
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/index.md`, text);
  if (icon) {
    const [w, h] = icon;
    await sharp({ create: { width: w, height: h, channels: 3, background: '#0f6d5c' } }).composite([{ input: Buffer.from(`<svg width="${w}" height="${h}"><circle cx="${w / 2}" cy="${h / 2}" r="${Math.min(w, h) / 3}" fill="#ffd166"/></svg>`) }]).png().toFile(`${dir}/icon.png`);
  }
};
const body = `
## What happened

A long paragraph with \`inline code\` and a [link](https://attack.mitre.org/). ${'The archive opened a script that wrote a key and called home. '.repeat(6)}

### First sign

- One
- Two

## Detection

\`\`\`yara title="loader.yar" {2-3}
rule Loader {
  strings: $a = "rundll32" nocase
  condition: uint16(0) == 0x5A4D and $a
}
\`\`\`

\`\`\`powershell
Get-WinEvent -FilterHashtable @{ LogName = 'Microsoft-Windows-PowerShell/Operational'; Id = 4104 } | Where-Object { $_.Message -match 'FromBase64String' } | Select-Object TimeCreated, MachineName, Message
\`\`\`
`;
const shared = (i, team) => `summary: FIXTURE ${i}. A hidden command fetched a loader that wrote a Run key and beaconed every minute.
published: 2026-0${1 + (i % 9)}-1${i % 9}
draft: false
sanitized: true
tools: [Autopsy, Volatility]
tags: [windows]
attack:
  - { id: T1547.001, name: Registry Run Keys, evidence: NTUSER.DAT }
  - { id: T1059.001, name: PowerShell }
source: { platform: ${platforms[i % 5]}, status: retired, url: 'https://example.com/lab' }
credit: { kind: ${team ? 'team, size: 3, role: Lead analyst, names: [Person A]' : 'solo'} }`;

const work = [];
for (let i = 1; i <= 12; i++)
  work.push(add('writeups', `fixture-${i}`, `---
title: "${i === 2 ? 'FIXTURE with a very long title that nearly reaches the limit of eighty letters' : `FIXTURE writeup ${i}`}"
category: ${['Forensics', 'Network', 'Detection'][i % 3]}
${shared(i, i === 3)}
---
${body}`, i === 1 ? [900, 500] : i === 4 ? [200, 600] : undefined));
for (let i = 1; i <= 4; i++)
  work.push(add('reports', `fixture-${i}`, `---
id: R-00${i}
title: FIXTURE report ${i}
type: incident
severity: ${['informational', 'medium', 'high', 'critical'][i - 1]}
severityBasis: One host, no spread.
tlp: CLEAR
timeline:
  - { time: '09:10', event: Archive downloaded }
  - { time: '09:12', event: Hidden PowerShell started }
query: { language: splunk, code: "index=win EventCode=4104\\n| stats count by host" }
artifacts:
  - { kind: SHA-256, value: ${'ab12'.repeat(16)}, note: Loader }
${shared(i, i === 2)}
---
${body}`));
work.push(add('writeups', 'fixture-draft', `---\ntitle: FIXTUREDRAFT must stay hidden\ncategory: Draft\n${shared(1).replace('draft: false', 'draft: true')}\n---\nhidden`));
await Promise.all(work);
