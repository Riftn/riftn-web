/**
 * The newest chat line, kept small at the foot of the picture while the live
 * screen is cleared. One line, never a tap target: the tap under it still
 * brings the controls back. The app's LiveClearedLine draws the same thing.
 */
import { useTranslation } from 'react-i18next';
import { InlineEmoji } from '@/components/app/emoji/EmojiText';
import { stripBold } from '@/lib/bold-markup';

interface ClearedLineMessage {
  id: string;
  message_type?: string | null;
  content?: string | null;
}

/** The newest thing somebody said; joins and gifts are not chat. */
export function newestSpokenLine<T extends ClearedLineMessage>(messages: T[]): T | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].message_type !== 'system') return messages[i];
  }
  return null;
}

export function LiveClearedLine({ message, name, nameColor }: { message: ClearedLineMessage; name: string; nameColor: string }) {
  const { t } = useTranslation();
  const kind = message.message_type || 'text';
  const words = kind === 'gif' ? 'GIF' : stripBold(message.content || '').trim() || t('copy.d357175cfe89', { defaultValue: 'Media' });
  return (
    <p
      data-live-cleared-line
      data-keep-dark
      className="truncate text-[13px] leading-5 text-white animate-in fade-in duration-200 [text-shadow:0_1px_3px_rgb(0_0_0/0.85)]"
    >
      <span className="font-semibold" style={{ color: nameColor }}>{name}</span>{' '}
      <InlineEmoji value={words} />
    </p>
  );
}
