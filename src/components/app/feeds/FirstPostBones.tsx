import { useEffect, useLayoutEffect, useState, type MouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { CardFrost } from './CardFrost';
import { drawnCards } from '@/lib/first-picture';

function DrawnCard({ card }: { card: Element }) {
  return <div ref={slot => { if (slot && !slot.firstChild) slot.append(card); }} />;
}

/** A drawn card in the feed, on the surface the theme gives its posts: the page behind it is there now. */
function DrawnFeedCard({ card }: { card: Element }) {
  useLayoutEffect(() => { card.setAttribute('data-feed-item', ''); }, [card]);
  return createPortal(<CardFrost />, card);
}

const historyIndex = () => (window.history.state as { idx?: number } | null)?.idx ?? 0;
const openedAt = typeof window === 'undefined' ? 0 : historyIndex();
let homeLoaded = false;

/**
 * Home until its first answer is there. A member's own feed can take seconds
 * (after a day away their sign-in is renewed first), and the posts index.html
 * drew stay up for as long. Without them, and later on, the usual grey cards.
 */
export function DrawnHome({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const [cards] = useState(() => (homeLoaded || historyIndex() !== openedAt ? [] : drawnCards().filter(el => !el.classList.contains('bfirst-post'))));
  useEffect(() => () => { homeLoaded = true; }, []);
  if (!cards.length) return <>{children}</>;
  const open = (event: MouseEvent) => {
    const id = (event.target as Element).closest('[data-first-post]')?.getAttribute('data-first-post');
    // index.html keeps a tap for the app's first Home (use-first-posts-memory), which is this one.
    delete (window as unknown as { __firstPostTap__?: unknown }).__firstPostTap__;
    if (id) navigate(`/app/post/${id}`, { state: { fromFeed: true } });
  };
  return (
    <>
      <div data-home-drawn onClick={open} ref={slot => { if (slot && !slot.firstChild) slot.append(...cards); }} />
      {cards.map(card => <DrawnFeedCard key={card.getAttribute('data-first-post')} card={card} />)}
      {children}
    </>
  );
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
    // In index.html the room for "reposted by" holds the 12px between two cards as well (.bfirst-reposted); the feed has those already.
    if (found?.classList.contains('bfirst-reposted')) (found as HTMLElement).style.marginTop = '22px';
    return found;
  });
  return card ? <><DrawnCard card={card} /><DrawnFeedCard card={card} /></> : <>{children}</>;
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

/** The post of the link this visit started on, as index.html drew it, until the person moves on. */
export function useDrawnPost(): ReactNode {
  const drawn = () => (historyIndex() === openedAt ? drawnCards().find(el => el.classList.contains('bfirst-post')) : undefined);
  const [card, setCard] = useState(drawn);
  // While our server gives no answer, an older copy comes after 2.5 s (startPost in src/boot/first-posts.ts).
  useEffect(() => {
    if (card) return;
    const look = () => setCard(drawn);
    window.addEventListener('riftn:first-posts', look);
    return () => window.removeEventListener('riftn:first-posts', look);
  }, [card]);
  return card ? <DrawnCard card={card} /> : null;
}
