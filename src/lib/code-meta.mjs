// Reads ```lang title="file.ps1" {2,4-6}``` from Markdown code fences:
// title becomes the label, the numbers become highlighted lines.
export function codeMeta() {
  return {
    name: 'code-meta',
    pre(node) {
      const raw = this.options.meta?.__raw ?? '';
      const title = raw.match(/title="([^"]+)"/)?.[1];
      node.properties['data-label'] = title ?? this.options.lang;
      node.properties.tabindex = '0';
      node.properties.role = 'region';
      node.properties['aria-label'] = `Code: ${title ?? this.options.lang}`;
    },
    line(node, n) {
      const raw = this.options.meta?.__raw ?? '';
      const spec = raw.match(/\{([\d,\s-]+)\}/)?.[1];
      if (!spec) return;
      const hit = spec.split(',').some((part) => {
        const [a, b = a] = part.split('-').map(Number);
        return n >= a && n <= b;
      });
      if (hit) this.addClassToHast(node, 'hl');
    },
  };
}
