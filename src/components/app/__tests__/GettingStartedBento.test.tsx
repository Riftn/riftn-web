import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const navigate = vi.fn();
const onboarding = {
  loading: false, progress: {}, active: true, complete: false, shouldOffer: false,
  settled: 1, total: 8, percentage: 12,
  steps: { profile: { done: true, at: '2026-12-01T10:00:00Z' } },
  recordView: vi.fn(), markDone: vi.fn(), rate: vi.fn(), dismiss: vi.fn(),
};
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@/hooks/use-stable-navigate', () => ({ useStableNavigate: () => navigate }));
vi.mock('@/hooks/use-global-drop-zone', () => ({ useOptionalGlobalDropZone: () => null }));
vi.mock('@/contexts/OnboardingChecklistContext', () => ({ useOnboarding: () => onboarding }));

import { GettingStartedBento } from '../GettingStartedBento';
import { ONBOARDING_STEPS } from '@/lib/onboarding-steps';

describe('GettingStartedBento', () => {
  beforeEach(() => vi.clearAllMocks());

  it('opens a step from its row and ticks it off from its circle', () => {
    render(<GettingStartedBento />);
    const ticks = screen.getAllByRole('checkbox');
    expect(ticks).toHaveLength(ONBOARDING_STEPS.length);
    fireEvent.click(ticks[0]);
    fireEvent.click(ticks[1]);
    expect(onboarding.markDone.mock.calls).toEqual([['wallet']]);
    expect(navigate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('onboarding.steps.wallet.title'));
    expect(navigate).toHaveBeenCalledWith('/app/wallet');
  });

  it('explains only the next step and asks only about the last one finished', () => {
    render(<GettingStartedBento />);
    expect(screen.getAllByText(/\.body$/).map((node) => node.textContent)).toEqual(['onboarding.steps.wallet.body']);
    expect(screen.getAllByText('onboarding.rating.question')).toHaveLength(1);
  });
});
