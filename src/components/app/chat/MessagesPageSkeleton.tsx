import { useTranslation } from 'react-i18next';
import { ListChecks, SlidersHorizontal } from 'lucide-react';
import ArrowLeft from '@/components/ui/cut-icons/back';
import Search from '@/components/ui/cut-icons/search';
import Plus from '@/components/ui/cut-icons/add';
import Fullscreen from '@/components/ui/cut-icons/fullscreen';
import RefreshCw from '@/components/ui/cut-icons/refresh';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import { useIsTabletOrMobile } from '@/hooks/use-viewport-query';
import { useFeedSeparator } from '@/lib/feed-separator';
import { InboxRows } from './ChatLoading';
// The page's own list looks, so the placeholder is framed like the page
// before the page's code (which imports them too) has arrived.
import '@/styles/messages-cards.css';
import '@/styles/messages-phone-list.css';

/*
 * /app/messages while its code loads. It is the real page with no chats yet:
 * the same wrappers and data hooks as MessagesPage (so every theme frames it
 * the same), the real header with its title, buttons and search field, a row
 * of quiet tab bars, then the placeholder chat rows. When the page lands
 * only the bars and rows change; nothing moves.
 *
 * Keep the markup in step with MessagesPage (listColumn, deskTop) and
 * PhoneChatListTop (big). Kept static and light on purpose: it renders
 * before the page's own code has arrived.
 */

/** Same as PhoneChatListTop's TOOL square. */
const PHONE_TOOL = 'relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.08] text-zinc-300 [&>svg]:h-[18px] [&>svg]:w-[18px]';
const TAB_W = [20, 44, 52, 40];

function TabBars({ className }: { className: string }) {
  return (
    <div className={`flex h-8 shrink-0 items-center gap-1 overflow-hidden ${className}`}>
      {TAB_W.map((w, i) => (
        <span key={i} className="flex h-8 shrink-0 items-center px-3">
          <span className="theme-skeleton block h-3 rounded" style={{ width: w }} />
        </span>
      ))}
    </div>
  );
}

function PhoneTop() {
  const { t } = useTranslation();
  return (
    <div data-phone-chat-top data-phone-chat-big className="shrink-0 pt-1">
      <div className="flex h-12 items-center gap-1.5 pl-4 pr-3">
        <button type="button" tabIndex={-1} data-swipe-back className={PHONE_TOOL}><ArrowLeft /></button>
        <h1 data-phone-chat-title className="min-w-0 flex-1 truncate text-[30px] font-extrabold leading-none tracking-[-0.02em] text-white">
          {t('messages.title', { defaultValue: 'Messages' })}
        </h1>
        <div data-phone-chat-tools className="flex shrink-0 items-center gap-1.5">
          <button type="button" tabIndex={-1} data-phone-chat-tool="menu" className={PHONE_TOOL}><SlidersHorizontal strokeWidth={1.9} /></button>
          <button type="button" tabIndex={-1} data-phone-chat-tool="new" className={PHONE_TOOL}><Plus /></button>
        </div>
      </div>
      <div className="relative mx-4 mt-1.5 flex items-center">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
        <div data-search-surface data-phone-chat-search className="flex h-10 w-full items-center rounded-xl border-0 bg-white/[0.06] pl-10 pr-10 text-[16px] text-zinc-500">
          <span className="truncate">{t('messages.searchConversations')}</span>
        </div>
      </div>
      <div data-phone-chat-tabs className="mt-2">
        <TabBars className="pl-3 pr-1" />
      </div>
    </div>
  );
}

function DeskTop() {
  const { t } = useTranslation();
  return (
    <div data-feed-nav-outer data-kit-island-outer className="sticky top-11 lg:top-0 z-50 shrink-0">
      <div data-page-bento data-kit-island className="rounded-[22px] bg-zinc-900 px-3 pt-3 pb-2.5">
        <span data-nav-glass-backdrop aria-hidden="true" />
        <div className="flex min-h-9 items-center gap-2.5">
          <button type="button" tabIndex={-1} data-kit-square data-swipe-back className="-ml-0.5"><ArrowLeft className="h-[18px] w-[18px]" /></button>
          <span data-kit-island-icon className="flex h-8 w-8 shrink-0 items-center justify-center">
            <ThemedIcon icon="messages" alt="" className="h-8 w-8 object-contain" />
          </span>
          <div className="min-w-0 flex-1">
            <h1 data-kit-title className="truncate text-[17px] font-bold leading-tight text-white">{t('settings.chat', { defaultValue: 'Chat' })}</h1>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button type="button" tabIndex={-1} data-msg-cards-action data-msg-cards-select>
              <ListChecks />
              <span>{t('chatBulk.selectShort', { defaultValue: 'Select' })}</span>
            </button>
            <button type="button" tabIndex={-1} data-msg-cards-action><Plus /></button>
            <button type="button" tabIndex={-1} data-msg-cards-action><Fullscreen /></button>
          </div>
        </div>
        <div className="mt-2.5 space-y-2.5">
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <div data-search-surface data-msg-cards-search className="flex h-10 w-full items-center rounded-xl border-0 bg-white/[0.06] pl-10 pr-11 text-base text-zinc-500 md:text-sm">
              <span className="truncate">{t('messages.searchConversations')}</span>
            </div>
            <span className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-500">
              <RefreshCw className="h-4 w-4" />
            </span>
          </div>
          <TabBars className="px-0" />
        </div>
      </div>
    </div>
  );
}

export function MessagesPageSkeleton() {
  const phone = useIsTabletOrMobile();
  const plain = useFeedSeparator() === 'line';
  return (
    <div aria-hidden="true" data-messages-skeleton data-inbox-skeleton className="pointer-events-none h-[calc(100dvh_-_var(--app-top-bar))] overflow-hidden pt-1 lg:h-full lg:pb-3 lg:pt-2">
      <div className="h-full max-h-full lg:h-[calc(100dvh-32px)]">
        <div
          data-page-bento
          data-bento-flat
          data-msg-phone-b={phone ? '' : undefined}
          data-msg-cards=""
          data-msg-plain={plain ? '' : undefined}
          className="relative flex h-full w-full flex-col overflow-hidden"
        >
          {phone ? <PhoneTop /> : <DeskTop />}
          <div data-chat-list-scroll className="min-h-0 flex-1 overflow-hidden pt-3 pb-[76px] lg:pb-0">
            <div data-chat-list-body>
              <InboxRows count={9} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
