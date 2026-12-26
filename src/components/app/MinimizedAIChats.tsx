import { useTranslation as _useCopy } from 'react-i18next';
/**
 * Minimized Chats Component
 * =========================
 * Global floating buttons for minimized chat sessions — AI chats and docked
 * DMs share one rail, so the bottom-right corner never grows a second stack.
 * Persists across all tabs and routes, similar to radio mini player.
 */

import { motion, AnimatePresence } from 'framer-motion';
import { useMinimizedChats, type MinimizedChat } from '@/hooks/use-minimized-chats';
import { ASSISTANT_AVATAR as assistantAvatar } from '@/lib/assistant';
import { useOpenChatsCount } from '@/hooks/use-open-chats-registry';
import { CHAT_INBOX_DOCK_ID } from '@/hooks/use-chat-inbox-dock';
import { useDmUnreadCount } from '@/lib/dm-unread-store';
import { usePublicChatUnreadCount } from '@/hooks/use-public-chat-unread';

/** Matches the open chat window, so a pill parks just left of any open ones. */
const WINDOW_STEP = 380 + 12;

/**
 * A minimised direct message or the Messages window: a thin pill on the bottom
 * edge, where the window itself sat, rather than a square up the side.
 */
function DockPills({ chats, onRestore }: { chats: MinimizedChat[]; onRestore: (chat: MinimizedChat) => void }) {
  const open = useOpenChatsCount();
  const unread = useDmUnreadCount() + usePublicChatUnreadCount();
  if (chats.length === 0) return null;
  return (
    <div data-chat-dock-pills className="fixed bottom-4 z-50 flex flex-row-reverse items-end gap-2" style={{ right: 16 + open * WINDOW_STEP }}>
      <AnimatePresence>
        {chats.map((chat) => {
          const count = chat.id === CHAT_INBOX_DOCK_ID ? unread : 0;
          return (
            <motion.button
              key={chat.id}
              type="button"
              initial={{ y: 24, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 24, opacity: 0 }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              onClick={() => onRestore(chat)}
              /* Stays a dark glass chip on light themes too: light mode forces
                 white text into button spans, so a paper pill went blank. */
              data-keep-dark
              data-chat-dock-pill
              aria-label={chat.title}
              className="flex h-10 max-w-[240px] items-center gap-2 rounded-full border border-white/10 bg-black/60 py-1 pl-1.5 pr-3.5 text-white shadow-2xl backdrop-blur-[24px] backdrop-saturate-[180%] transition-colors hover:bg-black/80"
            >
              {chat.avatar && <img src={chat.avatar} alt="" className="h-7 w-7 shrink-0 rounded-avatar object-cover" />}
              <span className="min-w-0 truncate text-sm font-semibold">{chat.title}</span>
              {count > 0 && (
                <span data-count-badge className="flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-[6px] bg-white px-1.5 text-[10px] font-bold leading-none tabular-nums text-zinc-950">
                  {count > 99 ? '99+' : count}
                </span>
              )}
            </motion.button>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

interface MinimizedAIChatsProps {
  onRestore?: (chat: MinimizedChat) => void;
}

export function MinimizedAIChats({ onRestore }: MinimizedAIChatsProps) {
  const { t: _copy } = _useCopy();
  const { chats, removeChat } = useMinimizedChats();
  const restore = (chat: MinimizedChat) => { removeChat(chat.id); onRestore?.(chat); };
  const dockChats = chats.filter(chat => chat.type === 'dm');
  const aiChats = chats.filter(chat => chat.type !== 'dm');

  if (chats.length === 0) return null;

  return (
    <>
    <DockPills chats={dockChats} onRestore={restore} />
    {aiChats.length > 0 && <div className="fixed right-4 z-50 flex flex-col-reverse gap-2" style={{ bottom: '140px' }}>
      <AnimatePresence>
        {aiChats.map((chat, index) => (
          <motion.button
            key={chat.id}
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            transition={{ delay: index * 0.05 }}
            onClick={() => {
              removeChat(chat.id);
              onRestore?.(chat);
            }}
            className="w-12 h-12 rounded-xl bg-black/60 backdrop-blur-[24px] backdrop-saturate-[180%] border border-white/10 shadow-2xl flex items-center justify-center hover:bg-black/80 transition-colors relative group"
          >
            <img
              src={chat.avatar || assistantAvatar}
              alt=""
              className="w-8 h-8 object-cover rounded-avatar"
            />
            {/* Tooltip on hover */}
            <div data-glass-tooltip className="absolute right-14 px-2 py-1 rounded-lg text-xs whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none max-w-[150px] truncate">
              {chat.title || _copy("copy.4390ee6449c2", { defaultValue: "{{value1}} chat", value1: chat.type })}
            </div>
          </motion.button>
        ))}
      </AnimatePresence>
    </div>}
    </>
  );
}
