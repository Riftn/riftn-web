import { tapVibrate } from '@/lib/tap-vibration';
import { useContext, lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowLeftRight, ChevronLeft, ChevronRight, Coins, Compass, House, Pencil, Plus, RotateCcw, Star, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useUserPreferences } from '@/contexts/UserPreferencesContext';
import { MENU_GROUP_MOVES_PREF_KEY, moveMenuTile } from '@/lib/menu-group-moves';
import { MENU_FAVORITES_PREF_KEY, toggleMenuFavorite, useMenuFavorites } from '@/lib/menu-favorites';
import { MENU_GROUP_ORDER_PREF_KEY, writeMenuGroupOrder } from '@/lib/menu-group-order';
import { dropPendingCarry, handOffDrag, onDragMove, queueDragCarry, useDragReorder } from '@/hooks/use-drag-reorder';
import { navItemId } from './nav-item-id';
import { NAV_LABEL_KEYS } from './SidebarNavItem';
import { cn } from '@/lib/utils';
import { GlassIndicator, glideOnTabClick } from '@/components/app/feeds/GlassIndicator';
import { useAppTheme } from '@/contexts/ThemeContext';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import { useKidsModeLock } from '@/hooks/use-kids-mode';
import type { MenuLayout } from '@/lib/menu-layout';
import type { NavItem } from '@/types/app.types';
import { MobileMenuGrid, menuIconKey, useMenuReset } from './MobileMenuGrid';
import { isLineMenu } from './nav-icon-keys';
import { MENU_GROUPS, MenuHomeContext, type MenuGroup } from './menu-groups';

const FanBadgeEntry = lazy(() => import('@/components/app/fan-badge/FanBadgeEntry').then((m) => ({ default: m.FanBadgeEntry })));

/**
 * The phone menu's body, in the layout picked in Settings (lib/menu-layout):
 *
 *  - tabs (default): one group at a time, three big tiles a row. The tab row
 *    itself sits in the sheet's header beside the search button (MenuTabs);
 *    a sideways swipe on the tiles moves to the next group.
 *  - sections: every group under a small header, the classic four a row.
 *  - folders: Main's tiles, then one folder tile per other group showing four
 *    of its icons; tapping one opens it in place under the folders.
 *
 * Searching always shows one ranked list, whatever the layout.
 */

interface MobileMenuLayoutProps {
  layout: MenuLayout;
  groups: MenuGroup[];
  /** Search results, or every row in Kids Mode: shown flat. */
  flatItems: NavItem[];
  searching: boolean;
  activeTab: number;
  onTabChange: (index: number) => void;
  currentPath: string;
  notificationCount: number;
  messageCount?: number;
  onNavigate: () => void;
}

export function MobileMenuLayout({
  layout, groups, flatItems, searching, activeTab, onTabChange,
  currentPath, notificationCount, messageCount, onNavigate,
}: MobileMenuLayoutProps) {
  const { themeChoice } = useAppTheme();
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const [openFolder, setOpenFolder] = useState<string | null>(null);
  const kidsMode = useKidsModeLock();
  // An opened folder lands under the folders, often below the fold.
  const openPanelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (openFolder) openPanelRef.current?.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
  }, [openFolder, reduceMotion]);

  const gridProps = { currentPath, notificationCount, messageCount, onNavigate };
  const favoritesPage = (group: MenuGroup, columns: 3 | 4) => (
    <FavoritesPage group={group} groups={groups} columns={columns} gridProps={gridProps} />
  );

  // The Money tab also holds the fan badge for RIFT stakers (Requests c82c50aa).
  const groupGrid = (group: MenuGroup, columns: 3 | 4) => (
    <>
      <MobileMenuGrid
        {...gridProps} items={group.items} columns={columns} showHint={false} moveHint
        onFavoriteDrop={layout === 'tabs' ? () => onTabChange(activeTab) : undefined}
      />
      {group.id === 'money' && (
        <Suspense fallback={null}>
          <FanBadgeEntry className="mt-3" />
        </Suspense>
      )}
    </>
  );

  if (searching || kidsMode || groups.length === 0) {
    return <MobileMenuGrid {...gridProps} items={flatItems} searching={searching} columns={layout === 'sections' ? 4 : 3} />;
  }

  const movePicker = <MenuEditActions groups={groups} />;

  if (layout === 'sections') {
    return (
      <div data-menu-layout="sections">
        {groups.map((group, i) => (
          <section key={group.id} data-menu-group={group.id} data-menu-page={group.id === 'favorites' ? undefined : group.id}>
            <h3 data-menu-drop-group={group.id} className={cn('mx-0.5 mb-2 flex items-baseline justify-between', i === 0 ? 'mt-0.5' : 'mt-4')}>
              <span className="text-[12.5px] font-extrabold uppercase tracking-[0.06em] text-zinc-200">{t(group.labelKey, group.fallback)}</span>
              <span className="text-[12px] text-zinc-500 tabular-nums">{group.items.length}</span>
            </h3>
            {group.id === 'favorites'
              ? favoritesPage(group, 4)
              : groupGrid(group, 4)}
          </section>
        ))}
        {movePicker}
      </div>
    );
  }

  if (layout === 'folders') {
    // Favorites is a folder here, beside the others; Main stays the open grid.
    const hasFavorites = groups[0]?.id === 'favorites' && groups.length > 1;
    const main = hasFavorites ? groups[1] : groups[0];
    const folders = hasFavorites ? [groups[0], ...groups.slice(2)] : groups.slice(1);
    const open = folders.find((group) => group.id === openFolder) ?? null;
    return (
      <div data-menu-layout="folders">
        <div data-menu-page={main.id === 'favorites' ? undefined : main.id}>
          <MobileMenuGrid {...gridProps} items={main.items} columns={3} showHint={false} moveHint />
        </div>
        <div className="grid grid-cols-4 gap-2 mt-2">
          {folders.map((group) => {
            const isOpen = group.id === openFolder;
            return (
              <button
                key={group.id}
                type="button"
                data-menu-folder={group.id}
                data-menu-drop-group={group.id}
                aria-expanded={isOpen}
                onClick={() => setOpenFolder(isOpen ? null : group.id)}
                className={cn(
                  'flex min-h-[96px] flex-col items-center justify-start gap-1.5 rounded-[14px] border px-1 pt-2.5 pb-2 transition-colors',
                  isOpen
                    ? 'bg-white/[0.12] border-white/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]'
                    : 'bg-white/[0.04] border-white/[0.08] active:bg-white/[0.08]',
                )}
              >
                <span data-menu-folder-icons className="grid grid-cols-2 gap-[3px] rounded-[10px] bg-white/[0.06] p-[4px]">
                  {group.items.slice(0, 4).map((item) => {
                    const key = menuIconKey(item, themeChoice);
                    return key
                      ? <ThemedIcon key={item.label} icon={key} alt="" className="h-[20px] w-[20px] object-contain" loading="lazy" decoding="async" />
                      : <span key={item.label} className="grid h-[20px] w-[20px] place-items-center text-zinc-200">{isLineMenu(themeChoice) && <item.icon className="size-4" strokeWidth={1.5} />}</span>;
                  })}
                </span>
                <span className="w-full truncate text-center text-[12px] font-bold leading-tight text-zinc-100">{t(group.labelKey, group.fallback)}</span>
                <span className="-mt-1 text-[10.5px] leading-none text-zinc-500 tabular-nums">{group.items.length}</span>
              </button>
            );
          })}
        </div>
        {open && (
          <motion.div
            key={open.id}
            ref={openPanelRef}
            data-menu-folder-open={open.id}
            data-menu-page={open.id === 'favorites' ? undefined : open.id}
            initial={reduceMotion ? false : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
            className="mt-3 rounded-[18px] border border-white/[0.08] bg-white/[0.04] p-3"
          >
            <p className="mx-0.5 mb-2.5 text-[15px] font-extrabold text-zinc-100">{t(open.labelKey, open.fallback)}</p>
            {open.id === 'favorites'
              ? favoritesPage(open, 3)
              : groupGrid(open, 3)}
          </motion.div>
        )}
        {movePicker}
      </div>
    );
  }

  // Tabs: the groups sit side by side; a sideways drag moves the row under
  // the finger and the lit tab's glass slides with it.
  return (
    <>
      <TabsPager
        groups={groups}
        activeTab={activeTab}
        onTabChange={onTabChange}
        reduceMotion={!!reduceMotion}
        renderPage={(group) => (group.id === 'favorites'
          ? favoritesPage(group, 3)
          : groupGrid(group, 3)
        )}
      />
      {movePicker}
    </>
  );
}

/**
 * Under the tiles: Move a shortcut (pick a page, then the tab it goes to) and,
 * once anything was rearranged, Reset. Two quiet chips side by side.
 */
function MenuEditActions({ groups }: { groups: MenuGroup[] }) {
  const { t } = useTranslation();
  const prefs = useUserPreferences();
  const { customised, reset } = useMenuReset();
  const menuHomeOf = useContext(MenuHomeContext);
  const [open, setOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const source = groups.find((group) => group.items.some((item) => navItemId(item) === selectedId));
  const selected = source?.items.find((item) => navItemId(item) === selectedId);
  const label = (item: NavItem) => t(NAV_LABEL_KEYS[item.label] || item.label, item.label);

  const move = (target: Exclude<MenuGroup['id'], 'favorites'>) => {
    if (!selected || !selectedId) return;
    const moves = moveMenuTile(selectedId, target, menuHomeOf(selected) ?? 'riftn');
    if (moves) prefs?.setPref(MENU_GROUP_MOVES_PREF_KEY, moves);
    setOpen(false);
    setSelectedId(null);
  };

  return (
    <div data-menu-edit-actions className="mt-3 flex items-center justify-center gap-2">
    <Dialog open={open} onOpenChange={(next) => { setOpen(next); if (!next) setSelectedId(null); }}>
      <DialogTrigger asChild>
        <button type="button" data-kit-chip data-menu-move-shortcut>
          <ArrowLeftRight aria-hidden className="size-4" strokeWidth={2} />
          {t('nav.moveShortcut')}
        </button>
      </DialogTrigger>
      <DialogContent aria-describedby={undefined} className="z-[112]" overlayClassName="z-[111]">
        <DialogTitle>{selected ? t('nav.moveShortcutTo', { name: label(selected) }) : t('nav.moveShortcut')}</DialogTitle>
        <div key={selectedId} className="grid max-h-[60dvh] gap-2 overflow-y-auto">
          {selected
            ? MENU_GROUPS.filter((group) => group.id !== source?.id).map((group) => (
                <Button key={group.id} variant="outline" onClick={() => move(group.id)}>{t(group.labelKey, group.fallback)}</Button>
              ))
            : groups.filter((group) => group.id !== 'favorites').map((group) => (
                <div key={group.id} className="grid gap-1">
                  <h3 className="text-sm font-semibold text-muted-foreground">{t(group.labelKey, group.fallback)}</h3>
                  {group.items.map((item) => (
                    <Button key={navItemId(item)} variant="ghost" className="justify-start" onClick={() => setSelectedId(navItemId(item))}>
                      {label(item)}
                    </Button>
                  ))}
                </div>
              ))}
          {selected && <Button variant="ghost" onClick={() => setSelectedId(null)}>{t('common.back')}</Button>}
        </div>
      </DialogContent>
    </Dialog>
    {customised && (
      <button type="button" data-kit-chip data-menu-reset onClick={reset}>
        <RotateCcw aria-hidden className="size-4" strokeWidth={2} />
        {t('nav.reorderReset', { defaultValue: 'Reset' })}
      </button>
    )}
    </div>
  );
}

/**
 * The Favorites tab: the starred pages in their own order (hold and drag to
 * rearrange) and a pencil that opens the editor.
 */
function FavoritesPage({ group, groups, columns, gridProps }: {
  group: MenuGroup;
  groups: MenuGroup[];
  columns: 3 | 4;
  gridProps: { currentPath: string; notificationCount: number; messageCount?: number; onNavigate: () => void };
}) {
  const { t } = useTranslation();
  const { themeChoice } = useAppTheme();
  const prefs = useUserPreferences();
  const favoriteIds = useMenuFavorites();
  const [editing, setEditing] = useState(false);
  const label = (item: NavItem) => t(NAV_LABEL_KEYS[item.label] || item.label, item.label);
  const toggle = (id: string) => prefs?.setPref(MENU_FAVORITES_PREF_KEY, [...toggleMenuFavorite(id)]);
  const empty = group.items.length === 0;

  return (
    <div data-menu-favorites>
      {!empty && (
        <MobileMenuGrid {...gridProps} items={group.items} columns={columns} showHint={false} favorites />
      )}
      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogTrigger asChild>
          <button
            type="button"
            data-menu-favorites-empty={empty || undefined}
            data-menu-favorites-edit
            aria-label={t('nav.favoritesEdit', 'Edit favorites')}
            className={empty
              // Nothing starred yet: say so where the icons go, not a bare pencil over an empty page.
              ? 'flex min-h-60 w-full flex-col items-center justify-center rounded-xl px-6 pb-4 text-center text-zinc-100 focus-visible:ring-2 focus-visible:ring-white'
              : 'ml-auto flex size-11 items-center justify-center rounded-full text-zinc-100 hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white'}
          >
            {empty ? (
              <>
                <Star aria-hidden className="size-8" strokeWidth={1.75} />
                <span className="mt-3 text-base font-bold">{t('nav.favoritesEmptyTitle', 'Add your favorites')}</span>
                <span className="mt-1.5 max-w-[300px] text-[13px] leading-5 text-zinc-400">{t('nav.favoritesEmptyHint')}</span>
                <span className="mt-2 inline-flex min-h-11 items-center gap-2 px-3 text-sm font-semibold">
                  <Pencil aria-hidden className="size-4" strokeWidth={2} />
                  {t('nav.favoritesEdit', 'Edit favorites')}
                </span>
              </>
            ) : (
              <Pencil aria-hidden className="size-[18px]" strokeWidth={2} />
            )}
          </button>
        </DialogTrigger>
        <DialogContent aria-describedby={undefined} className="z-[112]" overlayClassName="z-[111]">
          <DialogTitle className="text-zinc-100">{t('nav.favoritesEdit', 'Edit favorites')}</DialogTitle>
          <div className="grid max-h-[60dvh] gap-3 overflow-y-auto">
            {groups.filter((g) => g.id !== 'favorites').map((g) => (
              <div key={g.id} className="grid gap-1">
                <h3 className="text-sm font-semibold text-muted-foreground">{t(g.labelKey, g.fallback)}</h3>
                {[...g.items, ...(g.extras ?? [])].map((item) => {
                  const id = navItemId(item);
                  const on = favoriteIds.includes(id);
                  const key = menuIconKey(item, themeChoice);
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={on}
                      data-menu-favorite-toggle={id}
                      onClick={() => toggle(id)}
                      className="flex items-center gap-3 rounded-lg px-2 py-2 text-left text-sm text-zinc-100 transition-colors hover:bg-white/10"
                    >
                      {key
                        ? <ThemedIcon icon={key} alt="" className="h-7 w-7 shrink-0 object-contain" loading="lazy" decoding="async" />
                        : <item.icon className="h-6 w-6 shrink-0" />}
                      <span className="min-w-0 flex-1 truncate">{label(item)}</span>
                      <span
                        aria-hidden="true"
                        className={cn(
                          'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-base font-bold',
                          on ? 'bg-primary text-primary-foreground' : 'border border-white/20 text-zinc-100',
                        )}
                      >
                        {on ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
          <Button onClick={() => setEditing(false)}>{t('common.done', 'Done')}</Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Live tab position while a finger drags the pages; `settle` when it lets go. */
type TabDragListener = (pos: number, settle: boolean) => void;
const tabDragListeners = new Set<TabDragListener>();
const emitTabDrag = (pos: number, settle = false) => tabDragListeners.forEach((fn) => fn(pos, settle));

/** How long a held tile rests at the side before the next tab slides in. */
const EDGE_HOLD_MS = 650;
/** Width of the side strip that counts as "at the edge". */
const EDGE_ZONE = 34;
/** While a tile waits at the edge, the next tab peeks in by this much of a page. */
const EDGE_PEEK = 0.05;
const PAGE_SLIDE_MS = 320;

function TabsPager({ groups, activeTab, onTabChange, reduceMotion, renderPage }: {
  groups: MenuGroup[];
  activeTab: number;
  onTabChange: (index: number) => void;
  reduceMotion: boolean;
  renderPage: (group: MenuGroup) => ReactNode;
}) {
  const index = Math.max(0, Math.min(Number.isInteger(activeTab) ? activeTab : 0, groups.length - 1));
  const viewportRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number; t: number; lastX: number; axis: 'x' | 'y' | null; width: number } | null>(null);
  const last = groups.length - 1;
  const menuHomeOf = useContext(MenuHomeContext);
  const prefs = useUserPreferences();

  const place = (pos: number, animate: boolean) => {
    const strip = stripRef.current;
    if (!strip) return;
    strip.style.transition = animate && !reduceMotion ? `transform ${PAGE_SLIDE_MS}ms cubic-bezier(0.16, 1, 0.3, 1)` : 'none';
    strip.style.transform = `translate3d(${-pos * 100}%, 0, 0)`;
  };
  // A tap on a tab word (or the end of a drag) settles on the new page. When
  // the tabs were only rearranged, the page on show is the same one: no slide.
  const activeId = groups[index]?.id;
  const shownId = useRef(activeId);
  useLayoutEffect(() => {
    touch.current = null;
    if (viewportRef.current) viewportRef.current.scrollLeft = 0;
    const same = shownId.current === activeId;
    shownId.current = activeId;
    place(index, !same && !!stripRef.current?.style.transform);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, activeId]);

  // Hold a lifted tile at the side of the menu and the next tab slides in
  // under it, as on a phone's home screen; let go there to drop it in that
  // tab. The tile never leaves the finger: the new tab's grid picks the press
  // up (hooks/use-drag-reorder carry) and its tiles make room as usual.
  const live = useRef({ index, groups, onTabChange });
  live.current = { index, groups, onTabChange };
  const [edge, setEdge] = useState<-1 | 0 | 1>(0);
  const hold = useRef<{ dir: -1 | 1; timer: number } | null>(null);
  const lastPoint = useRef<{ x: number; el: HTMLElement | null } | null>(null);
  const sliding = useRef(0);
  useEffect(() => {
    const stopHold = () => {
      if (hold.current) window.clearTimeout(hold.current.timer);
      hold.current = null;
    };
    const flip = (dir: -1 | 1) => {
      hold.current = null;
      setEdge(0);
      const { index: from, groups: gs, onTabChange: go } = live.current;
      const to = from + dir;
      const source = gs[from];
      const target = gs[to];
      if (!source || !target || target.id === 'favorites' || source.id === 'favorites') return;
      const carry = handOffDrag();
      if (!carry) return;
      const item = source.items.find((i) => navItemId(i) === carry.id);
      queueDragCarry(carry, viewportRef.current);
      try { tapVibrate(10); } catch { /* not supported */ }
      emitTabDrag(to, true);
      // No new wait at the side until the page has landed.
      sliding.current = -1;
      // One synchronous render: the tile leaves this tab, joins the next one
      // and is picked up there before the screen paints again.
      flushSync(() => {
        if (item) {
          const moves = moveMenuTile(carry.id, target.id as Exclude<MenuGroup['id'], 'favorites'>, menuHomeOf(item) ?? 'riftn');
          if (moves) prefs?.setPref(MENU_GROUP_MOVES_PREF_KEY, moves);
        }
        go(to);
      });
      dropPendingCarry();
      // Still resting at the side once the page lands: keep going.
      sliding.current = window.setTimeout(() => {
        sliding.current = 0;
        const p = lastPoint.current;
        if (p) check(p.x, p.el);
      }, reduceMotion ? 0 : PAGE_SLIDE_MS + 40);
    };
    const check = (x: number, el: HTMLElement | null) => {
      const vp = viewportRef.current;
      if (!vp || !el || !vp.contains(el)) { stopHold(); setEdge(0); return; }
      if (sliding.current) return;
      const r = vp.getBoundingClientRect();
      const { index: at, groups: gs } = live.current;
      const want: -1 | 0 | 1 = x < r.left + EDGE_ZONE ? -1 : x > r.right - EDGE_ZONE ? 1 : 0;
      const next = gs[at + want];
      const dir = want && next && next.id !== 'favorites' && gs[at]?.id !== 'favorites' ? want : 0;
      if (hold.current?.dir === dir || (!hold.current && !dir)) return;
      stopHold();
      setEdge(dir);
      place(at + dir * EDGE_PEEK, true);
      if (dir) hold.current = { dir, timer: window.setTimeout(() => flip(dir), EDGE_HOLD_MS) };
    };
    const off = onDragMove((move) => {
      if (!move) {
        lastPoint.current = null;
        if (hold.current) place(live.current.index, true);
        stopHold();
        setEdge(0);
        return;
      }
      lastPoint.current = { x: move.x, el: move.el };
      check(move.x, move.el);
    });
    return () => {
      off();
      stopHold();
      if (sliding.current) window.clearTimeout(sliding.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefs, reduceMotion, menuHomeOf]);

  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    if (!t || e.touches.length > 1) { touch.current = null; return; }
    touch.current = { x: t.clientX, y: t.clientY, t: e.timeStamp, lastX: t.clientX, axis: null, width: viewportRef.current?.offsetWidth || 1 };
  };
  const onTouchMove = (e: React.TouchEvent) => {
    const start = touch.current;
    const t = e.touches[0];
    if (!start || !t) return;
    if (start.axis === 'y') return;
    // A held tile is being dragged (use-drag-reorder): leave it alone.
    if (viewportRef.current?.querySelector('[data-reorder-dragging="true"]')) { touch.current = null; place(index, false); return; }
    start.lastX = t.clientX;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (!start.axis) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      start.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    }
    if (start.axis !== 'x') return;
    let pos = index - dx / start.width;
    // Past the first or last group the row only gives a little.
    if (pos < 0) pos /= 3;
    else if (pos > last) pos = last + (pos - last) / 3;
    pos = Math.max(index - 1, Math.min(index + 1, pos));
    place(pos, false);
    emitTabDrag(pos);
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touch.current;
    touch.current = null;
    if (!start || start.axis !== 'x') return;
    // Where the finger last was: some browsers report the lift at the start point.
    const dx = start.lastX - start.x;
    const speed = dx / Math.max(1, e.timeStamp - start.t);
    let next = index;
    if (Math.abs(speed) > 0.35 && Math.abs(dx) > 20) next = index + (dx < 0 ? 1 : -1);
    else if (Math.abs(dx) > start.width * 0.3) next = index + (dx < 0 ? 1 : -1);
    next = Math.max(0, Math.min(last, next));
    emitTabDrag(next, true);
    if (next === index) place(index, true);
    else onTabChange(next);
  };

  return (
    <div data-menu-layout="tabs" data-active-group={groups[index]?.id} className="relative">
      <div
        ref={viewportRef}
        data-menu-pager
        className="-mx-1 overflow-clip px-1 [touch-action:pan-y]"
        onScroll={event => { if (event.currentTarget.scrollLeft) event.currentTarget.scrollLeft = 0; }}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={() => {
          const moved = touch.current?.axis === 'x';
          touch.current = null;
          if (!moved) return;
          place(index, true);
          emitTabDrag(index, true);
        }}
      >
        <div ref={stripRef} className="flex will-change-transform" style={{ minHeight: tabsMinHeight(groups) }}>
          {groups.map((group, i) => {
            const near = Math.abs(i - index) <= 1;
            return (
              <div
                key={group.id}
                data-menu-page={group.id}
                aria-hidden={i !== index}
                {...(i !== index ? { inert: '' } : {})}
                className="w-full shrink-0 px-1"
              >
                {near && renderPage(group)}
              </div>
            );
          })}
        </div>
      </div>
      {/* The side a held tile waits at: a soft glow and an arrow, filling
          while the next tab gets ready to slide in. */}
      {[-1, 1].map((side) => (
        <span
          key={side}
          aria-hidden
          data-menu-edge={side < 0 ? 'left' : 'right'}
          data-active={edge === side ? 'true' : undefined}
          className={cn(
            'pointer-events-none absolute inset-y-0 z-[61] flex w-7 items-center justify-center transition-opacity duration-200',
            side < 0 ? '-left-1 rounded-r-[12px] bg-gradient-to-r' : '-right-1 rounded-l-[12px] bg-gradient-to-l',
            'from-white/[0.16] to-transparent',
            edge === side ? 'opacity-100' : 'opacity-0',
          )}
        >
          {side < 0
            ? <ChevronLeft className={cn('size-5 text-white/90', edge === side && !reduceMotion && 'animate-[menu-edge-nudge-l_650ms_ease-in-out_infinite]')} />
            : <ChevronRight className={cn('size-5 text-white/90', edge === side && !reduceMotion && 'animate-[menu-edge-nudge-r_650ms_ease-in-out_infinite]')} />}
        </span>
      ))}
      <div className="mt-3.5 flex justify-center gap-1.5" aria-hidden>
        {groups.map((g, i) => (
          <span key={g.id} data-menu-dot={g.id} data-active={i === index ? 'true' : undefined} className={cn('h-1.5 rounded-full bg-zinc-400 transition-all', i === index ? 'w-[18px] opacity-90' : 'w-1.5 opacity-35')} />
        ))}
      </div>
    </div>
  );
}

/** Height of the longest group's three-a-row grid (104px tiles, 8px gaps). */
const tabsMinHeight = (groups: MenuGroup[]) => {
  const rows = Math.ceil(Math.max(...groups.map((g) => g.items.length)) / 3);
  return rows * 104 + Math.max(0, rows - 1) * 8;
};

const categoryIcons = { main: House, create: Plus, discover: Compass, money: Coins };

interface MenuTabsProps {
  groups: MenuGroup[];
  activeTab: number;
  onTabChange: (index: number) => void;
  /** Hold a tab and drag it along the bar: the new order of the tabs (not Favorites). */
  onReorder?: (ids: string[]) => void;
  className?: string;
}

/**
 * The group words, in the sheet's header beside the search button. Same 12px
 * corners as the search field; the lit word wears the feed tabs' glass.
 * Hold a word and drag it along the bar to rearrange the tabs, with the same
 * drag as the tiles (hooks/use-drag-reorder). Favorites stays first.
 */
export function MenuTabs({ groups, activeTab, onTabChange, onReorder, className }: MenuTabsProps) {
  const { t } = useTranslation();
  const { themeChoice } = useAppTheme();
  // Colourful and Minimal: an icon over each word.
  const iconTabs = themeChoice === 'colourful' || isLineMenu(themeChoice);
  // System (dark and light): the lit word gets a thin underline on the row's
  // bottom edge, like the profile tabs, instead of the glass box.
  const beam = themeChoice === 'system' || themeChoice === 'system-light';
  const movableIds = groups.filter((group) => group.id !== 'favorites').map((group) => group.id);
  const movableKey = movableIds.join(',');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const ids = useMemo(() => movableIds, [movableKey]);
  const { order, draggingId, settling, itemProps } = useDragReorder({
    ids,
    axis: 'x',
    liftScale: 1.05,
    disabled: !onReorder || ids.length < 2,
    onCommit: (next) => onReorder?.(next),
  });
  const shown = [
    ...groups.filter((group) => group.id === 'favorites'),
    ...order.map((id) => groups.find((group) => group.id === id)).filter((group): group is MenuGroup => !!group),
  ];
  const rearranging = !!draggingId || settling;
  const rowRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [rect, setRect] = useState({ x: 0, y: 0, width: 0, height: 0, ready: false });
  const [glide, setGlide] = useState(false);
  const index = Math.max(0, Math.min(Number.isInteger(activeTab) ? activeTab : 0, groups.length - 1));

  // While a finger drags the pages, the glass sits between the two words.
  const indicatorRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const follow: TabDragListener = (pos, settle) => {
      const el = indicatorRef.current;
      if (!el) return;
      if (settle) {
        // Onto the word the pages settle on, gliding from where the finger left it.
        el.style.transition = 'transform 0.32s cubic-bezier(0.16, 1, 0.3, 1), width 0.32s cubic-bezier(0.16, 1, 0.3, 1)';
        const button = buttonRefs.current[pos];
        if (button) {
          el.style.transform = `translate(${button.offsetLeft}px, ${button.offsetTop}px)`;
          el.style.width = `${button.offsetWidth}px`;
        }
        return;
      }
      const last = groups.length - 1;
      const p = Math.max(0, Math.min(last, pos));
      const i = Math.floor(p);
      const a = buttonRefs.current[i];
      const b = buttonRefs.current[Math.min(last, i + 1)] ?? a;
      if (!a || !b) return;
      const f = p - i;
      el.style.transition = 'none';
      el.style.transform = `translate(${a.offsetLeft + (b.offsetLeft - a.offsetLeft) * f}px, ${a.offsetTop}px)`;
      el.style.width = `${a.offsetWidth + (b.offsetWidth - a.offsetWidth) * f}px`;
    };
    tabDragListeners.add(follow);
    return () => { tabDragListeners.delete(follow); };
  }, [groups.length]);

  useLayoutEffect(() => {
    const measure = () => {
      const button = buttonRefs.current[index];
      if (!button) return;
      const next = { x: button.offsetLeft, y: button.offsetTop, width: button.offsetWidth, height: button.offsetHeight, ready: true };
      // Same rect, same state: a fresh object every pass would loop renders.
      setRect((prev) => (prev.ready && prev.x === next.x && prev.y === next.y && prev.width === next.width && prev.height === next.height ? prev : next));
    };
    measure();
    const row = rowRef.current;
    if (!row || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(row);
    return () => ro.disconnect();
  }, [index, groups, rearranging, iconTabs]);

  // Mouse wheel over the row: one notch, one tab.
  const wheelRef = useRef({ index, last: groups.length - 1, onTabChange });
  wheelRef.current = { index, last: groups.length - 1, onTabChange };
  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    let turned = 0;
    let at = 0;
    const onWheel = (event: WheelEvent) => {
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      if (event.ctrlKey || !delta) return;
      event.preventDefault();
      // The tail of a trackpad swipe belongs to the step it already made.
      if (event.timeStamp - at < 160) return;
      turned = Math.sign(turned) === Math.sign(delta) ? turned + delta * (event.deltaMode ? 30 : 1) : delta * (event.deltaMode ? 30 : 1);
      if (Math.abs(turned) < 40) return;
      const now = wheelRef.current;
      const next = Math.max(0, Math.min(now.last, now.index + Math.sign(turned)));
      turned = 0;
      at = event.timeStamp;
      if (next === now.index) return;
      setGlide(true);
      now.onTabChange(next);
    };
    row.addEventListener('wheel', onWheel, { passive: false });
    return () => row.removeEventListener('wheel', onWheel);
  }, []);

  return (
    <div
      ref={rowRef}
      role="tablist"
      data-menu-tabs
      data-active-group={groups[index]?.id}
      data-search-surface
      data-vaul-no-drag
      data-rearranging={rearranging ? 'true' : undefined}
      className={cn('relative flex min-w-0 flex-1 items-stretch rounded-xl border border-white/10 bg-white/5 p-[3px]', className)}
    >
      {/* While a word is held the glass waits; it lands on the lit word once the row settles. */}
      {beam ? (
        <div ref={indicatorRef} aria-hidden data-menu-tab-beam className={cn('pointer-events-none absolute left-0 top-0 z-20 transition-opacity duration-200', rearranging && 'opacity-0')} style={rect.ready ? { transform: `translate(${rect.x}px, ${rect.y}px)`, width: rect.width, height: rect.height, transition: glide ? 'transform 0.4s cubic-bezier(0.16, 1, 0.3, 1), width 0.4s cubic-bezier(0.16, 1, 0.3, 1)' : 'none' } : { opacity: 0 }}>
          {/* Same 2px line as the profile tabs' TabBeam, 1px above the row's bottom edge. */}
          <span className="absolute bottom-[-2px] left-[30%] h-[2px] w-[40%] min-w-4 rounded-full bg-current text-white shadow-[0_0_10px_var(--profile-tab-glow,currentColor),0_0_2px_var(--profile-tab-glow,currentColor)] [html[data-system-tone=light]_&]:[--profile-tab-glow:color-mix(in_srgb,currentColor_31%,transparent)]" />
        </div>
      ) : (
        <GlassIndicator ref={indicatorRef} rect={rect} borderRadius="9px" enableTransition={glide} className={cn('left-0 top-0 transition-opacity duration-200', rearranging && 'opacity-0')} />
      )}
      {shown.map((group) => {
        const i = groups.indexOf(group);
        const CategoryIcon = group.id === 'favorites' || group.id === 'riftn' ? null : categoryIcons[group.id];
        const movable = group.id !== 'favorites';
        const drag = movable ? itemProps(group.id) : null;
        const lifted = draggingId === group.id;
        return (
          <button
            key={group.id}
            {...drag}
            ref={(el) => { buttonRefs.current[i] = el; drag?.ref(el); }}
            type="button"
            role="tab"
            aria-selected={i === index}
            data-menu-tab={group.id}
            data-menu-drop-group={group.id}
            onClick={() => { setGlide(glideOnTabClick()); onTabChange(i); }}
            aria-label={group.id === 'favorites' ? t(group.labelKey, group.fallback) : undefined}
            className={cn(
              'relative z-[1] flex h-[34px] min-w-0 items-center justify-center whitespace-nowrap rounded-[9px] text-[13px] font-semibold transition-colors',
              // Favorites is a star, so six tabs still fit beside search on a phone.
              group.id === 'favorites' ? 'flex-none px-2.5' : iconTabs ? 'flex-auto flex-col px-0.5' : 'flex-auto px-1.5',
              i === index ? 'text-white' : 'text-zinc-400',
              rearranging && i === index && !lifted && 'bg-white/[0.08]',
              lifted && 'bg-white/[0.16] text-white shadow-[0_8px_20px_rgba(0,0,0,0.45)]',
            )}
          >
            {group.id === 'favorites'
              ? <Star aria-hidden="true" className="size-4" fill={i === index ? 'currentColor' : 'none'} strokeWidth={2} />
              : iconTabs ? (
                <>
                  {CategoryIcon ? (
                    <CategoryIcon aria-hidden="true" size={15} />
                  ) : (
                    <img
                      src="/brand/riftn-icon-white.png"
                      alt=""
                      width={20}
                      height={15}
                      className={cn('h-[15px] w-5 object-contain', i !== index && 'opacity-70')}
                    />
                  )}
                  <span className="max-w-full truncate text-[10px] leading-3">{t(group.labelKey, group.fallback)}</span>
                </>
              ) : t(group.labelKey, group.fallback)}
          </button>
        );
      })}
    </div>
  );
}
