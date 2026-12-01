/**
 * Feed View row in the feed toggle menu (Home and Videos filters): Posts (full
 * posts, the default), List (big thumbnail with title, channel, views and date)
 * or Grid (small tiles). Sits with the other filter rows and looks like them.
 * The pick is kept per tab on this device and on the account (lib/feed-view-mode).
 */

import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { GalleryVerticalEnd, LayoutGrid, LayoutList } from 'lucide-react';
import { GlassFilterRow } from '@/components/app/feeds/GlassFilterRow';
import { useUserPreferences } from '@/contexts/UserPreferencesContext';
import {
  FEED_VIEW_PREF_KEY,
  readFeedViewModes,
  useFeedViewMode,
  writeFeedViewModes,
  type FeedViewMode,
  type FeedViewTab,
} from '@/lib/feed-view-mode';

export function FeedViewFilterRow({ tab }: { tab: FeedViewTab }) {
  const { t } = useTranslation();
  const mode = useFeedViewMode(tab);
  const prefs = useUserPreferences();

  const select = useCallback((next: string) => {
    if (next !== 'posts' && next !== 'list' && next !== 'grid') return;
    const modes = { ...readFeedViewModes(), [tab]: next as FeedViewMode };
    writeFeedViewModes(modes);
    prefs?.setPref(FEED_VIEW_PREF_KEY, modes);
  }, [tab, prefs]);

  const icon = 'h-3.5 w-3.5 flex-shrink-0';
  const items = [
    { key: 'posts', label: <span className="flex items-center gap-1.5"><GalleryVerticalEnd className={icon} strokeWidth={2} />{t('feedView.posts', 'Posts')}</span> },
    { key: 'list', label: <span className="flex items-center gap-1.5"><LayoutList className={icon} strokeWidth={2} />{t('feedView.list', 'List')}</span> },
    { key: 'grid', label: <span className="flex items-center gap-1.5"><LayoutGrid className={icon} strokeWidth={2} />{t('feedView.grid', 'Grid')}</span> },
  ];

  return (
    <div data-feed-view-filter={tab} className="flex flex-col gap-2">
      <span className="text-xs text-zinc-500 uppercase tracking-wider">{t('feedView.label', 'View')}</span>
      <div className="relative">
        <GlassFilterRow
          items={items}
          activeKey={mode}
          onSelect={select}
          borderRadius="0.75rem"
          buttonClassName="px-3 py-2 rounded-xl text-sm"
        />
      </div>
    </div>
  );
}
