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

// Inline Spans: the text between a pair of Inline Markers, styled, the Markers kept (`**bold**`, `*italic*`,
// `~~strike~~`, `==highlight==`, `` `code` ``, `[link](url)`). No nesting: a Span holds plain text.
export type SpanKind = 'text' | 'bold' | 'italic' | 'strike' | 'highlight' | 'code' | 'link';
export interface Span { kind: SpanKind; open: string; text: string; close: string }

const INLINE: [Exclude<SpanKind, 'text'>, string][] = [
  ['code', '(`)([^`\\n]+?)(`)'],
  ['bold', '(\\*\\*|__)([^\\n]+?)(\\1)'],
  ['highlight', '(==)([^\\n]+?)(==)'],
  ['strike', '(~~)([^\\n]+?)(~~)'],
  ['italic', '(\\*|_)([^*_\\s][^\\n]*?)(\\1)'],
  ['link', '(\\[)([^\\]\\n]+)(\\]\\([^)\\s]+\\))'],
];

export function spans(text: string): Span[] {
  const out: Span[] = [];
  let rest = text;
  while (rest) {
    // the earliest Span in what is left; on a tie, the first kind listed
    let best: { kind: Exclude<SpanKind, 'text'>; m: RegExpExecArray } | null = null;
    for (const [kind, src] of INLINE) {
      const m = new RegExp(src).exec(rest);
      if (m && (!best || m.index < best.m.index)) best = { kind, m };
    }
    if (!best) { out.push({ kind: 'text', open: '', text: rest, close: '' }); break; }
    const { kind, m } = best;
    if (m.index) out.push({ kind: 'text', open: '', text: rest.slice(0, m.index), close: '' });
    out.push({ kind, open: m[1], text: m[2], close: m[3] });
    rest = rest.slice(m.index + m[0].length);
  }
  return out;
}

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
