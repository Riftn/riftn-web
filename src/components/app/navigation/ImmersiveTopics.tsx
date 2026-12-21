import { followSelection } from '@/lib/immersive-rail';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import ChevronLeft from '@/components/ui/cut-icons/back';
import ChevronRight from '@/components/ui/cut-icons/next';
import { SwipeableCarousel } from '../SwipeableCarousel';

export function ImmersiveTopics({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const scroller = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState(0);

  useLayoutEffect(() => {
    const row = scroller.current!;
    const measure = () => {
      const offset = Math.abs(row.scrollLeft);
      setEdges((offset > 1 ? 1 : 0) | (offset + row.clientWidth < row.scrollWidth - 1 ? 2 : 0));
    };
    const stop = followSelection(row, track.current!, 36);
    measure();
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    resize?.observe(row);
    resize?.observe(track.current!);
    row.addEventListener('scroll', measure, { passive: true });
    return () => {
      stop();
      resize?.disconnect();
      row.removeEventListener('scroll', measure);
    };
  }, []);

  const move = (direction: number) => {
    const row = scroller.current!;
    const sign = getComputedStyle(row).direction === 'rtl' ? -1 : 1;
    row.scrollBy({ left: direction * sign * Math.max(96, row.clientWidth - 76), behavior: 'auto' });
  };

  return (
    <>
      <SwipeableCarousel ref={scroller} className="im-topic-scroll scrollbar-hide">
        <div ref={track} className="im-topic-track">{children}</div>
      </SwipeableCarousel>
      {!!(edges & 1) && <button type="button" className="im-prev" aria-label={t('common.previous')} onClick={() => move(-1)}>
        <ChevronLeft className="size-5" />
      </button>}
      {!!(edges & 2) && <button type="button" className="im-next" aria-label={t('common.next')} onClick={() => move(1)}>
        <ChevronRight className="size-5" />
      </button>}
    </>
  );
}
