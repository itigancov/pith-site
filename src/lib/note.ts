// A Note shown in a rebuilt Panel comes from a plain Markdown file in src/content/notes/.
// Pith keeps every Marker visible: a line splits into its Block Marker (`# `, `- [ ] `, `- `, `> `)
// and the rest of the text, which stays as written (Inline Markers included).

export type LineKind = 'heading' | 'task' | 'done' | 'list' | 'quote' | 'text' | 'blank';
export interface NoteLine { kind: LineKind; marker: string; text: string }

const BLOCKS: [LineKind, RegExp][] = [
  ['heading', /^#{1,6} /],
  ['done', /^\s*- \[x\] /i],
  ['task', /^\s*- \[ \] /],
  ['list', /^\s*(?:[-*+]|\d+\.) /],
  ['quote', /^> /],
];

export function noteLines(markdown: string): NoteLine[] {
  return markdown.replace(/\n+$/, '').split('\n').map((line) => {
    if (!line.trim()) return { kind: 'blank', marker: '', text: '' };
    for (const [kind, re] of BLOCKS) {
      const m = line.match(re);
      if (m) return { kind, marker: m[0], text: line.slice(m[0].length) };
    }
    return { kind: 'text', marker: '', text: line };
  });
}
