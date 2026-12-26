import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { useDownloadStore, type DownloadItem } from '@/lib/downloads/store';
import { DownloadSheetList, DownloadStrip, DownloadTray } from './DownloadViews';

const DESKTOP_QUERY = '(min-width: 1024px)';
const ARRIVE = [0.25, 0.8, 0.25, 1] as const;
const TRAVEL = [0.45, 0, 0.1, 1] as const;

function useIsDesktop() {
  const [desktop, setDesktop] = useState(() => typeof window !== 'undefined' && window.matchMedia(DESKTOP_QUERY).matches);
  useEffect(() => {
    const query = window.matchMedia(DESKTOP_QUERY);
    const update = () => setDesktop(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return desktop;
}

/**
 * Bottom edge of the phone's top chrome: the header bar and the page's sticky
 * nav pill. Both slide away on scroll, so it is read every frame while the
 * strip is up and the strip rides along.
 */
function useTopChromeBottom(enabled: boolean): number {
  const [bottom, setBottom] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let frame = 0;
    let last = -1;
    const tick = () => {
      let edge = 0;
      const header = document.querySelector<HTMLElement>('[data-mobile-header]');
      if (header) {
        const r = header.getBoundingClientRect();
        if (r.height > 0 && r.bottom > 0) edge = Math.max(edge, r.bottom);
      }
      document.querySelectorAll<HTMLElement>('[data-feed-nav]').forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < 240) edge = Math.max(edge, r.bottom);
      });
      const next = Math.round(edge);
      if (next !== last) { last = next; setBottom(next); }
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [enabled]);
  return bottom;
}

function openFile(item: DownloadItem) {
  if (item.openUrl) window.open(item.openUrl, '_blank', 'noopener');
}

/** Download progress, mounted once at the app root (lazy, on the first download). */
export default function DownloadDock() {
  const { t } = useTranslation();
  const items = useDownloadStore((s) => s.items);
  const hidden = useDownloadStore((s) => s.hidden);
  const desktop = useIsDesktop();
  const reduceMotion = useReducedMotion();
  const [sheetOpen, setSheetOpen] = useState(false);
  const visible = items.length > 0 && !hidden;
  const chromeBottom = useTopChromeBottom(visible && !desktop);

  const actions = useDownloadStore.getState();
  const allDone = items.length > 0 && items.every((item) => item.state === 'done');
  useEffect(() => {
    if (!allDone || sheetOpen) return;
    const timer = setTimeout(() => useDownloadStore.getState().clearFinished(), desktop ? 4000 : 3000);
    return () => clearTimeout(timer);
  }, [allDone, desktop, items.length, sheetOpen]);

  useEffect(() => {
    if (items.length === 0) setSheetOpen(false);
  }, [items.length]);

  const handlers = {
    onCancel: actions.cancel,
    onRetry: actions.retry,
    onOpen: openFile,
  };
  const duration = (seconds: number) => (reduceMotion ? 0 : seconds);
  const stripTop = `max(calc(env(safe-area-inset-top, 0px) + 8px), ${chromeBottom + 8}px)`;
  const stripAway = -(chromeBottom + 56);

  return (
    <>
      <AnimatePresence>
        {visible && desktop && (
          <motion.div
            key="tray"
            data-download-dock="tray"
            style={{ position: 'fixed', right: 24, bottom: 24, zIndex: 95, pointerEvents: 'none' }}
            initial={{ y: '140%' }}
            animate={{ y: 0, transition: { duration: duration(0.28), ease: ARRIVE } }}
            exit={{ y: '140%', transition: { duration: duration(0.2), ease: TRAVEL } }}
          >
            <DownloadTray inline items={items} onClose={actions.close} {...handlers} style={{ pointerEvents: 'auto' }} />
          </motion.div>
        )}
        {visible && !desktop && (
          <motion.div
            key="strip"
            data-download-dock="strip"
            style={{ position: 'fixed', left: 8, right: 8, top: stripTop, zIndex: 95, pointerEvents: 'none', transition: reduceMotion ? undefined : 'top 300ms ease-in-out' }}
            initial={{ y: stripAway }}
            animate={{ y: 0, transition: { duration: duration(0.28), ease: ARRIVE } }}
            exit={{ y: stripAway, transition: { duration: duration(0.2), ease: TRAVEL } }}
          >
            <DownloadStrip
              inline
              items={items}
              onClose={actions.close}
              onShowAll={() => setSheetOpen(true)}
              {...handlers}
              style={{ pointerEvents: 'auto' }}
            />
          </motion.div>
        )}
      </AnimatePresence>
      {!desktop && (
        <Drawer open={sheetOpen && items.length > 0} onOpenChange={setSheetOpen}>
          <DrawerContent glass>
            <DrawerHeader>
              <DrawerTitle className="text-[15px] font-semibold">{t('downloads.title', { defaultValue: 'Downloads' })}</DrawerTitle>
            </DrawerHeader>
            <div className="pb-[max(16px,env(safe-area-inset-bottom))]">
              <DownloadSheetList items={items} {...handlers} />
            </div>
          </DrawerContent>
        </Drawer>
      )}
    </>
  );
}
