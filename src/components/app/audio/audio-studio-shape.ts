import { readShape } from '@/lib/remembered-shape';

/** Phones and wider screens lay the studio deck out differently. */
export function audioStudioShapeKey(): string {
  return typeof window !== 'undefined' && window.innerWidth < 640 ? 'audio-studio:phone' : 'audio-studio:wide';
}

/**
 * Height the audio studio deck had last time on this kind of screen, so the
 * placeholder shown while its code loads is the same size and the card does
 * not grow when it arrives. Null on a first visit: the styles work it out from
 * the width then (index.css). 0 where the look has no such deck.
 */
export function audioStudioPlaceholderHeight(): number | null {
  return readShape(audioStudioShapeKey());
}
