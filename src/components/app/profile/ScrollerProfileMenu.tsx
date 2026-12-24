import { useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Search, X } from 'lucide-react';
import ChevronRight from '@/components/ui/cut-icons/next';
import Menu from '@/components/ui/cut-icons/menu';
import { useTranslation } from 'react-i18next';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { useAuth } from '@/contexts/AuthContext';
import { OverlayContentPresent } from '@/hooks/use-overlay-lifetime';
import { openStageModal } from '@/contexts/StageContext';
import { NAV_ITEMS } from '@/constants/app.constants';
import { useKidsModeLock } from '@/hooks/use-kids-mode';
import { canManageAgents } from '@/lib/agent-access';
import { groupMenuItems } from '../navigation/menu-groups';
import { filterNavItems } from '../navigation/nav-search';
import { NAV_LABEL_KEYS } from '../navigation/SidebarNavItem';

export function ScrollerProfileMenu() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button type="button" aria-label={t('profileDrawer.profileMenu')}
          className="pointer-events-auto absolute right-2 top-1 z-10 grid size-12 place-items-center text-foreground data-[state=open]:invisible">
          <span data-on-media data-keep-dark className="grid size-9 place-items-center rounded-full bg-black/65 text-white">
            <Menu className="size-6" />
          </span>
        </button>
      </SheetTrigger>
      <OverlayContentPresent.Consumer>
        {present => present ? <DrawerRows close={() => setOpen(false)} /> : null}
      </OverlayContentPresent.Consumer>
    </Sheet>
  );
}

/** The same menu, opened by the logo on Home. */
export function ScrollerLogoMenu({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <OverlayContentPresent.Consumer>
        {present => present ? <DrawerRows close={() => onOpenChange(false)} /> : null}
      </OverlayContentPresent.Consumer>
    </Sheet>
  );
}

export function DrawerRows({ close, menu = false, children }: {
  close: () => void;
  /** Opened from the desktop menu: slides out beside it instead of from the right. */
  menu?: boolean;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  const start = useRef<{ x: number; y: number; dx: number; active: boolean } | null>(null);
  const release = (panel: HTMLElement, cancel = false) => {
    const drag = start.current;
    start.current = null;
    if (!drag?.dx) return;
    if (!cancel && drag.dx > Math.min(90, panel.clientWidth / 4)) {
      close();
      return;
    }
    panel.style.removeProperty('translate');
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches && typeof panel.animate === 'function') {
      panel.animate([{ translate: drag.dx + 'px' }, { translate: '0px' }], { duration: 180, easing: 'ease-out' });
    }
  };
  useKidsModeLock();
  const [query, setQuery] = useState('');
  const field = useRef<HTMLInputElement>(null);
  const searching = !!query.trim();
  const rows = filterNavItems(NAV_ITEMS, query, t, canManageAgents(walletAddress));
  const groups = groupMenuItems(rows.filter(item => item.label !== 'Wallet' && item.label !== 'Settings'));
  const sections = searching ? [{ id: 'results', title: '', items: rows }] : [
    { id: 'assets', title: t('settings.assets'), items: rows.filter(item => item.label === 'Wallet') },
    ...groups.map(group => ({
      id: group.id,
      title: group.id === 'main' ? t('profileDrawer.personalTools') : group.id === 'create' ? t('profileDrawer.creationTools') : t(group.labelKey, group.fallback),
      items: group.items,
    })),
  ];
  if (!searching) sections.splice(3, 0, { id: 'settings', title: '', items: rows.filter(item => item.label === 'Settings') });
  const row = 'flex min-h-12 w-full items-center gap-3 py-2 text-start text-base font-semibold leading-5 text-foreground hover:text-primary active:opacity-60';
  return (
    <SheetContent {...(menu ? { side: 'left', 'data-scroller-side': 'more' } : { side: "right" })} aria-describedby={undefined} data-scroller-drawer
      className="touch-pan-y data-[state=open]:!duration-[280ms] data-[state=closed]:!duration-[215ms] !ease-out !w-[85vw] !max-w-[420px] overflow-y-auto overscroll-contain !rounded-none !border-0 !bg-background px-6 pb-[calc(env(safe-area-inset-bottom)+24px)] pt-0 !shadow-none !backdrop-blur-none motion-reduce:!animate-none"
      // Opening the menu must not raise the keyboard.
      onOpenAutoFocus={e => { e.preventDefault(); (e.currentTarget as HTMLElement).focus(); }}
      onTouchStart={e => {
        const point = e.touches[0];
        start.current = e.touches.length === 1 ? { x: point.clientX, y: point.clientY, dx: 0, active: false } : null;
      }}
      onTouchMove={e => {
        const drag = start.current;
        if (!drag) return;
        if (e.touches.length !== 1) return release(e.currentTarget, true);
        const point = e.touches[0];
        const dx = point.clientX - drag.x;
        const dy = Math.abs(point.clientY - drag.y);
        if (!drag.active) {
          if (dy > 10 && dy > dx) return release(e.currentTarget, true);
          if (dx < Math.max(12, dy * 2)) return;
          drag.active = true;
          drag.x = point.clientX;
          return;
        }
        drag.dx = Math.max(0, dx);
        e.currentTarget.style.translate = drag.dx + 'px';
      }}
      onTouchCancel={e => release(e.currentTarget, true)}
      onTouchEnd={e => release(e.currentTarget)}>
      <SheetTitle className={menu ? undefined : 'sr-only'}>{menu ? t('scrollerMenu.more', { defaultValue: 'More' }) : t('profileDrawer.profileMenu')}</SheetTitle>
      <div className="sticky top-0 z-[1] -mx-6 bg-background px-6 pb-3 pt-[calc(env(safe-area-inset-top)+14px)]">
        <div className="relative">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input ref={field} type="text" enterKeyHint="search" autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false}
            value={query} onChange={e => setQuery(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur();
              if (e.key === 'Escape' && query) { e.preventDefault(); e.stopPropagation(); setQuery(''); }
            }}
            placeholder={t('sidebar.searchMenu')} aria-label={t('sidebar.searchMenu')} data-menu-search data-search-surface
            className="h-[42px] w-full rounded-lg border border-border bg-foreground/[0.06] pe-11 ps-10 text-base text-foreground caret-current outline-none placeholder:text-muted-foreground" />
          {query && (
            <button type="button" aria-label={t('sidebar.clearSearch')} onClick={() => { setQuery(''); field.current?.focus(); }}
              className="absolute inset-y-0 end-0 grid w-11 place-items-center text-muted-foreground active:opacity-60">
              <X className="size-4" />
            </button>
          )}
        </div>
      </div>
      {searching && !rows.length && <p role="status" className="py-3 text-sm text-muted-foreground">{t('sidebar.noMenuMatches')}</p>}
      <nav aria-label={t('profileDrawer.profileMenu')} className="divide-y divide-border">
        {sections.filter(section => section.items.length > 0).map(section => (
          <section key={section.id} className="pb-2 pt-4 first:pt-0">
            {section.title && <h2 className="mb-1 text-[13px] font-semibold text-muted-foreground">{section.title}</h2>}
            {section.items.map(item => {
              const body = <>
                <item.icon className="size-[21px] shrink-0" />
                <span className="min-w-0 flex-1">{item.label === 'Settings' ? t('profileDrawer.settingsPrivacy') : t(NAV_LABEL_KEYS[item.label] || item.label, item.label)}</span>
                <ChevronRight className="size-[17px] shrink-0 text-muted-foreground" />
              </>;
              if (item.external) return <a className={row} key={item.label} href={item.path} target="_blank" rel="noopener noreferrer" onClick={close}>{body}</a>;
              if (item.action) return <button className={row} type="button" key={item.label} onClick={() => {
                close();
                if (item.action === 'open-stages') openStageModal();
              }}>{body}</button>;
              return <Link className={row} key={item.label} to={item.path} onClick={close}>{body}</Link>;
            })}
          </section>
        ))}
      </nav>
      {!searching && children}
    </SheetContent>
  );
}
