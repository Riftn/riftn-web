/**
 * Feed View switch
 * ================
 * The small "View" row at the top of Home and Videos: Posts (full posts, the
 * look the feed always had), List (big thumbnail with title, channel, views and
 * date under it) and Grid (small tiles three across). The pick is kept per tab
 * on this device and on the account (lib/feed-view-mode).
 */

import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { GalleryVerticalEnd, LayoutGrid, LayoutList } from 'lucide-react';
import { GlassFilterRow } from '@/components/app/feeds/GlassFilterRow';
import './feed-view.css';
import { useUserPreferences } from '@/contexts/UserPreferencesContext';
import {
  FEED_VIEW_PREF_KEY,
  readFeedViewModes,
  useFeedViewMode,
  writeFeedViewModes,
  type FeedViewMode,
  type FeedViewTab,
} from '@/lib/feed-view-mode';

/** The row's height, so the feed can hold its place before anything paints. */
export const FEED_VIEW_SWITCH_HEIGHT = 40;

export function FeedViewSwitch({ tab }: { tab: FeedViewTab }) {
  const { t } = useTranslation();
  const mode = useFeedViewMode(tab);
  const prefs = useUserPreferences();

  const select = useCallback((next: FeedViewMode) => {
    const modes = { ...readFeedViewModes(), [tab]: next };
    writeFeedViewModes(modes);
    prefs?.setPref(FEED_VIEW_PREF_KEY, modes);
  }, [tab, prefs]);

  const icon = 'h-3.5 w-3.5 flex-shrink-0';
  const items: { key: FeedViewMode; label: React.ReactNode }[] = [
    { key: 'posts', label: <span className="flex items-center gap-1.5"><GalleryVerticalEnd className={icon} strokeWidth={2} />{t('feedView.posts', 'Posts')}</span> },
    { key: 'list', label: <span className="flex items-center gap-1.5"><LayoutList className={icon} strokeWidth={2} />{t('feedView.list', 'List')}</span> },
    { key: 'grid', label: <span className="flex items-center gap-1.5"><LayoutGrid className={icon} strokeWidth={2} />{t('feedView.grid', 'Grid')}</span> },
  ];

  return (
    <div
      data-feed-view-switch={tab}
      role="group"
      aria-label={t('feedView.label', 'View')}
      className="flex items-center justify-between gap-2 pl-1"
      style={{ height: FEED_VIEW_SWITCH_HEIGHT }}
    >
      <span data-feed-view-label className="text-[13px] font-medium text-zinc-400">{t('feedView.label', 'View')}</span>
      <GlassFilterRow
        items={items}
        activeKey={mode}
        onSelect={select}
        className="min-w-0"
        borderRadius="0.5rem"
        buttonClassName="rounded-lg px-2.5 py-1.5"
      />
    </div>
  );
}
