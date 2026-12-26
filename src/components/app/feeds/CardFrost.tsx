import { useLayoutEffect, useRef } from 'react';
import { useCardFrost } from '@/lib/card-frost';
import '@/styles/card-frost.css';

/** First thing inside a post card (`data-feed-item`): its frosted glass in Winter on phones.
 *  `flush` is for a card without a border of its own, `pane` for a page's one long pane (PageBody). */
export function CardFrost({ flush = false, pane = false }: { flush?: boolean; pane?: boolean }) {
  const on = useCardFrost();
  const ref = useRef<HTMLSpanElement>(null);
  // The card drops its own fill and live blur while this stands in for them.
  useLayoutEffect(() => {
    const card = ref.current?.parentElement;
    if (!on || !card) return;
    card.setAttribute('data-frosted', '');
    return () => card.removeAttribute('data-frosted');
  }, [on]);
  return on ? <span ref={ref} data-card-frost={pane ? 'pane' : flush ? 'flush' : ''} aria-hidden="true"><i /></span> : null;
}
