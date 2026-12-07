// A Note typed into the Panel, key by key: when each character of its Markdown appears and how long the
// caret rests after it, as someone typing about 18 characters a second would write it in Pith. Enter on a
// list item, task or quote continues it, as Pith does (BlockCommands.newline): the next line's Marker comes
// with the Enter. Times in ms from the start; the caret waits on the empty Note first.
import { noteLines, type NoteLine } from './note';

/** One caret position: `t` when it is reached, `d` how long the caret rests there (0: passed at once). */
export interface Key { t: number; d: number }
/** A line: the caret at its start (Enter), then one Key per character of its Markdown, Markers included. */
export interface TypedLine { start: Key; keys: Key[] }
export interface Typed { lines: TypedLine[]; end: number }

const FIRST = 420;       // the caret on the empty Note before the first key
const KEY = 52;          // between two keys, on average; JITTER keeps it from ticking like a clock
const JITTER = [0, 14, -6, 9, -10, 4, 18, -2, 7, -8];
const REPEAT = 40;       // the same Marker key twice (`##`, `**`)
const PAUSE = 90;        // after `.` or `,`
const LINE_END = 200;    // before Enter
const LINE_START = 150;  // after Enter, before the line's first key

/** The Marker Pith puts on the next line when Enter ends `prev`, if `line` starts with it. */
function continued(prev: NoteLine, line: NoteLine): string {
  if (prev.kind === 'quote') return line.marker === prev.marker ? line.marker : '';
  if (!['list', 'task', 'done'].includes(prev.kind)) return '';
  const next = prev.marker.replace(/\[[xX ]\]/, '[ ]').replace(/\d+/, (n) => String(+n + 1));
  return line.marker === next ? next : '';
}

/** One typed character of the whole Note, in order: its line, its place in the line's Markdown, the character. */
interface Stroke { line: number; at: number; ch: string; auto: number }

export function typeNote(markdown: string): Typed {
  const lines = noteLines(markdown);
  // `auto`: how many leading characters Enter already put on the line (a continued Marker)
  const strokes: Stroke[] = lines.flatMap((line, i) => {
    const auto = i ? continued(lines[i - 1], line).length : 0;
    return [...line.marker + line.text].map((ch, at) => ({ line: i, at, ch, auto }));
  });
  // a stroke is typed with a jittered gap unless it is the line's first typed key or a doubled Marker key
  const isFirst = (s: Stroke) => s.at === s.auto;
  const isRepeat = (s: Stroke, prev: string) => s.ch === prev && /[#*=~_`]/.test(s.ch);
  const isJittered = (s: Stroke, i: number) => s.at > s.auto && !isRepeat(s, strokes[i - 1]?.ch ?? '');
  // the jitter of a stroke is picked by how many jittered strokes came before it: the same Note always
  // types the same way
  const jitterOf = (i: number) => JITTER[strokes.slice(0, i).filter(isJittered).length % JITTER.length];
  const gap = (s: Stroke, i: number): number => {
    if (s.at < s.auto) return 0;
    if (isFirst(s)) return s.line ? LINE_START : FIRST;
    const prev = strokes[i - 1]?.ch ?? '';
    return isRepeat(s, prev) ? REPEAT : KEY + jitterOf(i) + (/[.,]/.test(prev) ? PAUSE : 0);
  };

  // per line: the time of the caret at its start, then after each key
  const at: number[][] = [];
  let t = 0;
  for (const [i, line] of lines.entries()) {
    if (i) t += LINE_END;
    const times = [t];
    for (const [n, s] of strokes.entries()) {
      if (s.line !== i) continue;
      t += gap(s, n);
      times.push(t);
    }
    at.push(times);
  }
  // the caret rests at each position until the next is reached; after the last, the Panel's own caret stays
  const flat = at.flat();
  const offsets = at.map((_, i) => at.slice(0, i).reduce((n, times) => n + times.length, 0));
  const key = (line: number, pos: number): Key => {
    const time = at[line][pos], next = flat[offsets[line] + pos + 1];
    return { t: time, d: next === undefined ? 0 : next - time };
  };
  return {
    lines: at.map((times, line) => ({ start: key(line, 0), keys: times.slice(1).map((_, k) => key(line, k + 1)) })),
    end: t,
  };
}
