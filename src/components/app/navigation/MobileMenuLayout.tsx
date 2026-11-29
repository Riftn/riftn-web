import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, useReducedMotion } from 'framer-motion';
import { Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useUserPreferences } from '@/contexts/UserPreferencesContext';
import { MENU_GROUP_MOVES_PREF_KEY, moveMenuTile } from '@/lib/menu-group-moves';
import { MENU_FAVORITES_PREF_KEY, toggleMenuFavorite, useMenuFavorites } from '@/lib/menu-favorites';
import { navItemId } from './nav-item-id';
import { NAV_LABEL_KEYS } from './SidebarNavItem';
import { cn } from '@/lib/utils';
import { GlassIndicator, glideOnTabClick } from '@/components/app/feeds/GlassIndicator';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import { useKidsModeLock } from '@/hooks/use-kids-mode';
import type { MenuLayout } from '@/lib/menu-layout';
import type { NavItem } from '@/types/app.types';
import { MenuReorderHint, MobileMenuGrid, menuIconKey } from './MobileMenuGrid';
import { defaultMenuGroupOf, MENU_GROUPS, type MenuGroup } from './menu-groups';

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

  if (searching || kidsMode || groups.length === 0) {
    return <MobileMenuGrid {...gridProps} items={flatItems} searching={searching} columns={layout === 'sections' ? 4 : 3} />;
  }

  const movePicker = <MenuShortcutPicker groups={groups} />;

  if (layout === 'sections') {
    return (
      <div data-menu-layout="sections">
        {groups.map((group, i) => (
          <section key={group.id} data-menu-group={group.id}>
            <h3 data-menu-drop-group={group.id} className={cn('mx-0.5 mb-2 flex items-baseline justify-between', i === 0 ? 'mt-0.5' : 'mt-4')}>
              <span className="text-[12.5px] font-extrabold uppercase tracking-[0.06em] text-zinc-200">{t(group.labelKey, group.fallback)}</span>
              <span className="text-[12px] text-zinc-500 tabular-nums">{group.items.length}</span>
            </h3>
            {group.id === 'favorites'
              ? favoritesPage(group, 4)
              : <MobileMenuGrid {...gridProps} items={group.items} columns={4} showHint={false} moveHint />}
          </section>
        ))}
        <MenuReorderHint />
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
        <MobileMenuGrid {...gridProps} items={main.items} columns={3} showHint={false} moveHint />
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
                    const key = menuIconKey(item);
                    return key
                      ? <ThemedIcon key={item.label} icon={key} alt="" className="h-[20px] w-[20px] object-contain" loading="lazy" decoding="async" />
                      : <span key={item.label} className="h-[20px] w-[20px]" />;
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
            initial={reduceMotion ? false : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
            className="mt-3 rounded-[18px] border border-white/[0.08] bg-white/[0.04] p-3"
          >
            <p className="mx-0.5 mb-2.5 text-[15px] font-extrabold text-zinc-100">{t(open.labelKey, open.fallback)}</p>
            {open.id === 'favorites'
              ? favoritesPage(open, 3)
              : <MobileMenuGrid {...gridProps} items={open.items} columns={3} showHint={false} moveHint />}
          </motion.div>
        )}
        <MenuReorderHint />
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
          : <MobileMenuGrid {...gridProps} items={group.items} columns={3} showHint={false} moveHint />
        )}
      />
      {movePicker}
    </>
  );
}

function MenuShortcutPicker({ groups }: { groups: MenuGroup[] }) {
  const { t } = useTranslation();
  const prefs = useUserPreferences();
  const [open, setOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const source = groups.find((group) => group.items.some((item) => navItemId(item) === selectedId));
  const selected = source?.items.find((item) => navItemId(item) === selectedId);
  const label = (item: NavItem) => t(NAV_LABEL_KEYS[item.label] || item.label, item.label);

  const move = (target: Exclude<MenuGroup['id'], 'favorites'>) => {
    if (!selected || !selectedId) return;
    const moves = moveMenuTile(selectedId, target, defaultMenuGroupOf(selected) ?? 'riftn');
    if (moves) prefs?.setPref(MENU_GROUP_MOVES_PREF_KEY, moves);
    setOpen(false);
    setSelectedId(null);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { setOpen(next); if (!next) setSelectedId(null); }}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="mx-auto mt-2 flex">{t('nav.moveShortcut')}</Button>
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
  );
}

/**
 * The Favorites tab: the starred pages in their own order (hold and drag to
 * rearrange), an Edit button that lists every page with a + to add or a tick
 * to take it off, and a hint while it's empty.
 */
function FavoritesPage({ group, groups, columns, gridProps }: {
  group: MenuGroup;
  groups: MenuGroup[];
  columns: 3 | 4;
  gridProps: { currentPath: string; notificationCount: number; messageCount?: number; onNavigate: () => void };
}) {
  const { t } = useTranslation();
  const prefs = useUserPreferences();
  const favoriteIds = useMenuFavorites();
  const [editing, setEditing] = useState(false);
  const label = (item: NavItem) => t(NAV_LABEL_KEYS[item.label] || item.label, item.label);
  const toggle = (id: string) => prefs?.setPref(MENU_FAVORITES_PREF_KEY, [...toggleMenuFavorite(id)]);
  const empty = group.items.length === 0;

  return (
    <div data-menu-favorites>
      {empty ? (
        <div data-menu-favorites-empty className="flex min-h-[200px] flex-col items-center justify-center gap-3 rounded-[18px] border border-dashed border-white/15 px-6 py-8 text-center">
          <ThemedIcon icon="pinned" alt="" className="h-12 w-12 object-contain" loading="lazy" decoding="async" />
          <p className="text-[15px] font-bold text-zinc-100">{t('nav.favoritesEmptyTitle', 'Add your favorites')}</p>
          <p className="text-[13px] leading-snug text-zinc-400">{t('nav.favoritesEmptyHint', 'Tap Edit and press + on the pages you use most, or hold any icon and drop it on the star.')}</p>
        </div>
      ) : (
        <MobileMenuGrid {...gridProps} items={group.items} columns={columns} showHint={false} favorites />
      )}
      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogTrigger asChild>
          <Button variant={empty ? 'default' : 'ghost'} size="sm" data-menu-favorites-edit className="mx-auto mt-3 flex">
            {t('nav.favoritesEdit', 'Edit favorites')}
          </Button>
        </DialogTrigger>
        <DialogContent aria-describedby={undefined} className="z-[112]" overlayClassName="z-[111]">
          <DialogTitle>{t('nav.favoritesEdit', 'Edit favorites')}</DialogTitle>
          <div className="grid max-h-[60dvh] gap-3 overflow-y-auto">
            {groups.filter((g) => g.id !== 'favorites').map((g) => (
              <div key={g.id} className="grid gap-1">
                <h3 className="text-sm font-semibold text-muted-foreground">{t(g.labelKey, g.fallback)}</h3>
                {g.items.map((item) => {
                  const id = navItemId(item);
                  const on = favoriteIds.includes(id);
                  const key = menuIconKey(item);
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={on}
                      data-menu-favorite-toggle={id}
                      onClick={() => toggle(id)}
                      className="flex items-center gap-3 rounded-lg px-2 py-2 text-left text-sm text-foreground transition-colors hover:bg-white/10"
                    >
                      {key
                        ? <ThemedIcon icon={key} alt="" className="h-7 w-7 shrink-0 object-contain" loading="lazy" decoding="async" />
                        : <item.icon className="h-6 w-6 shrink-0" />}
                      <span className="min-w-0 flex-1 truncate">{label(item)}</span>
                      <span
                        aria-hidden="true"
                        className={cn(
                          'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-base font-bold',
                          on ? 'bg-primary text-primary-foreground' : 'border border-white/20 text-foreground',
                        )}
                      >
                        {on ? '✓' : '+'}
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

function TabsPager({ groups, activeTab, onTabChange, reduceMotion, renderPage }: {
  groups: MenuGroup[];
  activeTab: number;
  onTabChange: (index: number) => void;
  reduceMotion: boolean;
  renderPage: (group: MenuGroup) => ReactNode;
}) {
  const index = Math.min(activeTab, groups.length - 1);
  const viewportRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number; t: number; lastX: number; axis: 'x' | 'y' | null; width: number } | null>(null);
  const last = groups.length - 1;

  const place = (pos: number, animate: boolean) => {
    const strip = stripRef.current;
    if (!strip) return;
    strip.style.transition = animate && !reduceMotion ? 'transform 0.32s cubic-bezier(0.16, 1, 0.3, 1)' : 'none';
    strip.style.transform = `translate3d(${-pos * 100}%, 0, 0)`;
  };
  // A tap on a tab word (or the end of a drag) settles on the new page.
  useLayoutEffect(() => {
    place(index, !!stripRef.current?.style.transform);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    if (!t || e.touches.length > 1) { touch.current = null; return; }
    touch.current = { x: t.clientX, y: t.clientY, t: e.timeStamp, lastX: t.clientX, axis: null, width: viewportRef.current?.offsetWidth || 1 };
  };
  const onTouchMove = (e: React.TouchEvent) => {
    const start = touch.current;
    const t = e.touches[0];
    if (!start || !t) return;
    // A held tile is being dragged (use-drag-reorder): leave it alone.
    if (viewportRef.current?.querySelector('[data-reorder-dragging="true"]')) { touch.current = null; return; }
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
    <div data-menu-layout="tabs">
      <div
        ref={viewportRef}
        data-menu-pager
        className="-mx-1 overflow-hidden px-1 [touch-action:pan-y]"
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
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
      <div className="mt-3.5 flex justify-center gap-1.5" aria-hidden>
        {groups.map((g, i) => (
          <span key={g.id} className={cn('h-1.5 rounded-full bg-zinc-400 transition-all', i === index ? 'w-[18px] opacity-90' : 'w-1.5 opacity-35')} />
        ))}
      </div>
      <MenuReorderHint />
    </div>
  );
}

/** Height of the longest group's three-a-row grid (104px tiles, 8px gaps). */
const tabsMinHeight = (groups: MenuGroup[]) => {
  const rows = Math.ceil(Math.max(...groups.map((g) => g.items.length)) / 3);
  return rows * 104 + Math.max(0, rows - 1) * 8;
};

interface MenuTabsProps {
  groups: MenuGroup[];
  activeTab: number;
  onTabChange: (index: number) => void;
  className?: string;
}

/**
 * The group words, in the sheet's header beside the search button. Same 12px
 * corners as the search field; the lit word wears the feed tabs' glass.
 */
export function MenuTabs({ groups, activeTab, onTabChange, className }: MenuTabsProps) {
  const { t } = useTranslation();
  const rowRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [rect, setRect] = useState({ x: 0, y: 0, width: 0, height: 0, ready: false });
  const [glide, setGlide] = useState(false);
  const index = Math.min(activeTab, groups.length - 1);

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
  }, [index, groups]);

  return (
    <div
      ref={rowRef}
      role="tablist"
      data-menu-tabs
      data-search-surface
      className={cn('relative flex min-w-0 flex-1 items-stretch rounded-xl border border-white/10 bg-white/5 p-[3px]', className)}
    >
      <GlassIndicator ref={indicatorRef} rect={rect} borderRadius="9px" enableTransition={glide} className="left-0 top-0" />
      {groups.map((group, i) => (
        <button
          key={group.id}
          ref={(el) => { buttonRefs.current[i] = el; }}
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
            group.id === 'favorites' ? 'flex-none px-2.5' : 'flex-auto px-1.5',
            i === index ? 'text-white' : 'text-zinc-400',
          )}
        >
          {group.id === 'favorites'
            ? <Star aria-hidden="true" className="size-4" fill={i === index ? 'currentColor' : 'none'} strokeWidth={2} />
            : t(group.labelKey, group.fallback)}
        </button>
      ))}
    </div>
  );
}
