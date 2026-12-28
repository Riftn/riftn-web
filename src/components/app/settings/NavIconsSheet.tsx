/**
 * Settings, Appearance: every icon of the phone's bottom bar with its name,
 * five per row, so one row is one swipe (Requests c0e02780). Hold and drag to
 * rearrange, the same drag and the same saved order as on the bar itself.
 * Create keeps its place, and on Scroller and Immersive so do the first five.
 * Same in the app (components/Settings/NavIconsSheet.tsx).
 */
import { useCallback, useMemo, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { Lock, RotateCcw } from 'lucide-react';
import Plus from '@/components/ui/cut-icons/add';
import { Drawer, DrawerContent, DrawerTitle } from '@/components/ui/drawer';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { BAR_ITEMS, BAR_LABEL_KEYS, DEFAULT_BAR_IDS, barItemId, barOrderWithCreate, kidsBar } from '@/components/app/MobileBottomNav';
import { useAppTheme } from '@/contexts/ThemeContext';
import { useDragReorder } from '@/hooks/use-drag-reorder';
import { useKidsModeLock } from '@/hooks/use-kids-mode';
import { useIsMobile } from '@/hooks/use-mobile';
import { useNavOrderEditor } from '@/hooks/use-nav-order';
import { applyNavOrder } from '@/lib/nav-order';
import { cn } from '@/lib/utils';

/** One long word has to fit a fifth of a small phone. */
const nameSize = (name: string) => {
  const longest = Math.max(...name.split(/\s+/).map((word) => word.length));
  return longest > 13 ? 9 : longest > 9 ? 10 : 11;
};

/** The names sit close together, so the page never shows through them. */
const SOLID = { '--float-glass': 'var(--float-solid)' } as CSSProperties;

export function NavIconsSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const { theme } = useAppTheme();
  const kids = useKidsModeLock();
  const fixedFirst = !kids && (theme === 'scroller' || theme === 'immersive') ? theme : null;
  const { order: saved, customised, save, reset } = useNavOrderEditor('bar', DEFAULT_BAR_IDS);
  const items = useMemo(() => applyNavOrder(kidsBar(BAR_ITEMS, kids), saved, barItemId), [saved, kids]);
  const byId = useMemo(() => new Map(items.map((item) => [barItemId(item), item])), [items]);
  const all = useMemo(() => barOrderWithCreate(items.map(barItemId), fixedFirst), [items, fixedFirst]);
  const locked = useMemo(() => new Set(fixedFirst ? all.slice(0, 5) : ['create']), [all, fixedFirst]);
  const ids = useMemo(() => all.filter((id) => !locked.has(id)), [all, locked]);
  const onCommit = useCallback((next: string[]) => save(next), [save]);
  const { order, draggingId, animateNextChange, itemProps } = useDragReorder({ ids, onCommit, liftScale: 1.08 });
  const shown = fixedFirst ? [...all.slice(0, 5), ...order] : barOrderWithCreate(order, null);

  const title = t('settings.navIcons', 'Bottom bar icons');
  const resetKey = customised && (
    <button
      type="button"
      onClick={() => { animateNextChange(); reset(); }}
      aria-label={t('nav.reorderReset', 'Reset')}
      title={t('nav.reorderReset', 'Reset')}
      className="grid size-11 shrink-0 place-items-center text-white"
    >
      <RotateCcw aria-hidden className="size-[18px]" />
    </button>
  );
  const grid = (
    <div data-vaul-no-drag className="min-h-0 flex-1 overflow-y-auto overscroll-contain scrollbar-hide pb-2">
      <ul className="relative grid list-none grid-cols-5">
        {/* The first swipe, in the text's colour: themes repaint white washes. */}
        <li aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[76px] rounded-xl" style={{ background: 'color-mix(in srgb, currentColor 10%, transparent)' }} />
        {shown.map((id) => {
          const item = byId.get(id);
          const create = id === 'create';
          if (!item && !create) return null;
          const Icon = item?.icon ?? Plus;
          const name = item ? t(BAR_LABEL_KEYS[item.label] ?? item.label, item.label) : t('nav.create', 'Create');
          return (
            <li
              key={id}
              {...(locked.has(id) ? {} : itemProps(id))}
              className={cn(
                'relative flex h-[76px] select-none flex-col items-center gap-2 px-0.5 pt-4 text-center text-white',
                !locked.has(id) && 'cursor-grab',
                draggingId === id && 'cursor-grabbing rounded-xl bg-zinc-800 shadow-[0_14px_30px_rgba(0,0,0,0.45)]',
              )}
            >
              <Icon className="size-[22px] shrink-0" />
              <span className="line-clamp-2 w-full pb-0.5 leading-[1.25] [text-wrap:balance]" style={{ fontSize: nameSize(name) }}>{name}</span>
              {locked.has(id) && <Lock aria-hidden className="absolute right-[calc(50%-24px)] top-2.5 size-[11px] opacity-70" />}
            </li>
          );
        })}
      </ul>
    </div>
  );

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent glass column style={SOLID} className="flex max-h-[88dvh] flex-col px-3 text-white pb-[calc(12px_+_env(safe-area-inset-bottom))]">
          <div className="mt-1.5 flex min-h-11 items-center justify-between pl-1 pr-9">
            <DrawerTitle className="text-lg font-semibold text-white">{title}</DrawerTitle>
            {resetKey}
          </div>
          {grid}
        </DrawerContent>
      </Drawer>
    );
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-glass-menu style={SOLID} className="flex max-h-[80vh] max-w-lg flex-col p-4 text-white">
        <div className="flex min-h-11 items-center justify-between pl-1 pr-9">
          <DialogTitle className="text-lg font-semibold text-white">{title}</DialogTitle>
          {resetKey}
        </div>
        {grid}
      </DialogContent>
    </Dialog>
  );
}
