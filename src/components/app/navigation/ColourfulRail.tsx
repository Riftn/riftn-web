import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NAV_ITEMS } from '@/constants/app.constants';
import { useKidsModeLock } from '@/hooks/use-kids-mode';
import { canManageAgents } from '@/lib/agent-access';
import { useMenuFavorites } from '@/lib/menu-favorites';
import { useMenuGroupMoves } from '@/lib/menu-group-moves';
import { applyMenuGroupOrder, useMenuGroupOrder } from '@/lib/menu-group-order';
import { favoritesGroup, groupMenuItems } from './menu-groups';
import { filterNavItems } from './nav-search';
import { MenuTabs, MobileMenuLayout } from './MobileMenuLayout';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import { useChatInboxToggle } from '@/hooks/use-chat-inbox-dock';

interface ColourfulRailProps {
  walletAddress?: string | null;
  currentPath: string;
  notificationCount: number;
  messageCount: number;
  /** Signed in: show the chat window button in the group title. */
  showInbox?: boolean;
}

/**
 * The desktop side menu in the Colourful theme: the phone menu's group tabs
 * over that group's coloured tiles, so desktop matches the Colourful design.
 */
export default function ColourfulRail({ walletAddress, currentPath, notificationCount, messageCount, showInbox }: ColourfulRailProps) {
  const { t } = useTranslation();
  const inbox = useChatInboxToggle();
  const isKidsMode = useKidsModeLock();
  const items = useMemo(
    () => filterNavItems(NAV_ITEMS, '', t, canManageAgents(walletAddress as Parameters<typeof canManageAgents>[0])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, isKidsMode, walletAddress],
  );
  const moves = useMenuGroupMoves();
  const order = useMenuGroupOrder();
  const favorites = useMenuFavorites();
  const groups = useMemo(() => {
    const grouped = applyMenuGroupOrder(groupMenuItems(items, moves), order);
    return isKidsMode || grouped.length === 0 ? grouped : [favoritesGroup(items, favorites), ...grouped];
  }, [items, moves, order, favorites, isKidsMode]);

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
    <div data-cf-rail className="relative flex flex-col gap-2.5 pb-3">
      <MenuTabs groups={groups} activeTab={tab} onTabChange={setTab} className="flex-none" />
      {active && (
        <div data-cf-rail-title data-cf-group={active.id} className="relative">
          {t(active.labelKey, active.fallback)}
          {showInbox && (
            <button
              type="button"
              data-chat-inbox-toggle
              onClick={inbox.toggle}
              aria-label={t('nav.messages')}
              aria-pressed={inbox.open}
              className="absolute right-1 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full transition-colors hover:bg-white/15 aria-pressed:bg-white/20"
            >
              <ThemedIcon icon="messages" alt="" className="h-6 w-6 object-contain" />
              {messageCount > 0 && (
                <span data-unread-chip className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold leading-none text-white [text-shadow:none]">
                  {messageCount > 99 ? '99+' : messageCount}
                </span>
              )}
            </button>
          )}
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
  );
}
