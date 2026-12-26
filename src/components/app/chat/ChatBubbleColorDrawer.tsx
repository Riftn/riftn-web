import { useEffect } from 'react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import {
  ALL_CHATS_BUBBLE,
  CHAT_BUBBLE_BASE,
  CHAT_BUBBLE_LIGHT,
  CHAT_BUBBLE_HEX,
  PUBLIC_CHAT_BUBBLE_ID,
  bubbleInk,
  setChatBubbleColor,
  useOwnChatBubbleColor,
  type ChatBubbleBase,
  type ChatBubbleColor,
} from '@/lib/chat-bubble-color';
import { loadMyChatColour, pickMyChatColour } from '@/lib/chat-colour-account';
import { ChatColourModeSwitch } from './ChatColourModeSwitch';

interface Props {
  chatId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Chat menu > Bubble colour: Default or one of six colours, each strong or light, for your own
 * bubbles in this chat. With ALL_CHATS_BUBBLE (Messages menu) it sets the
 * colour for every chat; a chat's own colour still wins. For Public Chat it is
 * also where you pick how everyone's colours show (lib/chat-people-colours).
 */
export function ChatBubbleColorDrawer({ chatId, open, onOpenChange }: Props) {
  const { t } = useTranslation();
  const all = chatId === ALL_CHATS_BUBBLE;
  const current = useOwnChatBubbleColor(chatId);
  const pub = chatId === PUBLIC_CHAT_BUBBLE_ID;
  const title = pub ? t('chatBubble.publicTitle') : all ? t('chatBubble.allTitle') : t('chatBubble.title');
  // Public Chat's colour is saved on the account: show what another device picked.
  useEffect(() => { if (pub && open) void loadMyChatColour(); }, [pub, open]);
  const choose = (color: ChatBubbleColor | null) => {
    if (pub) {
      // Stays open: the chat behind it changes as you pick.
      pickMyChatColour(color).catch(() => { toast.error(t('chatBubble.saveFailed')); });
      return;
    }
    setChatBubbleColor(chatId, color);
    onOpenChange(false);
  };
  const names: Record<ChatBubbleBase, string> = {
    violet: t('chatBubble.violet'),
    blue: t('chatBubble.blue'),
    teal: t('chatBubble.teal'),
    green: t('chatBubble.green'),
    pink: t('chatBubble.pink'),
    orange: t('chatBubble.orange'),
  };
  const options: Array<{ id: ChatBubbleColor | null; label: string }> = [
    { id: null, label: pub ? t('chatBubble.automatic') : all ? t('chatBubble.resetTheme') : t('chatBubble.default') },
    ...CHAT_BUBBLE_BASE.map((id) => ({ id, label: names[id] })),
  ];
  const light: typeof options = CHAT_BUBBLE_LIGHT.map((id) => ({ id, label: names[id.replace('-light', '') as ChatBubbleBase] }));
  const swatch = ({ id, label }: (typeof options)[number], shade?: string) => {
    const selected = current === id;
    const hex = id ? CHAT_BUBBLE_HEX[id] : null;
    return (
      <button
        key={id ?? 'default'}
        type="button"
        role="radio"
        aria-checked={selected}
        aria-label={shade ? `${label}, ${shade}` : label}
        data-bubble-swatch={id ?? 'default'}
        onClick={() => choose(id)}
        className="flex min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-xl px-1 py-2 text-xs text-white/80 [@media(hover:hover)]:hover:bg-white/[0.06]"
      >
        <span
          className="flex h-9 w-9 items-center justify-center rounded-full"
          style={hex
            ? { background: hex, color: bubbleInk(hex) }
            : { background: 'color-mix(in srgb, currentColor 8%, transparent)', boxShadow: 'inset 0 0 0 1px color-mix(in srgb, currentColor 30%, transparent)' }}
        >
          {selected && <Check className="h-4 w-4" aria-hidden />}
        </span>
        <span className="max-w-full truncate">{label}</span>
      </button>
    );
  };
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent column glass data-chat-bubble-color className="px-4 pb-6">
        <DrawerHeader className="px-0 pb-2">
          <DrawerTitle className="text-left text-lg text-white">{title}</DrawerTitle>
          <p className="text-left text-sm text-white/70">{pub ? t('chatBubble.publicHint') : all ? t('chatBubble.allHint') : t('chatBubble.onlyYou')}</p>
        </DrawerHeader>
        {pub && (
          <>
            <ChatColourModeSwitch label={title} />
            <h3 className="mt-5 text-[15px] font-semibold text-white">{t('chatBubble.yourColour')}</h3>
            <p className="mb-1.5 mt-0.5 text-sm text-white/70">{t('chatBubble.yourColourHint')}</p>
          </>
        )}
        <div role="radiogroup" aria-label={pub ? t('chatBubble.yourColour') : title}>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">{options.map((o) => swatch(o))}</div>
          <p className="mb-1 mt-3 text-sm text-white/70">{t('chatBubble.light', { defaultValue: 'Light' })}</p>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">{light.map((o) => swatch(o, t('chatBubble.light', { defaultValue: 'Light' })))}</div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
