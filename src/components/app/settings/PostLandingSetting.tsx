/**
 * After you post (Settings → Appearance → Layout): how a new post of your own
 * lands at the top of the feed. Ghost slot unless you pick another; the four
 * styles and their motion live in lib/post-landing.
 */

import { useTranslation } from 'react-i18next';
import Send from '@/components/ui/cut-icons/send';

import { SettingsRow } from '@/components/app/settings/SettingsRow';
import { SettingDrawerSelect } from '@/components/app/settings/SettingDrawerSelect';
import {
  isPostLandingStyle,
  setPostLandingStyle,
  usePostLandingStyle,
} from '@/lib/post-landing';

export function PostLandingSetting() {
  const { t } = useTranslation();
  const style = usePostLandingStyle();
  const title = t('settings.postLanding', 'After you post');

  const options = [
    { value: 'ghost', label: t('settings.postLandingGhost', 'Ghost slot') },
    { value: 'morph', label: t('settings.postLandingMorph', 'Morph') },
    { value: 'pill', label: t('settings.postLandingPill', 'Pill to card') },
    { value: 'drop', label: t('settings.postLandingDrop', 'Drop in') },
  ];

  return (
    <SettingsRow
      as="label"
      icon={<Send />}
      anchor="post-landing"
      title={title}
      action={
        <SettingDrawerSelect
          value={style}
          onValueChange={(value) => { if (isPostLandingStyle(value)) setPostLandingStyle(value); }}
          title={title}
          options={options}
        />
      }
    />
  );
}
