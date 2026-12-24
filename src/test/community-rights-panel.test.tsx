import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, render, renderHook, screen } from '@testing-library/react';
import { useMemberRoster } from '@/lib/use-member-roster';
import { MemberRightsPreview } from '@/components/app/communities/manage/MemberRightsPreview';

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
vi.mock('@/lib/supabase-wallet-client', () => ({ withWalletHeader: vi.fn() }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('@/i18n/copy', () => ({ translateCopy: (_key: string, opt: { defaultValue: string }) => opt.defaultValue }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: 'en' } }) }));

const props = {
  community: { id: 'alpha', default_permissions: { send_messages: true, pin_messages: false, add_members: true } } as never,
  member: { community_id: 'alpha', status: 'active', role: 'member', muted_until: '2999-01-01T00:00:00Z' } as never,
  canRestrict: true,
};

it('filters only the current roster and drops expired mutes without refetching', () => {
  vi.useFakeTimers();
  const member = { community_id: 'a', status: 'active', role: 'member', muted_until: new Date(Date.now() + 500).toISOString() };
  const staff = { ...member, role: 'admin', muted_until: null };
  const rows = [member, staff, { ...member, community_id: 'b' }, { ...member, status: 'pending' }];
  const hook = renderHook(() => useMemberRoster('a', rows));
  try {
    expect(hook.result.current.selected).toEqual([member, staff]);
    act(() => { hook.result.current.choose('staff'); });
    expect(hook.result.current.selected).toEqual([staff]);
    act(() => { hook.result.current.choose('members'); });
    expect(hook.result.current.selected).toEqual([member]);
    act(() => { hook.result.current.choose('muted'); });
    expect(hook.result.current.selected).toEqual([member]);
    act(() => { vi.advanceTimersByTime(501); });
    expect(hook.result.current.selected).toEqual([]);
    act(() => { hook.result.current.choose('all'); });
    expect(hook.result.current.selected).toEqual([member, staff]);
  } finally {
    hook.unmount();
    vi.useRealTimers();
  }
});
const admin = { community_id: 'alpha', status: 'active', role: 'admin', permissions: { send_messages: false, pin_messages: true } } as never;
afterEach(cleanup);

it('presents the real member permission result and source without editing controls', () => {
  const view = render(<MemberRightsPreview {...props} />);
  const toggle = screen.getByText('View permissions');
  expect(toggle.closest('details')?.open).toBe(false);
  toggle.click();
  expect(toggle.closest('details')?.open).toBe(true);
  expect(screen.getAllByRole('term')).toHaveLength(8);
  expect(screen.getAllByText('Active mute')).toHaveLength(3);
  expect(screen.getAllByText('Allowed')).toHaveLength(1);
  expect(screen.getAllByText('Denied')).toHaveLength(7);
  const channel = { id: 'alpha', kind: 'channel', default_permissions: { send_messages: true } } as never;
  const regular = { community_id: 'alpha', status: 'active', role: 'member' } as never;
  view.rerender(<MemberRightsPreview {...props} community={channel} member={regular} />);
  expect(screen.getByText(/Only owners and admins can post/)).toBeTruthy();
  expect(screen.getAllByText('Allowed')).toHaveLength(1);
  view.rerender(<MemberRightsPreview {...props} community={channel} member={admin} />);
  expect(screen.queryByText(/Only owners and admins can post/)).toBeNull();
  view.rerender(<MemberRightsPreview {...props} member={regular} />);
  expect(screen.queryByText(/Only owners and admins can post/)).toBeNull();
  expect(screen.queryByRole('checkbox')).toBeNull();
  view.rerender(<MemberRightsPreview {...props} member={admin} />);
  expect(screen.getAllByText('Admin setting')).toHaveLength(2);
  expect(screen.getAllByText('Allowed')).toHaveLength(2);
  expect(screen.queryByText('Active mute')).toBeNull();
  view.rerender(<MemberRightsPreview {...props} canRestrict={false} />);
  expect(view.container.childElementCount).toBe(0);
  view.rerender(<MemberRightsPreview {...props} community={{ id: 'beta' } as never} />);
  expect(view.container.childElementCount).toBe(0);
});
