import { useState, type ReactNode } from 'react';
import { drawnCards } from '@/lib/first-picture';

function DrawnCard({ card }: { card: Element }) {
  return <div ref={slot => { if (slot && !slot.firstChild) slot.append(card); }} />;
}

/**
 * What a feed slot shows until its card is mounted. The first screen's cards
 * mount one after another, so without this the second post that index.html drew
 * (src/boot/first-posts.ts) would turn back into a grey card for a moment.
 */
export function FirstPostBones({ id, children }: { id: string; children: ReactNode }) {
  const [card] = useState(() => {
    // Once: a card that comes back later is loading for another reason.
    const found = drawnCards().find(el => el.getAttribute('data-first-post') === id && !el.hasAttribute('data-shown-again'));
    found?.setAttribute('data-shown-again', '');
    return found;
  });
  return card ? <DrawnCard card={card} /> : <>{children}</>;
}

/** The comic index.html drew, until the real one's files are there. */
export function DrawnComic({ id }: { id: string }) {
  const [comic] = useState(() => {
    const card = drawnCards().find(el => el.getAttribute('data-first-post') === id);
    return card?.querySelector('.bfirst-comic') ? card : undefined;
  });
  if (!comic) return <div style={{ aspectRatio: '4 / 5' }} />;
  return <div className={`${comic.className} !m-0 !border-0 !p-0`} ref={slot => {
    if (slot && !slot.firstChild) slot.append(comic.querySelector('.bfirst-comic')!);
  }} />;
}

const historyIndex = () => (window.history.state as { idx?: number } | null)?.idx ?? 0;
const openedAt = typeof window === 'undefined' ? 0 : historyIndex();

/** The post of the link this visit started on, as index.html drew it, until the person moves on. */
export function useDrawnPost(): ReactNode {
  const [card] = useState(() => (historyIndex() === openedAt ? drawnCards().find(el => el.classList.contains('bfirst-post')) : undefined));
  return card ? <DrawnCard card={card} /> : null;
}
