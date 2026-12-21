/**
 * Feed View row in the feed toggle menu (every feed tab's filters): Focused (full
 * posts, the default), Wide (the feed takes the whole width: big thumbnails
 * with title, channel, views and date) or Grid (small tiles). Sits with the
 * other filter rows and looks like them. One pick for every tab, kept on this
 * device and on the account (lib/feed-view-mode).
 */

import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { GalleryVerticalEnd, LayoutGrid, MoveHorizontal } from 'lucide-react';
import { GlassFilterRow } from '@/components/app/feeds/GlassFilterRow';
import { useUserPreferences } from '@/contexts/UserPreferencesContext';
import {
  FEED_VIEW_PREF_KEY,
  feedViewModesFor,
  useFeedViewMode,
  useImmersiveDesktop,
  useImmersiveTablet,
  writeFeedViewModes,
  type FeedViewMode,
} from '@/lib/feed-view-mode';

/** `tab` only names the menu it sits in; the pick is the same on every tab. */
export function FeedViewFilterRow({ tab }: { tab: string }) {
  const { t } = useTranslation();
  const mode = useFeedViewMode();
  const prefs = useUserPreferences();
  const tablet = useImmersiveTablet();
  const immersive = useImmersiveDesktop() ?? tablet;

  const select = useCallback((next: string) => {
    if (next !== 'posts' && next !== 'list' && next !== 'grid') return;
    if (immersive) return immersive.select(next);
    const modes = feedViewModesFor(next as FeedViewMode);
    writeFeedViewModes(modes);
    prefs?.setPref(FEED_VIEW_PREF_KEY, modes);
  }, [prefs, immersive]);

  const icon = 'h-3.5 w-3.5 flex-shrink-0';
  const items = [
    { key: 'posts', label: <span className="flex items-center gap-1.5"><GalleryVerticalEnd className={icon} strokeWidth={2} />{t('feedView.posts', 'Focused')}</span> },
    { key: 'list', label: <span className="flex items-center gap-1.5"><MoveHorizontal className={icon} strokeWidth={2} />{t('feedView.list', 'Wide')}</span> },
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
