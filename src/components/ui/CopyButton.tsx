// A button that copies `text` to the clipboard. Reused wherever the page shows a command to copy.
// Press: the state flips at once ("Copied"), a status region announces it, and it rests after 2 s.
// All words come from the caller (content files); its styles are in src/styles/page.css (.copy-*).
import { useEffect, useRef, useState } from 'react';

interface Props {
  /** What goes to the clipboard. */
  text: string;
  /** Visible word at rest, e.g. "Copy". */
  label: string;
  /** Visible word, and the announcement, once copied, e.g. "Copied". */
  copied: string;
  /** Accessible name when it should say more than `label`, e.g. "Copy install command". Starts with `label`. */
  name?: string;
}

const REST_MS = 2000;

async function writeClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // No Clipboard API (insecure context, old browser) or permission refused: the selection route.
    const field = document.createElement('textarea');
    field.value = text;
    field.setAttribute('readonly', '');
    field.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.appendChild(field);
    field.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { /* refused */ }
    field.remove();
    return ok;
  }
}

export default function CopyButton({ text, label, copied, name }: Props) {
  const [done, setDone] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    // Answer first; the write follows in the same gesture. A refusal takes the answer back.
    clearTimeout(timer.current);
    setDone(true);
    const ok = await writeClipboard(text);
    if (!ok) { setDone(false); return; }
    timer.current = setTimeout(() => setDone(false), REST_MS);
  }

  return (
    <span className="copy">
      <button
        type="button"
        className="btn btn--primary copy__button"
        aria-label={name ?? label}
        data-copied={done ? 'true' : undefined}
        onClick={copy}
      >
        <svg className="copy__icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"
          fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <g className="copy__icon-idle"><rect x="5.5" y="5.5" width="8" height="8" rx="1.75" /><path d="M10.5 3.5v-.25A1.75 1.75 0 0 0 8.75 1.5h-5A1.75 1.75 0 0 0 2 3.25v5.5c0 .97.78 1.75 1.75 1.75H4" /></g>
          <path className="copy__icon-done" d="m3.5 8.5 3 3 6-7" />
        </svg>
        <span className="copy__words" aria-hidden="true">
          <span className="copy__word copy__word--idle">{label}</span>
          <span className="copy__word copy__word--done">{copied}</span>
        </span>
      </button>
      <span className="sr-only" role="status">{done ? copied : ''}</span>
    </span>
  );
}
