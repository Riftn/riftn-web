import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import type { DeHubConversation } from '@/lib/api/dehub';

const source = vi.hoisted(() => ({ conversations: [] as DeHubConversation[], isAuthenticated: true, phone: false }));

vi.mock('@/contexts/AuthContext', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/contexts/AuthContext')>(), useAuth: () => ({ isAuthenticated: source.isAuthenticated, walletAddress: source.isAuthenticated ? 'me' : null }) }));
vi.mock('@/contexts/ThemeContext', () => ({ useAppTheme: () => ({ theme: 'immersive' }) }));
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
vi.mock('@/components/app/chat/PublicChat', () => ({
  PublicChat: ({ onBack }: { onBack: () => void }) => <button onClick={onBack}>Public room is open</button>,
}));
vi.mock('@/components/app/chat/SavedMessages', () => ({ SavedMessagesChip: () => null, SavedMessagesView: () => null }));
vi.mock('@/components/app/chat/NewConversationModal', () => ({ NewConversationModal: () => null }));
vi.mock('@/components/app/chat/NewMessageSelector', () => ({ NewMessageSelector: () => null }));
vi.mock('@/components/app/chat/NewMessageDrawer', () => ({ NewMessageDrawer: () => null }));
vi.mock('@/components/app/MobileBottomNav', () => ({ MobileBottomNav: () => null }));
vi.mock('@/components/app/page-kit/PageKit', () => ({
  PageIsland: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  IslandAction: () => null,
  usePhonePill: () => source.phone,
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

const at = (url: string) => <MemoryRouter initialEntries={[url]}><MessagesPage /></MemoryRouter>;

function CurrentSearch() {
  return <output>{useLocation().search}</output>;
}

describe('opening a chat from a notification link', () => {
  beforeEach(() => {
    source.isAuthenticated = true;
    source.phone = false;
    source.conversations = [{
      id: 'conversation-1', participants: [], unreadCount: 1,
      createdAt: '2026-10-08T10:00:00Z', updatedAt: '2026-10-08T10:00:00Z',
      otherUser: { address: 'peer', displayName: 'Aaron', username: 'aaron' },
      lastMessage: { id: 'message-1', conversationId: 'conversation-1', sender: { address: 'peer' }, type: 'text', content: 'Hello', createdAt: '2026-10-08T10:00:00Z' },
    }];
  });

  it('opens the chat named by ?conversation=', async () => {
    render(at('/app/messages?conversation=conversation-1'));
    expect(await screen.findByRole('button', { name: 'Back to messages' })).toBeInTheDocument();
  });

  it('stays on the list for a chat it does not have', () => {
    render(at('/app/messages?conversation=someone-else'));
    expect(screen.queryByRole('button', { name: 'Back to messages' })).toBeNull();
    expect(screen.getByRole('button', { name: /Aaron/ })).toBeInTheDocument();
  });

  it('keeps the Immersive list beside the open thread', async () => {
    source.isAuthenticated = false;
    const { container } = render(
      <MemoryRouter initialEntries={['/chat?chat=public']}>
        <MessagesPage fullscreen immersiveWindow />
        <CurrentSearch />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('button', { name: 'Public room is open' })).toBeInTheDocument();
    const list = container.querySelector('[data-im-inbox] > [data-fsc-list]');
    expect(list).not.toHaveAttribute('hidden');
    expect(container.querySelector('[data-im-inbox] > [data-fsc-chat][data-fsc-chat-open] [data-im-thread]')).not.toBeNull();
  });

  it('keeps a Public Chat deep link reloadable and can close it to the inbox', async () => {
    source.isAuthenticated = false;
    source.phone = true;
    render(
      <MemoryRouter initialEntries={['/chat?chat=public']}>
        <MessagesPage fullscreen />
        <CurrentSearch />
      </MemoryRouter>,
    );

    expect(await screen.findByText('?chat=public')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Public room is open' }));
    expect(screen.queryByRole('button', { name: 'Public room is open' })).toBeNull();
    expect(screen.queryByText('?chat=public')).toBeNull();
  });
});
