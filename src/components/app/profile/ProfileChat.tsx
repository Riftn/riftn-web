import { MessageField } from '@/components/ui/growing-field';
import { useEffect, useRef } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { ArrowUp, Loader2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AssistantActionCard } from '@/components/app/assistant/AssistantActionCard';
import { assistantActionIds, withoutAssistantActionLinks } from '@/lib/assistant-action-links';
import { useProfileChat, type ProfileAsk } from './useProfileChat';

export default function ProfileChat({ ask, close }: { ask: ProfileAsk; close: () => void }) {
  const { t } = useTranslation();
  const chat = useProfileChat(ask);
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [chat.messages]);

  return (
    <Dialog.Root open modal={false} onOpenChange={open => { if (!open) close(); }}>
      <Dialog.Portal>
        <Dialog.Content aria-describedby={undefined} onInteractOutside={event => event.preventDefault()}
          className="fixed z-[10000] right-3 bottom-[max(1rem,env(safe-area-inset-bottom))] sm:bottom-6 sm:right-6 w-[min(25rem,calc(100vw-1.5rem))] h-[min(34rem,75dvh)] flex flex-col rounded-2xl border border-white/15 bg-zinc-950 text-white shadow-2xl outline-none">
          <header className="flex items-center justify-between px-4 py-3 border-b border-white/10">
            <Dialog.Title className="truncate text-sm font-semibold">{t('profileAskAi.row')} · {ask.handle}</Dialog.Title>
            <Dialog.Close className="p-2 rounded-full hover:bg-white/10" aria-label={t('common.close')}><X size={18} /></Dialog.Close>
          </header>
          <div ref={log} role="log" className="flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-4 p-4 text-sm">
            {chat.messages.map((turn, index) => turn.role === 'user'
              ? <p key={index} data-text-menu className="ml-auto w-fit max-w-[90%] rounded-2xl bg-white/10 px-3 py-2 break-words">{turn.content}</p>
              : <div key={index} data-text-menu="row" className="space-y-2 whitespace-pre-wrap break-words">
                  <span data-text-menu>{withoutAssistantActionLinks(turn.content)}</span>
                  {(turn.cards ?? assistantActionIds(turn.content)).map(id => <AssistantActionCard key={id} actionId={id} />)}
                </div>)}
            {chat.busy && <Loader2 className="animate-spin" size={18} />}
            {chat.retry && <button className="underline" onClick={chat.retry}>{t('assistantCards.failed')} {t('common.retry')}</button>}
          </div>
          <form className="flex gap-2 items-end p-3 border-t border-white/10" onSubmit={e => { e.preventDefault(); chat.submit(); }}>
            <MessageField className="flex-1 min-w-0 self-center bg-transparent px-2 text-base sm:text-sm outline-none" value={chat.draft} onValue={chat.setDraft} onSend={chat.submit}
              placeholder={t('profileAskAi.placeholder', { handle: ask.handle })} />
            <button className="rounded-full bg-white text-black p-2 disabled:opacity-40" disabled={chat.busy || !chat.draft.trim()} aria-label={t('profileAskAi.send')}><ArrowUp size={18} /></button>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
