import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowUp } from 'lucide-react';
import { getDocumentScrollTop, scrollDocumentToSmooth } from '@/lib/document-scroll';
import { cn } from '@/lib/utils';

/**
 * Arrow in the corner of a long list. Put it last inside the list's column (or
 * last inside a box that scrolls by itself, with `box`): it sticks to the
 * bottom right and shows two screens down, on the way back up.
 */
export function BackToTop({ box = false, className }: { box?: boolean; className?: string }) {
  const { t } = useTranslation();
  const seat = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const scroller = box ? seat.current?.parentElement : null;
    let last = scroller ? scroller.scrollTop : getDocumentScrollTop();
    const read = () => {
      const top = scroller ? scroller.scrollTop : getDocumentScrollTop();
      if (top <= (scroller?.clientHeight || window.innerHeight) * 2) setShown(false);
      else if (Math.abs(top - last) < 4) return;
      else setShown(top < last);
      last = top;
    };
    read();
    // The page scrolls inside body, whose scroll never reaches window.
    const target: HTMLElement | Document = scroller ?? document;
    target.addEventListener('scroll', read, { capture: true, passive: true });
    return () => target.removeEventListener('scroll', read, { capture: true });
  }, [box]);

  const go = () => {
    if (box) seat.current?.parentElement?.scrollTo({ top: 0, behavior: 'smooth' });
    else scrollDocumentToSmooth();
  };

  return (
    <div ref={seat} data-back-to-top className={cn('pointer-events-none sticky z-40 flex h-0 items-end justify-end', className)}>
      <div aria-hidden={!shown} className={cn('chat-jump-glide', shown && 'is-shown pointer-events-auto')}>
        <button type="button" onClick={go} tabIndex={shown ? 0 : -1} aria-label={t('articles.backToTop', 'Back to top')}
 className="chat-jump-press relative flex h-9 w-9 items-center justify-center rounded-[10px] after:absolute after:-inset-1">
          <ArrowUp aria-hidden className="h-[18px] w-[18px]" />
        </button>
      </div>
    </div>
  );
}
