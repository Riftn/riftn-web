import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { MoveVertical } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { SettingsRow } from '@/components/app/settings/SettingsRow';
import { useMediaQuery } from '@/hooks/use-media-query';
import { PAGE_SCROLL_BAR_QUERY, pageScrollBarOn, setPageScrollBar, subscribePageScrollBar } from '@/lib/page-scroll-bar';

/** Slim bar at the right edge of the page, to drag up and down. Computers only, off by default. */
export function PageScrollBarSetting() {
  const { t } = useTranslation();
  const on = useSyncExternalStore(subscribePageScrollBar, pageScrollBarOn, () => false);
  const hasMouse = useMediaQuery(PAGE_SCROLL_BAR_QUERY);
  if (!hasMouse) return null;

  const title = t('settings.pageScrollBar', 'Page scroll bar');
  return (
    <SettingsRow
      as="label"
      icon={<MoveVertical />}
      anchor="page-scroll-bar"
      title={title}
      action={<Switch checked={on} onCheckedChange={setPageScrollBar} aria-label={title} />}
    />
  );
}
