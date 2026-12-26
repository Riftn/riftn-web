/**
 * The full-bleed live viewer's action buttons, handed to the chat composer.
 *
 * Gift, share and the reaction thumb belong on the same row as the message
 * box — they are what you do to a broadcast, and a phone has one row at the
 * bottom of the screen. But the buttons and the box come from opposite ends of
 * the tree: the buttons are LiveStreamCard's (the gift drawer, the tip count
 * and the post's reaction state all live there) and the box is inside
 * LivePostChat, which the post page injects into LiveStreamCard as an opaque
 * `chatSlot` it cannot see into.
 *
 * Rather than drill the gift drawer and the vote cache up through
 * SinglePostPage and back down, the card publishes the finished node here and
 * the composer picks it up. One seam, named, instead of five props threaded
 * through a page that has no use for any of them.
 *
 * Empty everywhere else: the card renders no provider outside full-bleed, so
 * the chat in a desktop card reads null and draws its composer as it always
 * did.
 */
import { createContext, useContext } from 'react';

const LiveViewerActionsContext = createContext<React.ReactNode>(null);

export const LiveViewerActionsProvider = LiveViewerActionsContext.Provider;

/** The buttons to sit after the send button, or null outside full-bleed. */
export function useLiveViewerActions(): React.ReactNode {
  return useContext(LiveViewerActionsContext);
}

/** Only the side-by-side desktop room fills the discussion column. */
export const LiveWatchPanelContext = createContext(false);

/** One of two chats under its own tab: no title row, and the live's buttons sit beside the box. */
export const LiveTabChatContext = createContext(false);

/** Only saved streams in the full-bleed viewer need an inline chat toggle. */
export const ReplayChatOverlayContext = createContext(false);

/**
 * With the screen cleared, the newest chat line stays small at the foot of the
 * picture. The player hands over the element to draw it in, null otherwise.
 */
export const LiveClearedLineContext = createContext<HTMLElement | null>(null);

/** Clears the phone viewer's screen, for a hold and drag at the top of the chat. Null when there is nothing to clear. */
export const LiveClearScreenContext = createContext<(() => void) | null>(null);

/** The player sees broadcast endings before the post cache refreshes. */
export const LiveRoomOfflineContext = createContext<boolean | null>(null);

/**
 * Chat that flows over the picture (TikTok style) instead of sitting in a
 * panel. The desktop watch room provides it so the same chat node draws as
 * the overlay over the video; the room's chat button opens the panel.
 */
export type LiveChatFlow = Record<string, never>;
export const LiveChatFlowContext = createContext<LiveChatFlow | null>(null);
