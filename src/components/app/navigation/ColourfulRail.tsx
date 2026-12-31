import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NAV_ITEMS } from '@/constants/app.constants';
import { useAppTheme } from '@/contexts/ThemeContext';
import { useKidsModeLock } from '@/hooks/use-kids-mode';
import { canManageAgents } from '@/lib/agent-access';
import { useMenuFavorites } from '@/lib/menu-favorites';
import { useMenuGroupMoves } from '@/lib/menu-group-moves';
import { applyMenuGroupOrder, useMenuGroupOrder } from '@/lib/menu-group-order';
import { DESKTOP_MENU_GROUPS, desktopMenuGroupOf, favoritesGroup, groupMenuItems, MenuHomeContext } from './menu-groups';
import { navItemId } from './nav-item-id';
import { isLineMenu } from './nav-icon-keys';
import { filterNavItems } from './nav-search';
import { MenuTabs, MobileMenuLayout } from './MobileMenuLayout';

interface ColourfulRailProps {
  walletAddress?: string | null;
  currentPath: string;
  notificationCount: number;
  messageCount: number;
  /** Rows the person unticked in Edit menu. */
  hidden?: readonly string[];
}

/**
 * The desktop side menu in Colourful and Minimal: the phone menu's group tabs
 * over that group's tiles.
 */
export default function ColourfulRail({ walletAddress, currentPath, notificationCount, messageCount, hidden }: ColourfulRailProps) {
  const { t } = useTranslation();
  const isKidsMode = useKidsModeLock();
  const items = useMemo(
    () => filterNavItems(NAV_ITEMS, '', t, canManageAgents(walletAddress as Parameters<typeof canManageAgents>[0]))
      .filter((item) => !hidden?.includes(navItemId(item))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, isKidsMode, walletAddress, hidden],
  );
  const { themeChoice } = useAppTheme();
  const moves = useMenuGroupMoves();
  const order = useMenuGroupOrder();
  const favorites = useMenuFavorites();
  const groups = useMemo(() => {
    // Minimal's side menu always had Home in it; the phone menu has it in the bottom bar.
    const home = isLineMenu(themeChoice) ? items.find((item) => item.path === '/app') : undefined;
    const grouped = applyMenuGroupOrder(groupMenuItems(items, moves, DESKTOP_MENU_GROUPS), order)
      .map((g) => (home && g.id === 'main' ? { ...g, items: [home, ...g.items] } : g));
    return isKidsMode || grouped.length === 0 ? grouped : [favoritesGroup(items, favorites), ...grouped];
  }, [items, moves, order, favorites, isKidsMode, themeChoice]);

  // Open on the group that holds the page you're on, else Main.
  const groupOfPath = useMemo(() => {
    const at = groups.findIndex((g) => g.id !== 'favorites' && g.items.some((item) => item.path === currentPath));
    if (at >= 0) return at;
    const main = groups.findIndex((g) => g.id === 'main');
    return main >= 0 ? main : 0;
  }, [groups, currentPath]);
  const [tab, setTab] = useState(groupOfPath);
  useEffect(() => { setTab(groupOfPath); }, [groupOfPath]);
  const active = groups[tab];

  return (
    <MenuHomeContext.Provider value={desktopMenuGroupOf}>
    <div data-cf-rail className="relative flex flex-col gap-2.5 pb-3">
      <MenuTabs groups={groups} activeTab={tab} onTabChange={setTab} className="flex-none" />
      {active && (
        <div data-cf-rail-title data-cf-group={active.id}>
          {t(active.labelKey, active.fallback)}
        </div>
      )}
      <MobileMenuLayout
        layout="tabs"
        groups={groups}
        flatItems={items}
        searching={false}
        activeTab={tab}
        onTabChange={setTab}
        currentPath={currentPath}
        notificationCount={notificationCount}
        messageCount={messageCount}
        onNavigate={() => {}}
      />
    </div>
    </MenuHomeContext.Provider>
  );
}
