/**
 * How reactions move when they land in a chat (Settings → Appearance). Fly in
 * is the default; Pop and Burst are the other looks, Off keeps them still.
 * Writes lib/chat-reaction-style.
 */
import { useTranslation } from 'react-i18next';
import { SmilePlus } from 'lucide-react';

import { SettingsRow } from '@/components/app/settings/SettingsRow';
import { SettingDrawerSelect } from '@/components/app/settings/SettingDrawerSelect';
import { isChatReactionStyle, setChatReactionStyle, useChatReactionStyle } from '@/lib/chat-reaction-style';

export function ChatReactionStyleSetting() {
  const { t } = useTranslation();
  const style = useChatReactionStyle();
  const title = t('settings.chatReactionStyle', 'Reactions in chat');

  return (
    <SettingsRow
      as="label"
      icon={<SmilePlus />}
      anchor="chat-reaction-style"
      title={title}
      action={
        <SettingDrawerSelect
          value={style}
          onValueChange={(value) => { if (isChatReactionStyle(value)) setChatReactionStyle(value); }}
          title={title}
          options={[
            { value: 'fly', label: t('settings.chatReactionFly', 'Fly in') },
            { value: 'pop', label: t('settings.chatReactionPop', 'Pop') },
            { value: 'burst', label: t('settings.chatReactionBurst', 'Burst') },
            { value: 'off', label: t('settings.chatReactionOff', 'Off') },
          ]}
        />
      }
    />
  );
}
