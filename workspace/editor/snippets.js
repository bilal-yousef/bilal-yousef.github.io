// What the code tools know about the code itself.

/** Which language a piece of text most likely is. Only a first choice: the menu shows all of them. */
const SIGNS = [
  ['yara', /^\s*(?:(?:private|global)\s+)*rule\s+\w+[\s\S]*condition\s*:/m],
  ['suricata', /^\s*(alert|drop|reject|pass)\s+\w+\s+\S+\s+\S+\s+(->|<>)\s/m],
  ['sigma', /^(title|logsource|detection):[\s\S]*^(detection|condition|logsource):/m],
  ['xml', /^\s*<(\?xml|[A-Za-z][\w:.-]*(\s[^<>]*)?\/?>)[\s\S]*>\s*$/],
  ['reg', /^Windows Registry Editor|^\[-?HKEY_/m],
  ['http', /^(GET|POST|PUT|HEAD|DELETE|OPTIONS|CONNECT) \S+ HTTP\/|^HTTP\/\d/m],
  ['diff', /^@@ -\d+.* @@|^diff --git /m],
  ['kusto', /^\s*\|\s*(where|summarize|project|extend|join|take)\b/m],
  ['splunk-spl', /\b(index|sourcetype)\s*=\s*\S+|\|\s*(stats|table|rex|eval|timechart)\b/],
  ['powershell', /\$[A-Za-z_]\w*\s*=|\b(Get|Set|New|Invoke|Start|Remove|Add|Out|Select|Where|ForEach)-[A-Z]\w+|\bIEX\b|^PS [A-Z]:\\/m],
  ['bash', /^#!.*\b(ba|z)?sh\b|^\s*(sudo|apt|grep|cat|ls|cd|chmod|curl|wget|ssh|awk|sed|find|nmap|vol|volatility|tshark)\s|\$\(|\bfi\b|^\$ /m],
  ['python', /^\s*(def \w+\(.*\).*:|from \w[\w.]* import |import \w+|class \w+.*:|print\()/m],
  ['sql', /\bselect\b[\s\S]+\bfrom\b|\binsert\s+into\b|\bcreate\s+table\b/i],
  ['csharp', /\busing System|\bnamespace \w|\bstatic void Main\b/],
  ['c', /#include\s*[<"]|\bint main\s*\(/],
  ['vb', /^\s*(Private |Public )?Sub \w+|\bCreateObject\(|^\s*Dim \w+/im],
  ['batch', /^@?echo off|^\s*(set|rem|goto|reg add|schtasks|net user|cmd\.exe|powershell(\.exe)?)\s/im],
  ['nasm', /^\s*(0x[\da-f]+:?\s+)?(mov|push|pop|call|lea|xor|jmp|jnz|ret)\s+\w+/im],
  ['javascript', /\b(const|let|var)\s+\w+\s*=|=>\s*[{(]|\bfunction\s*\w*\(/],
  ['log', /^\S*\d{4}-\d\d-\d\d[T ]\d\d:\d\d|^\w{3}\s+\d+ \d\d:\d\d:\d\d /m],
];
export function guess(text) {
  if (/^\s*[{[]/.test(text) && tidy.json(text)) return 'json';
  return SIGNS.find(([, sign]) => sign.test(text))?.[0] ?? 'text';
}

/** Puts code on lines of its own. Only the space between things changes, so a value is never altered. */
export const tidy = {
  json(text) {
    const one = (source) => {
      JSON.parse(source);
      let out = '', depth = 0;
      for (const [token] of source.matchAll(/"(?:\\.|[^"\\])*"|[{}[\],:]|[^\s{}[\],:"]+/g)) {
        const line = (n) => `\n${'  '.repeat(n)}`;
        if (/^[}\]]$/.test(token)) out += /[{[]$/.test(out) ? (depth--, token) : line(--depth) + token;
        else {
          if (/[{[]$/.test(out)) out += line(depth);
          out += token;
          if (/^[{[]$/.test(token)) depth++;
          else if (token === ',') out += line(depth);
          else if (token === ':') out += ' ';
        }
      }
      return out;
    };
    try {
      return one(text);
    } catch {}
    try {
      return text.trim().split('\n').filter((l) => l.trim()).map(one).join('\n'); // one record on every line
    } catch {}
  },
  xml(text) {
    const parts = text.trim().match(/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<[^>]+>|[^<]+/g);
    if (!parts || !/^</.test(parts[0])) return;
    let out = '', depth = 0, before = '';
    for (const part of parts) {
      if (!part.trim()) continue;
      const closes = /^<\//.test(part), tag = /^<[^!?]/.test(part), words = !/^</.test(part);
      if (closes) depth = Math.max(0, depth - 1);
      // A value stays on the line of its tag:  <Data Name="Image">C:\a.exe</Data>
      const same = words || before === 'words' || (closes && before === 'open');
      out += `${same || !out ? '' : `\n${'  '.repeat(depth)}`}${part}`;
      if (tag && !closes && !/\/>$/.test(part)) depth++;
      before = words ? 'words' : closes ? 'close' : tag && !/\/>$/.test(part) ? 'open' : 'other';
    }
    return out;
  },
};
