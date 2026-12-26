import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { RecentActionsTab } from '@/components/app/communities/manage/RecentActionsTab';

const state = vi.hoisted(() => ({ allowed: true }));
vi.mock('@/i18n/copy', () => ({ translateCopy: (_key: string, opt: { defaultValue: string }) => opt.defaultValue }));
vi.mock('@/hooks/use-community-admin', () => ({
  ADMIN_LOG_COPY: { kick_member: 'removed', delete_message: 'deleted', create_invite: 'invited' },
  useCommunityAbilities: () => ({ can: () => state.allowed }),
  useCommunityAdminLog: () => ({ data: mockRows, isLoading: false }),
}));
vi.mock('@/hooks/use-dehub-profile', () => ({ useDeHubProfile: ({ userId }: { userId: string }) => ({ data: { userId } }) }));
vi.mock('@/lib/person-name', () => ({ personName: ({ userId }: { userId: string }) => userId }));
vi.mock('@/components/app/person/PersonName', () => ({ PersonName: ({ address }: { address: string }) => address }));
vi.mock('@/components/app/AppState', () => ({ AppState: () => null }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ i18n: { language: 'en' }, t: (_key: string, opt: { defaultValue: string }) => opt.defaultValue }),
}));

const mockRows = [
  { id: '1', actor_wallet_address: 'Anna', target_wallet_address: 'Ben', action: 'kick_member', detail: {}, created_at: new Date().toISOString() },
  { id: '2', actor_wallet_address: 'Ben', target_wallet_address: 'Dee', action: 'delete_message', detail: { content: 'reserved' }, created_at: '2021-08-03T10:00:00Z' },
  { id: '3', actor_wallet_address: 'Cara', target_wallet_address: null, action: 'create_invite', detail: {}, created_at: new Date().toISOString() },
];

const panel = (id: string) => <RecentActionsTab community={{ id } as never} membership={null} />;

afterEach(() => {
  cleanup();
  state.allowed = true;
});

describe('Recent Actions', () => {
  it('combines participant, date, category and text filters and resets on community changes', () => {
    const view = render(panel('north'));
    fireEvent.click(screen.getAllByText('Ben')[0]);
    expect(screen.queryByText('Cara')).toBeNull();
    expect(screen.getByText('Dee')).toBeTruthy();
    fireEvent.click(screen.getByText('Today'));
    expect(screen.queryByText('Dee')).toBeNull();
    expect(screen.getByText('Anna')).toBeTruthy();
    fireEvent.click(screen.getByText('Clear filters'));
    fireEvent.click(screen.getByText('Messages'));
    expect(screen.queryByText('Anna')).toBeNull();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'deleted' } });
    expect(screen.getByText('Dee')).toBeTruthy();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'reserved' } });
    expect(screen.queryByText('Dee')).toBeNull();
    view.rerender(panel('south'));
    expect(screen.getByText('Cara')).toBeTruthy();
    expect(screen.getByText('Dee')).toBeTruthy();
  });

  it('does not expose cached rows or filters after permissions are revoked', () => {
    const view = render(panel('north'));
    state.allowed = false;
    view.rerender(panel('north'));
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(screen.queryByText('Anna')).toBeNull();
  });
});
