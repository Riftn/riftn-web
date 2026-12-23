import { formatMessageTime } from '@/i18n/date-locale';
import { useTranslation as _useCopy } from 'react-i18next';
/**
 * AssistantReplyCard
 * ==================
 * How an @assistant reply is rendered in chat. The reply itself is a real
 * message posted by the API under the assistant account, so it arrives over the
 * socket like any other — this only changes how it looks, and everyone in the
 * room sees the same thing.
 * Visual layout MUST match ChatMessage exactly (spacing, avatar size, timestamp format)
 * so it sits inline naturally with surrounding messages.
 */
import { useRef } from "react";
import { CornerDownRight } from "lucide-react";
import Reply from "@/components/ui/cut-icons/reply";
import { useSwipeReply } from '@/hooks/use-swipe-reply';
import { dblClickReply } from '@/lib/dblclick-reply';
import Sparkles from "@/components/ui/cut-icons/assistant";

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { renderTextWithLinks, useTranslation as useTextTranslation } from '../TranslatableText';
import { Link } from 'react-router-dom';
import { ASSISTANT_AVATAR as assistantAvatar, ASSISTANT_USERNAME } from '@/lib/assistant';
import { BadgeIcon } from '@/components/app/BadgeIcon';
import { ASSISTANT_PROFILE_PATH } from '@/lib/profile-path';

interface AssistantReplyCardProps {
  rowId: string;
  content: string;
  timestamp: Date;
  replyToName?: string;
  onReplyPress?: () => void;
  /** Quote this reply in the composer, same as a member's line. */
  onReply?: () => void;
}


const formatDate = (date: Date) => {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yy = String(date.getFullYear()).slice(-2);
  return `${dd}/${mm}/${yy}`;
};

export function AssistantReplyCard({ rowId, content, timestamp, replyToName, onReplyPress, onReply }: AssistantReplyCardProps) {
  const { t: _copy } = _useCopy();
  const translation = useTextTranslation(content, 'chat');
  const rowRef = useRef<HTMLDivElement>(null);
  useSwipeReply(rowRef, onReply);
  const ReplyTag = onReplyPress ? 'button' : 'div';
  return (
    <div
      ref={rowRef}
      id={rowId}
      data-assistant-row
      className="relative flex gap-3 py-2 px-4 hover:bg-zinc-800/30 transition-colors group"
      onDoubleClick={(e) => dblClickReply(e, onReply)}
    >
      {onReply && (
        <button
          type="button"
          data-assistant-reply
          onClick={onReply}
          aria-label={_copy('copy.c253f451bdd5', { defaultValue: 'Reply' })}
          title={_copy('copy.c253f451bdd5', { defaultValue: 'Reply' })}
          className="absolute right-3 top-1.5 hidden h-7 w-7 items-center justify-center rounded-lg bg-zinc-900/90 text-zinc-300 opacity-0 transition-opacity hover:text-white focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:hover)_and_(pointer:fine)]:inline-flex [&_svg]:h-4 [&_svg]:w-4"
        >
          <Reply />
        </button>
      )}
      <Link to={ASSISTANT_PROFILE_PATH} className="flex-shrink-0" aria-label={_copy("copy.a39a7ffad4a3", { defaultValue: "assistant" })}>
        <Avatar className="w-8 h-8">
          <AvatarImage src={assistantAvatar} alt={_copy("copy.a39a7ffad4a3", { defaultValue: "assistant" })} />
          <AvatarFallback className="bg-primary/20 text-primary">
            <Sparkles className="w-4 h-4" />
          </AvatarFallback>
        </Avatar>
      </Link>

      <div className="flex-1 min-w-0">
        {replyToName && (
          <ReplyTag
            type={onReplyPress ? 'button' : undefined}
            onClick={onReplyPress}
            className="flex items-center gap-1.5 text-[11px] text-zinc-500 mb-0.5"
          >
            <CornerDownRight className="w-3 h-3" />
            <span className="font-medium">{replyToName}</span>
          </ReplyTag>
        )}

        <div className="flex items-baseline gap-2">
          <span className="inline-flex min-w-0 items-baseline gap-1 text-sm">
            <Link to={ASSISTANT_PROFILE_PATH} className="font-semibold text-white truncate hover:underline">{_copy("copy.a39a7ffad4a3", { defaultValue: "assistant" })}</Link>
            <BadgeIcon username={ASSISTANT_USERNAME} className="w-[1em] h-[1em]" />
          </span>
          <span className="text-[10px] uppercase tracking-wide px-1.5 py-px rounded bg-primary/20 text-primary border border-primary/30">
            {_copy("copy.11fb682be0a0", { defaultValue: "AI" })}
          </span>
        </div>

        <div>
          <p className="text-zinc-300 text-sm break-words whitespace-pre-wrap">
            {renderTextWithLinks(translation.isTranslated ? translation.translatedText : content)}
          </p>
          <div className="flex items-center gap-1.5 mt-0.5">
            <span className="text-zinc-500 text-[10px] whitespace-nowrap">
              {formatDate(timestamp)} {formatMessageTime(timestamp)}
            </span>
            {!translation.isTooShort && content.trim() && (translation.isTranslated || !translation.inReaderLanguage) && (
              <button type="button" disabled={translation.isLoading}
                className="text-[11px] font-medium text-zinc-400 hover:text-white"
                onClick={translation.isTranslated ? translation.handleShowOriginal : () => void translation.handleTranslate()}>
                {translation.isTranslated ? _copy('common.showOriginal') : _copy('chatHold.translate', { defaultValue: 'Translate' })}
              </button>
            )}
            {translation.error && <span role="status" className="text-[11px] text-zinc-400">{translation.error}</span>}
          </div>
        </div>
      </div>
    </div>
  );
}
