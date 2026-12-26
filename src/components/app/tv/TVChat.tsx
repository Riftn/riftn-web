/**
 * TV Chat
 * =======
 * Live chat under a playing TV channel. One room per channel.
 *
 * Rendering is RealtimeChatPanel — the same component the Stages room uses —
 * so a message looks identical wherever it is read. What is left here is the
 * channel-specific wiring: which hook owns the table, and the fact that a
 * click in here must not reach the card's play/pause handler.
 *
 * @module components/app/tv/TVChat
 */

import { useTranslation } from 'react-i18next';
import { useCallback } from 'react';
import { useTVChat } from '@/hooks/use-tv-chat';
import { RealtimeChatPanel, type ChatSenderProfile } from '@/components/app/chat/RealtimeChatPanel';

interface TVChatProps {
  channelId: string;
  /**
   * Subscribe only while the channel is actually on screen and playing.
   * /app/tv mounts up to 50 cards at once and never unmounts the page, so an
   * ungated panel would hold 50 realtime channels open for the whole session.
   */
  enabled?: boolean;
  /** Height of the message list, where the default card height does not fit. */
  listClassName?: string;
  className?: string;
}

export function TVChat({ channelId, enabled = true, listClassName = 'h-56', className }: TVChatProps) {
  const { t } = useTranslation();
  const {
    messages,
    isLoading,
    failed,
    refetch,
    sendMessage,
    editMessage,
    deleteMessage,
    addReaction,
    removeReaction,
  } = useTVChat(channelId, enabled);

  const handleSend = useCallback(
    (content: string, replyToId: string | undefined, profile: ChatSenderProfile) =>
      sendMessage(content, 'text', undefined, replyToId, profile),
    [sendMessage],
  );

  return (
    <RealtimeChatPanel
      messages={messages}
      isLoading={isLoading}
      onRetry={failed ? refetch : undefined}
      onSend={handleSend}
      onEdit={editMessage}
      onDelete={deleteMessage}
      onReact={addReaction}
      onRemoveReaction={removeReaction}
      title={t('tv.liveChat')}
      listClassName={listClassName}
      className={className}
      draftKey={channelId ? `tv:${channelId}` : null}
      // Playback controls sit right above this; a click in the chat must not
      // reach the card's play/pause handler.
      onClick={(e) => e.stopPropagation()}
    />
  );
}
