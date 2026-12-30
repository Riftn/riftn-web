import { createContext, useContext, useEffect, useId, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import X from '@/components/ui/cut-icons/close';
import { cn } from '@/lib/utils';

/** Set by a panel that lies in a page instead of a drawer: its sheets cover the screen, bottom bar and all. */
export const PanelOnPage = createContext(false);

interface PanelSheetProps {
  title: string;
  onClose: () => void;
  /** Busy with something that can't be left: nothing closes it. */
  locked?: boolean;
  /** Draws its own top, so no title bar and no X. `labelledBy` names the heading. */
  bare?: boolean;
  labelledBy?: string;
  closeLabel?: string;
  className?: string;
  bodyClassName?: string;
  /** Buttons that stay in view while the rest scrolls. */
  footer?: ReactNode;
  children: ReactNode;
  [data: `data-${string}`]: string | undefined;
}

/**
 * A small sheet that slides up inside an open panel (centred on a computer).
 * Inside it rather than a second drawer, which would fight the open one for
 * focus and drag. Put it in an AnimatePresence so it leaves the way it came.
 */
export function PanelSheet({ title, onClose, locked = false, bare = false, labelledBy, closeLabel, className, bodyClassName, footer, children, ...data }: PanelSheetProps) {
  const { t } = useTranslation();
  const headingId = useId();
  const still = useReducedMotion();
  const close = closeLabel ?? t('common.close', 'Close');
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // The panel under it must not close with it.
      e.stopPropagation();
      if (!locked) onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose, locked]);
  const onPage = useContext(PanelOnPage);
  const sheet = (
    <div {...data} data-vaul-no-drag="" className={cn('inset-0 flex flex-col justify-end md:justify-center', onPage ? 'fixed z-[120] text-white' : 'absolute z-50')}>
      {/* No button: the light themes paint a button's dark fill white, and the
          page behind it was gone. The X and Escape do the same for a keyboard. */}
      <motion.div
        aria-hidden="true"
        data-dim=""
        className="absolute inset-0 bg-black/45"
        onClick={() => { if (!locked) onClose(); }}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: still ? 0 : 0.2 }}
      />
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy ?? headingId}
        className={cn(
          'relative mx-2 mb-2 flex max-h-[80%] flex-col overflow-hidden rounded-2xl border border-white/10 bg-zinc-950/90 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-2xl backdrop-blur-2xl md:mx-auto md:mb-0 md:w-full md:max-w-sm',
          className,
        )}
        initial={{ opacity: 0, y: still ? 0 : 32 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: still ? 0 : 32, transition: { duration: still ? 0 : 0.2, ease: [0.4, 0, 1, 1] } }}
        transition={{ duration: still ? 0 : 0.28, ease: [0.25, 0.8, 0.25, 1] }}
      >
        {bare ? children : (
          <>
            <div className="flex items-center justify-between gap-3 px-4 pb-1 pt-3">
              <h3 id={headingId} className="min-w-0 truncate text-lg leading-tight font-semibold text-white">{title}</h3>
              <button
                type="button"
                onClick={onClose}
                disabled={locked}
                aria-label={close}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-400 disabled:opacity-40 [@media(hover:hover)]:hover:bg-white/[0.08] [@media(hover:hover)]:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className={cn('overflow-y-auto px-2 pb-1', bodyClassName)}>{children}</div>
            {footer ? <div className="flex gap-2 px-4 pt-2">{footer}</div> : null}
          </>
        )}
      </motion.div>
    </div>
  );
  return onPage ? createPortal(sheet, document.body) : sheet;
}
