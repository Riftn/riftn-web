/**
 * A Public Chat line forwarded into a DM: the writer, their words and first
 * photo, and a "From Public Chat" tag that opens the original line.
 */
import { useNavigate } from 'react-router-dom';
import { personName } from '@/lib/person-name';
import { initialOf } from '@/lib/person-name';
import { useTranslation } from 'react-i18next';
import MessageCircle from '@/components/ui/cut-icons/messages';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { buildAvatarUrl } from '@/lib/media-url';
import { renderChatTextWithLinks } from '@/components/app/TranslatableText';
import { publicChatMentionPath } from '@/lib/chat-message-link-core';
import type { PublicChatQuote } from '@/lib/api/dehub';

export function PublicChatQuoteCard({ quote, text }: { quote: PublicChatQuote; text: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const name = personName({ displayName: quote.authorName, username: quote.authorUsername });
  const avatar = buildAvatarUrl(quote.authorAddress, quote.authorAvatar || undefined);
  const path = publicChatMentionPath({ mentionContext: 'public_chat', chatMessageId: quote.liveMessageId, roomId: quote.room });
  const placeholder = text === 'Photo' || text === 'GIF';
  return (
    <div data-public-quote className="flex w-[min(280px,58vw)] max-w-full flex-col gap-2 text-left">
      <div className="flex items-center gap-2">
        <Avatar className="h-5 w-5 shrink-0">
          {avatar && <AvatarImage src={avatar} alt="" className="object-cover" />}
          <AvatarFallback className="bg-zinc-700 text-[10px] font-semibold text-white">{initialOf(name)}</AvatarFallback>
        </Avatar>
        <span className="min-w-0 truncate text-[13px] font-semibold text-white">{name}</span>
      </div>
      <div className="border-l-2 border-white/25 pl-2.5">
        {quote.mediaUrl && (
          <img src={quote.mediaUrl} alt="" loading="lazy" className="mb-1.5 max-h-48 w-full rounded-lg object-cover" />
        )}
        {text && !(placeholder && quote.mediaUrl) && (
          <p dir="auto" className="line-clamp-6 whitespace-pre-wrap break-words text-sm text-zinc-100">{renderChatTextWithLinks(text)}</p>
        )}
      </div>
      <button
        type="button"
        data-public-quote-open
        onClick={(e) => { e.stopPropagation(); if (path) navigate(path); }}
        className="inline-flex h-7 w-fit items-center gap-1.5 rounded-lg bg-white/[0.06] px-2 text-[12px] font-medium text-zinc-300 transition-colors [@media(hover:hover)]:hover:bg-white/[0.10] [@media(hover:hover)]:hover:text-white"
      >
        <MessageCircle className="h-3.5 w-3.5 shrink-0" />
        {t('publicQuote.from', 'From public chat')}
      </button>
    </div>
  );
}
