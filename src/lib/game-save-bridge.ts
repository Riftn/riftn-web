/**
 * Keeps an unfinished match for a sandboxed game.
 *
 * Arcade frames have an opaque origin, so `localStorage` throws inside them and
 * a match is lost on leaving. A game with `saves` set hands its state to this
 * page as text, and gets the same text back the next time it opens:
 *
 *   { source: '<exitSource>', type: 'save', data: string }
 *   { source: '<exitSource>', type: 'load' }  ->  { source: 'arcade-save', data }
 *
 * The text is never read or run here. Each game has one key, capped in size,
 * so a game can only ever see and overwrite its own save.
 */
import { useEffect, type RefObject } from 'react';

// Room for a long match and a shelf of maps the player drew.
const MAX_SAVE = 200_000;

export function useGameSaves(source: string | undefined, slug: string, frame: RefObject<HTMLIFrameElement>): void {
  useEffect(() => {
    if (!source) return;
    const key = `riftn.arcade-save.${slug}`;
    const onMessage = (event: MessageEvent<{ source?: string; type?: string; data?: unknown } | null>) => {
      const message = event.data;
      const game = frame.current?.contentWindow;
      if (!game || event.source !== game || message?.source !== source) return;
      try {
        if (message.type === 'save' && typeof message.data === 'string' && message.data.length <= MAX_SAVE) {
          localStorage.setItem(key, message.data);
        } else if (message.type === 'load') {
          game.postMessage({ source: 'arcade-save', data: localStorage.getItem(key) }, '*');
        }
      } catch {
        // Storage is full or switched off: the match just is not kept.
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [source, slug, frame]);
}
