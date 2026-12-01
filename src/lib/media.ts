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

import panelLight from '../assets/media/stand-in/panel-light.png';
import panelDark from '../assets/media/stand-in/panel-dark.png';
import demoLightMp4 from '../assets/media/stand-in/demo-light.mp4';
import demoLightWebm from '../assets/media/stand-in/demo-light.webm';
import demoLightPoster from '../assets/media/stand-in/demo-light.poster.png';
import demoDarkMp4 from '../assets/media/stand-in/demo-dark.mp4';
import demoDarkWebm from '../assets/media/stand-in/demo-dark.webm';
import demoDarkPoster from '../assets/media/stand-in/demo-dark.poster.png';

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
  'stack-paging': {
    kind: 'image',
    final: 'stack-paging-{light,dark}.png',
    standIn: 'panel-{light,dark}.png',
    light: { src: panelLight },
    dark: { src: panelDark },
  },
  'search-results': {
    kind: 'video',
    final: 'search-results-{light,dark}.{mp4,webm,poster.png}',
    standIn: 'demo-{light,dark}.gif',
    light: { mp4: demoLightMp4, webm: demoLightWebm, poster: demoLightPoster, width: 760, height: 650 },
    dark: { mp4: demoDarkMp4, webm: demoDarkWebm, poster: demoDarkPoster, width: 760, height: 650 },
  },
  // Details: no README picture exists, so each is an HTML rebuild with the app's tokens. When the final
  // PNG lands, make the entry an `image` slot (light, dark) and delete the rebuild from the page.
  'details-trash': { kind: 'fragment', final: 'details-trash-undo-{light,dark}.png', standIn: 'HTML rebuild' },
  'details-login': { kind: 'fragment', final: 'details-open-at-login-{light,dark}.png', standIn: 'HTML rebuild' },
  'details-text-size': { kind: 'fragment', final: 'details-text-size-{light,dark}.png', standIn: 'HTML rebuild' },
  'details-appearance': { kind: 'fragment', final: 'details-appearance-{light,dark}.png', standIn: 'HTML rebuild' },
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
