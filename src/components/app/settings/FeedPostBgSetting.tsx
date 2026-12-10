import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import Images from '@/components/ui/cut-icons/images';
import { Switch } from '@/components/ui/switch';
import { SettingsRow } from '@/components/app/settings/SettingsRow';
import { feedPostBgEnabled, setFeedPostBgEnabled, subscribeFeedPostBg } from '@/lib/feed-post-bg-setting';

/** Show creators' text-post backgrounds in feeds, not only on their profile. Off by default. */
export function FeedPostBgSetting() {
  const { t } = useTranslation();
  const on = useSyncExternalStore(subscribeFeedPostBg, feedPostBgEnabled, () => false);

  return (
    <SettingsRow
      icon={<Images />}
      anchor="feed-post-backgrounds"
      title={t('feedPostBg.title', 'Post backgrounds in feeds')}
      description={t('feedPostBg.desc', 'Show the background a creator picked for their text posts on Home and other feeds, not just on their profile.')}
      action={(
        <Switch
          checked={on}
          onCheckedChange={setFeedPostBgEnabled}
          aria-label={t('feedPostBg.title', 'Post backgrounds in feeds')}
        />
      )}
    />
  );
}
