import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { CHAT_COLOUR_MODES, setChatColourMode, useChatColourMode, type ChatColourMode } from '@/lib/chat-people-colours';

export function useChatColourModeLabels(): Record<ChatColourMode, string> {
  const { t } = useTranslation();
  return { off: t('chatBubble.modeOff'), names: t('chatBubble.modeNames'), bubbles: t('chatBubble.modeBubbles') };
}

/** Off / Names / Bubbles: how people's colours show in Public Chat (styles/chat-people-colours.css). */
export function ChatColourModeSwitch({ label }: { label: string }) {
  const mode = useChatColourMode();
  const labels = useChatColourModeLabels();
  return (
    <div role="radiogroup" aria-label={label} data-colour-mode style={{ '--at': CHAT_COLOUR_MODES.indexOf(mode) } as CSSProperties}>
      <span aria-hidden data-colour-mode-key />
      {CHAT_COLOUR_MODES.map((id) => (
        <button key={id} type="button" role="radio" aria-checked={mode === id} data-colour-mode-option={id} onClick={() => setChatColourMode(id)}>
          {labels[id]}
        </button>
      ))}
    </div>
  );
}
