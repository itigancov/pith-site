// A button that copies `text` to the clipboard. Reused wherever the page shows a command to copy.
// Press: the state flips at once ("Copied"), a status region announces it, and it rests after 2 s.
// A refusal (no clipboard, permission denied) takes "Copied" back: the button selects the command in
// the nearest `[data-copy]` box (its <code>), so ⌘C copies it, and shows and announces `failed`.
// All words come from the caller (content files); its styles are in src/styles/page.css (.copy-*).
import { useEffect, useRef, useState } from 'react';

interface Props {
  /** What goes to the clipboard. */
  text: string;
  /** Visible word at rest, e.g. "Copy". */
  label: string;
  /** Visible word, and the announcement, once copied, e.g. "Copied". */
  copied: string;
  /** Visible word, and the announcement, when the clipboard refuses, e.g. "Press ⌘C". */
  failed: string;
  /** Accessible name when it should say more than `label`, e.g. "Copy install command". Starts with `label`. */
  name?: string;
  /** The kit's button: primary for the command to run first, secondary for the rest. */
  variant?: 'primary' | 'secondary';
}

const REST_MS = 2000;
const FAILED_MS = 4000;

/** Select the command shown beside the button, so the visitor can copy it with ⌘C. */
function selectCommand(button: HTMLElement | null) {
  const code = button?.closest('[data-copy]')?.querySelector('code');
  const selection = window.getSelection();
  if (!code || !selection) return;
  selection.removeAllRanges();
  selection.selectAllChildren(code);
}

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

export default function CopyButton({ text, label, copied, failed, name, variant = 'primary' }: Props) {
  const [state, setState] = useState<'rest' | 'done' | 'failed'>('rest');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    // Answer first; the write follows in the same gesture. A refusal takes the answer back.
    clearTimeout(timer.current);
    setState('done');
    const ok = await writeClipboard(text);
    if (!ok) selectCommand(button.current);
    setState(ok ? 'done' : 'failed');
    timer.current = setTimeout(() => setState('rest'), ok ? REST_MS : FAILED_MS);
  }

  return (
    <span className="copy">
      <button
        type="button"
        ref={button}
        className={`btn btn--${variant} copy__button`}
        aria-label={name ?? label}
        data-copied={state === 'done' ? 'true' : undefined}
        data-failed={state === 'failed' ? 'true' : undefined}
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
          <span className="copy__word copy__word--failed">{failed}</span>
        </span>
      </button>
      <span className="sr-only" role="status">{state === 'done' ? copied : state === 'failed' ? failed : ''}</span>
    </span>
  );
}
