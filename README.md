# bilal-yousef.github.io

Personal site of Bilal Yousef: certificates, technical writeups and forensic reports. Built with [Astro](https://astro.build), published by GitHub Actions. No trackers, no third-party scripts, no cookies.

## Write something

Start the workspace with the desktop shortcut, or:

```sh
npm run workspace
```

It opens on this computer only, at `http://localhost:4330`. Notes are kept outside this public project, in `Documents/Writeup drafts`. Nothing leaves the computer until **Publish** is pressed, and Publish stays locked while the lab is active, private data is found, or a picture has no caption.

### In Obsidian

`Documents/Writeup drafts` is an Obsidian vault: choose "Open folder as vault" once. Notes, pictures and renames show in the workspace at once, and the other way round.

- The name of the note is the title, and the first paragraph is the summary.
- `Templates` has a writeup, a report, smaller pieces and a cheat sheet. Alt+T inserts one.
- The properties `type`, `platform`, `status`, `team`, `techniques` and `cover` are the details on the right side of the workspace. Other properties and tags never go online.

### What to write

The buttons and the `/` menu in the workspace write all of this.

| To get | Write |
|---|---|
| An event on the timeline | `## 10:25:41 What happened`, or `## 2026-03-01 10:25 What happened` for cases that run over days |
| Evidence | A code block: ` ```text title="Security, event 4688" ` |
| Code in its colours | The language after the backticks: `powershell`, `python`, `kusto`, `splunk-spl`, `sigma`, `yara`, `suricata` and about 250 more |
| Lit words or lines in it | `mark="powershell.exe"` or `{2}` or `{2-4}` after the language |
| A screenshot | `![[shot.png\|What it shows]]` on a line of its own |
| A private remark, never online | `%% text %%` |
| A box | `> [!warning] Title`, and `> [!tip]- Title` for one that folds |
| Lit words, tasks, notes | `==words==`, `- [x] done`, `fact[^1]` with `[^1]: source` |
| A link to another writeup | `[[Its name]]`. It is a link when that one is online, and plain words when it is not |

Formulas, Mermaid drawings and embedded notes are not shown on the site. The checklist says so for anything embedded that is not a picture.

## Change something else

| What | Where |
|---|---|
| Name, texts, links, CV | `src/site.config.ts`, `public/Bilal-Yousef-CV.pdf` |
| A certificate | A new folder in `src/content/certs/` with `index.yaml` and a picture called `icon` |
| Competition results | `src/content/competitions.json`: `{ "event": "", "result": "", "team": "", "when": "2026-10" }`. The section appears with the first one |
| Sealed cases | The workspace does this. `src/content/sealed.json` holds only a random number and the platform, never the name of an active lab |

## Check and publish

```sh
npm run dev      # look at it: http://localhost:4321
npm run verify   # every check: private data, rules, types, both builds, real browser tests
```

Every push to `main` runs the safety check, the rules and the build on GitHub first. If anything fails, the site stays as it was.

The safety check covers the whole repository, because all of it is public. It stops private keys, API keys, Windows SIDs, student numbers, user folders, email addresses that are not on the allowed list, and author, camera or location details hidden in pictures and PDFs.

Fonts: Archivo and JetBrains Mono (SIL Open Font License). Interface icons: Tabler Icons (MIT). Logos: Simple Icons (CC0); trademarks belong to their owners.
