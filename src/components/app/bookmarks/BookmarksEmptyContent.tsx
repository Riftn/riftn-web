import { useTranslation } from 'react-i18next';
import { AppState } from '@/components/app/AppState';
import type { ThemeIconKey } from '@/components/app/war/WarHudIcon';
import type { BookmarkType } from '@/hooks/use-bookmarks';

const tabConfig: Record<BookmarkType, { icon: ThemeIconKey; titleKey: string }> = {
  all: { icon: 'bookmarks', titleKey: 'bookmarks.noBookmarksYet' },
  liked: { icon: 'pinned', titleKey: 'bookmarks.noLikedYet' },
  history: { icon: 'stats', titleKey: 'bookmarks.noHistoryYet' },
  folders: { icon: 'bookmarks', titleKey: 'bookmarks.noBookmarksYet' },
  ppv: { icon: 'lock', titleKey: 'bookmarks.noPpvYet' },
  images: { icon: 'images', titleKey: 'bookmarks.noImagesYet' },
  videos: { icon: 'videos', titleKey: 'bookmarks.noVideosYet' },
  music: { icon: 'audio', titleKey: 'bookmarks.noMusicYet' },
  text: { icon: 'posts', titleKey: 'bookmarks.noTextYet' },
};

interface Props {
  activeTab: BookmarkType;
  searchQuery: string;
}

export function BookmarksEmptyContent({ activeTab, searchQuery }: Props) {
  const { t } = useTranslation();
  const config = tabConfig[activeTab] ?? tabConfig.all;

  return (
    <AppState
      icon={searchQuery ? 'search' : config.icon}
      title={searchQuery ? t('bookmarks.noMatchingBookmarks') : t(config.titleKey)}
      description={searchQuery ? t('bookmarks.noMatchSearch', { query: searchQuery }) : undefined}
      kind={searchQuery ? 'search-empty' : 'empty'}
      size="page"
    />
  );
}
