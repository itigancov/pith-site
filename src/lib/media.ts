// The media registry: every picture and video on the page is a slot here, rendered by
// `<Media slot="id" />` (src/components/ui/Media.astro). A slot names its files, light and dark, and
// the file it gets in `pith/site-media`. Stand-ins are the README pictures from `pith/docs/images`.
// Alt text lives in src/content/media.json under the slot id; a slot without one fails the build.
//
// Adding a slot: put the files in src/assets/media/, add an entry below, add `alt` to media.json.
//   image: a PNG/JPEG source; the build makes AVIF and WebP in several widths (astro:assets, sharp).
//   video: mp4 + webm + a poster PNG, made from a GIF by scripts/convert-media.sh and checked in,
//          so the build needs no ffmpeg.
// When the final media lands, change the paths in the entry; the page and its tests stay as they are.
import type { ImageMetadata } from 'astro';
import media from '../content/media.json';

export interface ImageFiles { src: ImageMetadata }
export interface VideoFiles { mp4: string; webm: string; poster: ImageMetadata; width: number; height: number }

interface SlotBase {
  /** The file name(s) the slot gets in `pith/site-media`, written into the page as a comment. */
  final: string;
  /** What stands in until then. */
  standIn: string;
}
export interface ImageSlot extends SlotBase { kind: 'image'; light: ImageFiles; dark: ImageFiles }
export interface VideoSlot extends SlotBase { kind: 'video'; light: VideoFiles; dark: VideoFiles }
/** A slot with no file yet and no stand-in picture: the page rebuilds the fragment in HTML (the slot's children). */
export interface FragmentSlot extends SlotBase { kind: 'fragment' }
export type Slot = ImageSlot | VideoSlot | FragmentSlot;

const slots: Record<string, Slot> = {
  // The Stack: the README picture showed one Note and no paging, so it is an HTML rebuild too (a Note
  // in the Panel, the Notes before it behind, the dots), until the final PNG lands.
  'stack-paging': { kind: 'fragment', final: 'stack-paging-{light,dark}.png', standIn: 'HTML rebuild' },
  // Search: the README clip opened on a Note, not on Search, and showed another domain and version, so it
  // is an HTML rebuild too (the field, the rows with their matches, two selected and the pill), until the
  // final clip lands; then make it a `video` slot (light, dark: mp4, webm, poster) again.
  'search-results': { kind: 'fragment', final: 'search-results-{light,dark}.{mp4,webm,poster.png}', standIn: 'HTML rebuild' },
  // Details: no README picture exists, so each is an HTML rebuild with the app's tokens. When the final
  // PNG lands, make the entry an `image` slot (light, dark) and delete the rebuild from the page.
  'details-trash': { kind: 'fragment', final: 'details-trash-undo-{light,dark}.png', standIn: 'HTML rebuild' },
  'details-login': { kind: 'fragment', final: 'details-open-at-login-{light,dark}.png', standIn: 'HTML rebuild' },
  'details-text-size': { kind: 'fragment', final: 'details-text-size-{light,dark}.png', standIn: 'HTML rebuild' },
  'details-appearance': { kind: 'fragment', final: 'details-appearance-{light,dark}.png', standIn: 'HTML rebuild' },
  // Install: the Privacy & Security row that the zip's first launch leads to (steps 3 and 4), an HTML
  // rebuild in macOS's Settings look until a screenshot lands.
  'install-gatekeeper': { kind: 'fragment', final: 'install-open-anyway-{light,dark}.png', standIn: 'HTML rebuild' },
  'details-shortcuts': { kind: 'fragment', final: 'details-shortcuts-{light,dark}.png', standIn: 'HTML rebuild' },
};

/** A slot with its alt text. Throws (the build fails) for an unknown slot or a missing or empty alt. */
export function getSlot(id: string): Slot & { id: string; alt: string } {
  const slot = slots[id];
  if (!slot) throw new Error(`media: unknown slot "${id}" (src/lib/media.ts)`);
  const alt = (media as Record<string, { alt?: string }>)[id]?.alt?.trim();
  if (!alt) throw new Error(`media: slot "${id}" has no alt text (src/content/media.json)`);
  return { ...slot, id, alt };
}
