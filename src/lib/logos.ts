// Platform and issuer logos from Simple Icons (CC0). Drop another SVG into src/logos to add one:
// "Hack The Box" finds hackthebox.svg.
const files = import.meta.glob<string>('../logos/*.svg', { eager: true, query: '?raw', import: 'default' });

export const logo = (name: string) =>
  files[`../logos/${name.toLowerCase().replace(/[^a-z0-9]/g, '')}.svg`]
    ?.replace(/<title>.*?<\/title>/, '')
    .replace('<svg role="img"', '<svg aria-hidden="true" fill="currentColor"');
