/**
 * A sideways row of theme cards with no scroll bar. A side that has more cards
 * dissolves into whatever is behind the row; a side at its end stays whole.
 * With a mouse, arrows stand on the sides that have more.
 */
import type { HTMLAttributes, RefObject } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useScrollFadeMask } from '@/components/app/feeds/useScrollFadeMask';
import { cn } from '@/lib/utils';

const FADE = 48;

type Props = HTMLAttributes<HTMLDivElement> & {
  rowRef: RefObject<HTMLDivElement | null>;
  arrows?: boolean;
};

/** Brings the picked card out from under the edge fade. */
export function showPickedCard(row: HTMLElement | null) {
  const card = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
  if (!row || !card) return;
  const box = row.getBoundingClientRect();
  const rect = card.getBoundingClientRect();
  if (rect.left < box.left + FADE || rect.right > box.right - FADE) {
    row.scrollLeft += rect.left + rect.width / 2 - box.left - box.width / 2;
  }
}

export function CardRow({ rowRef, arrows = false, className, children, ...rest }: Props) {
  const { t } = useTranslation();
  const { style, edges } = useScrollFadeMask<HTMLDivElement>(rowRef, true, FADE);
  const move = (side: -1 | 1) => {
    const row = rowRef.current;
    if (!row) return;
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    row.scrollBy({ left: side * Math.max(160, row.clientWidth - 2 * FADE), behavior: still ? 'auto' : 'smooth' });
  };
  const arrow = 'absolute top-[calc(50%-1rem)] hidden size-9 -translate-y-1/2 place-items-center rounded-[10px] bg-black/60 text-white transition-[opacity,background-color] duration-200 hover:bg-black/80 [@media(hover:hover)_and_(pointer:fine)]:grid';
  const hidden = 'pointer-events-none opacity-0';

  return (
    <div className="relative min-w-0">
      <div {...rest} ref={rowRef} data-settings-options="" style={style}
        className={cn('flex overflow-x-auto overscroll-x-contain scroll-px-12 pb-2 scrollbar-hide', className)}>
        {children}
      </div>
      {arrows && (
        <>
          <button type="button" data-on-media data-keep-dark tabIndex={edges.start ? 0 : -1} aria-hidden={!edges.start}
            aria-label={t('common.previous', { defaultValue: 'Previous' })}
            className={cn(arrow, 'left-1', !edges.start && hidden)} onClick={() => move(-1)}>
            <ChevronLeft className="size-5" />
          </button>
          <button type="button" data-on-media data-keep-dark tabIndex={edges.end ? 0 : -1} aria-hidden={!edges.end}
            aria-label={t('common.next', { defaultValue: 'Next' })}
            className={cn(arrow, 'right-1', !edges.end && hidden)} onClick={() => move(1)}>
            <ChevronRight className="size-5" />
          </button>
        </>
      )}
    </div>
  );
}
