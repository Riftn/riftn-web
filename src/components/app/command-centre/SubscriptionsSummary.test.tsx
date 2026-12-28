import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { subs, plans, refetch } = vi.hoisted(() => ({
  subs: { list: [] as { status: string }[], failed: false },
  plans: { list: [] as { id: string }[] },
  refetch: vi.fn(),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string, opts?: { defaultValue?: string }) => opts?.defaultValue ?? key }),
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: true, walletAddress: '0xabc' }) }));
vi.mock('@/hooks/use-subscriptions', () => ({
  useMySubscriptions: () => ({ subscriptions: subs.list, isLoading: false, isLoadingError: subs.failed, refetch }),
  useCreatorPlans: () => ({ plans: plans.list, isLoading: false }),
}));
vi.mock('@/hooks/use-token-prices', () => ({ useTokenPrices: () => ({ data: {} }) }));
vi.mock('@/lib/api/dehub', () => ({
  isLiveSubscription: (s: { status: string }) => s.status === 'active',
  monthlySpend: (list: unknown[]) => list.length * 5,
}));
vi.mock('@/components/app/page-kit/PageKit', () => ({
  PageSection: ({ title, children }: { title: string; children: React.ReactNode }) => <section aria-label={title}>{children}</section>,
}));
vi.mock('@/components/app/LoadFailed', () => ({
  LoadFailed: ({ onRetry }: { onRetry: () => void }) => <button onClick={onRetry}>Retry</button>,
}));

import { SubscriptionsSummary } from './SubscriptionsSummary';

describe('SubscriptionsSummary', () => {
  beforeEach(() => {
    subs.list = [];
    subs.failed = false;
    plans.list = [];
    refetch.mockClear();
  });

  it('shows nothing to someone who pays for nothing and sells nothing', () => {
    const { container } = render(<SubscriptionsSummary />);
    expect(container).toBeEmptyDOMElement();
  });

  it('lists only the lines that are not zero', () => {
    subs.list = [{ status: 'active' }, { status: 'active' }, { status: 'ended' }];
    render(<SubscriptionsSummary />);
    expect(screen.getByText('commandCentre.active').nextSibling).toHaveTextContent('2');
    expect(screen.getByText('commandCentre.estMonthlySpend').nextSibling).toHaveTextContent('10 USD');
    expect(screen.queryByText('Plans')).toBeNull();
  });

  it('says it could not load instead of showing nothing', () => {
    subs.failed = true;
    render(<SubscriptionsSummary />);
    fireEvent.click(screen.getByText('Retry'));
    expect(refetch).toHaveBeenCalled();
  });
});
