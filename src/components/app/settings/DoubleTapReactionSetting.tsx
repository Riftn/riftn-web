/**
 * Double tap reaction (Settings > Appearance): what a phone double tap on a
 * post sends. Holding still opens the full picker. Lives in
 * lib/double-tap-reaction.
 */

import { useTranslation } from 'react-i18next';
import ThumbsUp from '@/components/ui/cut-icons/like';

import { SettingsRow } from '@/components/app/settings/SettingsRow';
import { SettingDrawerSelect } from '@/components/app/settings/SettingDrawerSelect';
import { asReaction, POSITIVE_REACTION_LIST } from '@/lib/reactions';
import { setDoubleTapReaction, useDoubleTapReaction } from '@/lib/double-tap-reaction';

export function DoubleTapReactionSetting() {
  const { t } = useTranslation();
  const value = useDoubleTapReaction();
  const title = t('settings.doubleTapReaction');

  const options = POSITIVE_REACTION_LIST.map((r) => ({ value: r.key, label: r.label }));

  return (
    <SettingsRow
      icon={<ThumbsUp />}
      anchor="double-tap-reaction"
      title={title}
      description={t('settings.doubleTapReactionDesc')}
      action={
        <SettingDrawerSelect
          value={value}
          onValueChange={(next) => { const r = asReaction(next); if (r) setDoubleTapReaction(r); }}
          title={title}
          options={options}
        />
      }
    />
  );
}
