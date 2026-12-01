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

export function typeNote(markdown: string): Typed {
  const lines = noteLines(markdown);
  const at: number[][] = [];
  let t = 0, n = 0, prev = '';
  lines.forEach((line, i) => {
    const src = line.marker + line.text;
    const auto = i ? continued(lines[i - 1], line).length : 0;
    if (i) t += LINE_END;
    const times = [t];
    for (let k = 0; k < src.length; k++) {
      const ch = src[k];
      if (k >= auto) {
        if (k === auto) t += i ? LINE_START : FIRST;
        else t += ch === prev && /[#*=~_`]/.test(ch) ? REPEAT : KEY + JITTER[n++ % JITTER.length] + (/[.,]/.test(prev) ? PAUSE : 0);
      }
      times.push(t);
      prev = ch;
    }
    at.push(times);
  });
  // the caret rests at each position until the next is reached; after the last, the Panel's own caret stays
  const flat = at.flat();
  let j = 0;
  const key = (time: number): Key => { j++; return { t: time, d: j < flat.length ? flat[j] - time : 0 }; };
  return {
    lines: at.map((times) => ({ start: key(times[0]), keys: times.slice(1).map(key) })),
    end: t,
  };
}
