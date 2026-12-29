import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import type { DeHubConversation } from '@/lib/api/dehub';

const source = vi.hoisted(() => ({ conversations: [] as DeHubConversation[] }));

vi.mock('@/contexts/AuthContext', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/contexts/AuthContext')>(), useAuth: () => ({ isAuthenticated: true, walletAddress: 'me' }) }));
vi.mock('@/contexts/ThemeContext', () => ({ useAppTheme: () => ({ theme: 'system' }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@/components/app/chat/SavedGifs', () => ({ useSaveGifAction: () => () => null, SavedGifsPanel: () => null }));
// Notes translate through the i18n stack this file mocks away; not under test here.
vi.mock('@/components/app/chat/note-translate', () => ({
  useNoteWords: (text?: string | null) => ({ shown: text ?? '', isTranslated: false, isLoading: false, offer: false, translate: () => {}, showOriginal: () => {} }),
}));
vi.mock('@/hooks/use-room-chat-summaries', () => ({
  useRoomChatSummaries: () => ({}),
  usePublicChatLastLine: () => null,
  useRoomChatReading: () => undefined,
}));
vi.mock('@/hooks/use-messages', () => ({
  useConversations: () => ({ conversations: source.conversations, isLoading: false, isError: false, refetch: vi.fn() }),
  useCreateConversation: () => ({}),
  useUserSearchForDM: () => ({}),
  useDeleteConversation: () => ({}),
}));
vi.mock('@/hooks/use-chat-prefs', () => ({ useChatPrefs: () => ({ byId: new Map(), update: vi.fn() }), useClearChatHistory: () => vi.fn(), isArchived: () => false, isMuted: () => false }));
vi.mock('@/hooks/use-chat-tabs', () => ({ useChatTabs: () => ({ tabs: [{ id: 'all', name: 'All', emoji: '', builtin: true, hidden: false, chats: [] }], state: { tabs: [], order: ['all'], hidden: [] }, canAdd: true, create: vi.fn(), update: vi.fn(), remove: vi.fn(), toggleChat: vi.fn(), addChats: vi.fn(), setHidden: vi.fn(), reorder: vi.fn() }) }));
vi.mock('@/hooks/use-public-chat-unread', () => ({ usePublicChatUnreadCount: () => 0, usePublicChatReading: vi.fn() }));
vi.mock('@/hooks/use-dm-realtime', () => ({ useDMRealtime: vi.fn() }));
vi.mock('@/hooks/use-draft', () => ({ useDraftText: () => '' }));
vi.mock('@/components/app/chat/SavedMessages', () => ({ SavedMessagesChip: () => null, SavedMessagesView: () => null }));
vi.mock('@/hooks/use-keyboard-open', () => ({ useKeyboardOpen: () => false, useVisualViewportBox: () => ({}) }));
vi.mock('@/lib/undoable-delete', () => ({ usePendingDeletes: () => new Set(), scheduleDelete: vi.fn(), undoDelete: vi.fn(), UNDO_WINDOW_MS: 5000 }));
vi.mock('@/lib/api/dehub', () => ({ getAccountInfo: vi.fn(), getMediaUrl: vi.fn() }));
vi.mock('@/lib/api/dehub/dm-socket', () => ({ emitSendMessage: vi.fn(), onConversationDeleted: () => () => undefined }));
vi.mock('@/lib/api/dehub/blocks', () => ({ blockUser: vi.fn() }));
vi.mock('@/lib/dm-e2ee/keys', () => ({ prepareOutgoing: vi.fn() }));
vi.mock('@/lib/media-url', () => ({ buildAvatarUrl: () => '', extractAvatarPath: () => '', storageImage: () => '' }));
vi.mock('@/components/app/chat/DirectMessageChat', () => ({
  DirectMessageChat: ({ onBack }: { onBack: () => void }) => <button onClick={onBack}>Back to messages</button>,
}));
vi.mock('@/components/app/chat/PublicChat', () => ({ PublicChat: () => null }));
vi.mock('@/components/app/chat/NewConversationModal', () => ({ NewConversationModal: () => null }));
vi.mock('@/components/app/chat/NewMessageSelector', () => ({ NewMessageSelector: () => null }));
vi.mock('@/components/app/chat/NewMessageDrawer', () => ({ NewMessageDrawer: () => null }));
vi.mock('@/components/app/page-kit/PageKit', () => ({
  PageIsland: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  IslandAction: () => null,
  usePhonePill: () => false,
}));
vi.mock('@/components/app/war/WarHudIcon', () => ({ BrandIcon: () => null }));
vi.mock('@/components/app/AppState', () => ({ AppState: () => null }));
vi.mock('@/components/app/DhbAmount', () => ({ DhbCoin: () => null }));
vi.mock('@/components/app/VerifiedBadge', () => ({ VerifiedBadge: () => null }));
vi.mock('@/components/app/BadgeIcon', () => ({ BadgeIcon: () => null }));
vi.mock('@/components/app/LiveRipple', () => ({ LiveRipple: ({ children }: { children: ReactNode }) => children }));
vi.mock('@/components/app/chat/OnlineDot', () => ({ OnlineDot: () => null }));
vi.mock('@/components/app/chat/NewGroupChannelSheet', () => ({ NewGroupChannelSheet: () => null }));
vi.mock('@/components/app/chat/GroupChatRow', () => ({ GroupChatRow: () => null }));
vi.mock('@/hooks/use-communities', () => ({ useUserCommunities: () => ({ data: [] }) }));
vi.mock('@/lib/community-kinds', () => ({ chatsFromMemberships: () => [] }));
vi.mock('@/components/app/AuthGate', () => ({ AuthGate: () => null }));
vi.mock('@/components/SEOHead', () => ({ SEOHead: () => null }));
vi.mock('@/components/ui/swipeable-row', () => ({ SwipeableRow: ({ children }: { children: ReactNode }) => <div>{children}</div> }));

import MessagesPage from '../MessagesPage';

const inbox = () => <MemoryRouter initialEntries={['/app/messages']}><MessagesPage /></MemoryRouter>;

function ChatLocation() {
  const { search, state } = useLocation();
  return <output>{search} share {state?.shareLiveTokenId ?? 'none'}</output>;
}

it('keeps the stream share when opening a Public Chat link', async () => {
  render(
    <MemoryRouter initialEntries={[{ pathname: '/app/messages', search: '?chat=public', state: { shareLiveTokenId: '42' } }]}>
      <MessagesPage />
      <ChatLocation />
    </MemoryRouter>,
  );

  expect(await screen.findByText('?chat=public share 42')).toBeInTheDocument();
});

describe('conversation unread state', () => {
  beforeEach(() => {
    source.conversations = [{
      id: 'conversation-1', participants: [], unreadCount: 2,
      createdAt: '2026-10-08T10:00:00Z', updatedAt: '2026-10-08T10:00:00Z',
      otherUser: { address: 'peer', displayName: 'Aaron', username: 'aaron' },
      lastMessage: { id: 'message-1', conversationId: 'conversation-1', sender: { address: 'peer' }, type: 'text', content: 'First message', createdAt: '2026-10-08T10:00:00Z' },
    }];
  });

  it('shows new unread messages after opening and leaving the same conversation', async () => {
    const view = render(inbox());
    const initialRow = screen.getByRole('button', { name: /Aaron/ });
    expect(initialRow.querySelector('[data-count-badge]')).toHaveTextContent('2');
    expect(screen.getByText('First message')).toHaveClass('text-white', 'font-bold');

    fireEvent.click(initialRow);
    // The chat marks the messages read in the shared query when it opens.
    source.conversations = source.conversations.map(conversation => ({ ...conversation, unreadCount: 0 }));
    fireEvent.click(await screen.findByRole('button', { name: 'Back to messages' }));
    await waitFor(() => expect(screen.getByText('First message')).toHaveClass('text-white', 'font-normal'));
    expect(screen.getByRole('button', { name: /Aaron/ }).querySelector('[data-count-badge]')).toBeNull();

    // A socket refetch supplies a newer incoming message without remounting the page.
    source.conversations = source.conversations.map(conversation => ({
      ...conversation, unreadCount: 1,
      lastMessage: { ...conversation.lastMessage!, id: 'message-2', content: 'New message after leaving', createdAt: '2026-10-08T10:01:00Z' },
    }));
    view.rerender(inbox());
    expect(screen.getByRole('button', { name: /Aaron/ }).querySelector('[data-count-badge]')).toHaveTextContent('1');
    expect(screen.getByText('New message after leaving')).toHaveClass('text-white', 'font-bold');
  });
});
