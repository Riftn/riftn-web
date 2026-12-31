/**
 * Settings → Appearance: your own lines in Public Chat on a bubble, like
 * private chats (lib/chat-own-bubble, styles/chat-own-bubble.css).
 */

import { ChevronDown, Palette } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import MessagesIcon from '@/components/ui/cut-icons/messages';

import { useChatColourModeLabels } from '@/components/app/chat/ChatColourModeSwitch';
import { SETTINGS_CONTROL_CLASS, SettingsRow } from '@/components/app/settings/SettingsRow';
import { Switch } from '@/components/ui/switch';
import { ALL_CHATS_BUBBLE, CHAT_BUBBLE_HEX, PUBLIC_CHAT_BUBBLE_ID, openBubblePicker, useOwnChatBubbleColor } from '@/lib/chat-bubble-color';
import { setChatOwnBubble, useChatOwnBubble } from '@/lib/chat-own-bubble';
import { useChatColourMode } from '@/lib/chat-people-colours';
import { setMessagesPills, useMessagesPills } from '@/lib/messages-pills';
import { cn } from '@/lib/utils';

/** Settings → Appearance: people's colours in Public Chat, and your own (the sheet the chat's menu opens too). */
export function ChatPeopleColoursSetting() {
  const { t } = useTranslation();
  const labels = useChatColourModeLabels();
  const mode = useChatColourMode();
  const title = t('chatBubble.publicTitle');
  return (
    <SettingsRow
      icon={<Palette />}
      anchor="chat-people-colours"
      title={title}
      action={
        <button type="button" className={cn(SETTINGS_CONTROL_CLASS, 'inline-flex min-w-[104px] items-center justify-between gap-1.5')} aria-label={`${title}: ${labels[mode]}`} aria-haspopup="dialog" onClick={() => openBubblePicker(PUBLIC_CHAT_BUBBLE_ID)}>
          <span className="truncate">{labels[mode]}</span>
          <ChevronDown className="h-4 w-4 shrink-0 opacity-70" aria-hidden />
        </button>
      }
    />
  );
}

/** Settings → Messages: your bubble colour in every private chat (the Messages menu opens the same sheet). */
export function AllChatsBubbleSetting() {
  const { t } = useTranslation();
  const color = useOwnChatBubbleColor(ALL_CHATS_BUBBLE);
  const title = t('chatBubble.allTitle');
  return (
    <SettingsRow
      icon={<Palette />}
      anchor="chat-bubble-colour"
      title={title}
      action={
        <button type="button" className={cn(SETTINGS_CONTROL_CLASS, 'inline-flex min-w-[72px] items-center justify-between gap-1.5')} aria-label={title} aria-haspopup="dialog" onClick={() => openBubblePicker(ALL_CHATS_BUBBLE)}>
          {color
            ? <span data-bubble-swatch={color} className="h-5 w-5 shrink-0 rounded-full" style={{ background: CHAT_BUBBLE_HEX[color] }} aria-hidden />
            : <span className="truncate">{t('chatBubble.resetTheme')}</span>}
          <ChevronDown className="h-4 w-4 shrink-0 opacity-70" aria-hidden />
        </button>
      }
    />
  );
}

export function ChatOwnBubbleSetting() {
  const { t } = useTranslation();
  const on = useChatOwnBubble();
  return (
    <SettingsRow
      as="label"
      className="cursor-pointer"
      icon={<MessagesIcon />}
      anchor="chat-own-bubble"
      title={t('settings.chatOwnBubble', 'Bubbles for my messages in Public Chat')}
      action={<Switch checked={on} onCheckedChange={setChatOwnBubble} />}
    />
  );
}

/** Settings → Appearance: Messages tabs as filled pills (lib/messages-pills). */
export function MessagesPillsSetting() {
  const { t } = useTranslation();
  const on = useMessagesPills();
  return (
    <SettingsRow
      as="label"
      className="cursor-pointer"
      icon={<MessagesIcon />}
      anchor="messages-pills"
      title={t('settings.messagesPills', 'Pill tabs in Messages')}
      action={<Switch checked={on} onCheckedChange={setMessagesPills} />}
    />
  );
}
