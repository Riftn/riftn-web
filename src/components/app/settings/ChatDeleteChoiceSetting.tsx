/**
 * What happens when you delete a chat message (Settings → Appearance). "Ask
 * every time" shows the pop-up; the others are what "Remember my choice" in
 * that pop-up saves. Both write lib/chat-delete-choice.
 */
import { useTranslation } from 'react-i18next';
import { Trash2 } from 'lucide-react';

import { SettingsRow } from '@/components/app/settings/SettingsRow';
import { SettingDrawerSelect } from '@/components/app/settings/SettingDrawerSelect';
import { isChatDeleteChoice, setChatDeleteChoice, useChatDeleteChoice } from '@/lib/chat-delete-choice';

export function ChatDeleteChoiceSetting() {
  const { t } = useTranslation();
  const choice = useChatDeleteChoice();
  const title = t('settings.chatDeleteChoice', 'When you delete a message');

  return (
    <SettingsRow
      as="label"
      icon={<Trash2 />}
      anchor="chat-delete-choice"
      title={title}
      action={
        <SettingDrawerSelect
          value={choice}
          onValueChange={(value) => { if (isChatDeleteChoice(value)) setChatDeleteChoice(value); }}
          title={title}
          options={[
            { value: 'ask', label: t('settings.chatDeleteAsk', 'Ask every time') },
            { value: 'me', label: t('settings.chatDeleteMe', 'Delete for me') },
            { value: 'everyone', label: t('settings.chatDeleteEveryone', 'Delete for everyone'), description: t('settings.chatDeleteEveryoneDesc', 'When you can. Someone else’s message in a group still goes for you only') },
          ]}
        />
      }
    />
  );
}
