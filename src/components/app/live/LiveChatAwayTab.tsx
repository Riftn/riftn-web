import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import MessageSquare from '@/components/ui/cut-icons/messages';
import { formatCount } from '@/lib/format-count';

interface Line { id: string; message_type?: string | null }

/** Lines other people said after `last`, the newest line when the chat was put away. */
export function saidSince<T extends Line>(messages: T[], last: string | undefined, isMine: (line: T) => boolean): number {
  const from = messages.findIndex((m) => m.id === last) + 1;
  return messages.slice(from).filter((m) => m.message_type !== 'system' && !isMine(m)).length;
}

/** The live's chat is swiped away: a tab on the left edge brings it back, with what was said since. */
export function LiveChatAwayTab<T extends Line>({ messages, isMine, onOpen }: { messages: T[]; isMine: (line: T) => boolean; onOpen: () => void }) {
  const { t } = useTranslation();
  const last = useRef(messages[messages.length - 1]?.id);
  const said = saidSince(messages, last.current, isMine);
  const label = t('stages.showChat', 'Show chat');
  return (
    <button
      type="button"
      data-no-navigate
      data-live-chat-tab
      data-keep-dark=""
      aria-label={said ? `${label}, ${formatCount(said)}` : label}
      onClick={(e) => { e.stopPropagation(); onOpen(); }}
      className="absolute bottom-2 -left-3 z-10 flex h-11 items-center gap-1.5 rounded-r-[12px] bg-black/55 pl-4 pr-3 text-[13px] font-semibold tabular-nums text-white animate-in fade-in slide-in-from-left-4 duration-200 active:opacity-70"
    >
      <MessageSquare className="h-[18px] w-[18px]" aria-hidden="true" />
      {said > 0 && formatCount(said)}
    </button>
  );
}
