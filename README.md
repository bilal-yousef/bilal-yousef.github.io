# bilal-yousef.github.io

Portfolio of Bilal Yousef: certificates, writeups and forensic reports. Built with Astro, published by GitHub Actions on every push to `main`.

## Add a writeup or report

```
npm run new writeup my-lab-name
npm run new report my-case-name
```

This makes a folder in `src/content/`. Then:

1. Write in `index.md`.
2. Put a picture called `icon.png` (or `.jpg`, `.webp`, `.svg`) in the same folder. It becomes the entry's icon, in its own colours. Without one, a purple tile with the platform's logo is used.
3. Set `sanitized: true` once names, student numbers, paths and keys are gone, and `draft: false` to publish.
4. Commit and push. The lists, search, RSS and home page update by themselves.

Only retired or public labs may be published. The build refuses an entry marked as anything else.

## Add a certificate

Copy a folder in `src/content/certs/`, edit `index.yaml` and replace `icon.png`. Add a line `credly: https://www.credly.com/badges/...` to show the Credly button.

## Change your details

`src/site.config.ts` holds the text, email and links. Empty values stay hidden: fill in `linkedin`, `discordUsername`, or the Degree, Location and Languages facts to show them. The incidents in the opening animation are in `src/data/scenarios.ts`.

## Commands

| Command | What it does |
|---|---|
| `npm install` | Set up after cloning |
| `npm run dev` | Work on the site at http://localhost:4321 |
| `npm run verify` | Run every check (needs Chrome) |

The build stops if it finds private keys, API keys, nine-digit student numbers, Windows user paths, unknown email addresses, or author and location details hidden in pictures and PDFs.

## Credits

Fonts: Archivo and JetBrains Mono (SIL Open Font License). Interface icons: Tabler Icons (MIT). Logos: Simple Icons (CC0); trademarks belong to their owners.
