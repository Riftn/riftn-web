import { useState } from 'react';
import { Bookmark, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { setSavedMessage, useSavedMessages } from '@/lib/api/dehub/saved-messages';

export function SavedMessages({ address, chats }: { address: string; chats: { id: string; name: string }[] }) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const list = useSavedMessages(address, open);
  const title = t('dm.savedMessages', { defaultValue: 'Saved messages' });
  const items = list.data?.pages.flatMap(page => page.items) ?? [];
  return <>
    {/* A chip in the chat tabs row; it opens a sheet, it never filters the list. */}
    <button type="button" role="tab" aria-selected={false} data-chat-tab="saved" onClick={() => setOpen(true)}>
      <Bookmark className="h-3.5 w-3.5" />
      <span className="whitespace-nowrap">{title}</span>
    </button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent>
      <DialogTitle>{title}</DialogTitle>
      <div className="max-h-[65vh] overflow-y-auto">
        {list.isLoading && t('common.loading', { defaultValue: 'Loading…' })}
        {list.isError && <button onClick={() => void list.refetch()}>{t('common.retry', { defaultValue: 'Retry' })}</button>}
        {list.isSuccess && !items.length && <p>{t('dm.noSavedMessages', { defaultValue: 'No saved messages yet' })}</p>}
        {Array.from(new Set(items.map(item => item.conversationId))).map(id =>
          <section key={id} className="mb-3">
            <h3 className="font-semibold">{chats.find(chat => chat.id === id)?.name || t('dm.conversation', { defaultValue: 'Conversation' })}</h3>
            {items.filter(item => item.conversationId === id).map(({ messageId }) =>
              <div key={messageId} className="flex items-center justify-between">
                <Link className="flex-1 py-2" onClick={() => setOpen(false)} to={`/app/messages?conversation=${id}&msg=${messageId}`}>
                  {new Date(parseInt(messageId.slice(0, 8), 16) * 1000).toLocaleString(i18n.language)}
                </Link>
                <button className="p-2" aria-label={t('common.remove', { defaultValue: 'Remove' })} onClick={async () => {
                  try { await setSavedMessage(id, messageId, false); await list.refetch(); }
                  catch { toast.error(t('dm.removeSaveFailed', { defaultValue: 'Could not remove saved message' })); }
                }}><Trash2 size={16}/></button>
              </div>)}
          </section>)}
        {list.hasNextPage && <button disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>{t('common.loadMore', { defaultValue: 'Load more' })}</button>}
      </div>
    </DialogContent></Dialog>
  </>;
}
