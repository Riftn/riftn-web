import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { MatureAgeSheet } from '@/components/app/MatureAgeSheet';
import { ageOn, birthFromDraft, birthFromIso, birthToIso } from '@/lib/birth-date';

const mocks = vi.hoisted(() => ({
  saved: undefined as unknown,
  standing: undefined as { status: string } | undefined,
  push: vi.fn().mockResolvedValue(undefined),
  turnOn: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('@/hooks/use-mobile', () => ({ useIsMobile: () => false }));
vi.mock('@/components/app/age-check/AgeCheckSteps', () => ({ default: ({ onPassed }: { onPassed: () => void }) => <button onClick={onPassed}>face ok</button> }));
vi.mock('@/hooks/use-age-check-status', () => ({ useAgeCheckStatus: () => ({ data: mocks.standing, refetch: async () => ({}) }) }));
vi.mock('@/hooks/use-mature-content', async (original) => ({
  needsAgeCheck: (await original<typeof import('@/hooks/use-mature-content')>()).needsAgeCheck,
  useMatureContent: () => ({ turnOnMatureContent: mocks.turnOn, isSaving: false }),
}));
vi.mock('@/contexts/UserPreferencesContext', async () => {
  const { useEffect } = await import('react');
  return {
    useSyncedPreference: (_key: string, _value: unknown, apply: (value: unknown) => void) => {
      // eslint-disable-next-line react-hooks/exhaustive-deps
      useEffect(() => apply(mocks.saved), []);
      return { pushImmediate: mocks.push };
    },
  };
});

const year = new Date().getFullYear();
const pick = (m: string, d: string, y: string) => {
  fireEvent.change(screen.getByLabelText('Month'), { target: { value: m } });
  fireEvent.change(screen.getByLabelText('Day'), { target: { value: d } });
  fireEvent.change(screen.getByLabelText('Year'), { target: { value: y } });
};
const confirm = () => screen.getByRole('button', { name: 'Show mature content' });

beforeEach(() => {
  mocks.saved = undefined;
  mocks.standing = undefined;
  vi.clearAllMocks();
});

it('asks for a date of birth and turns mature content on for an adult', async () => {
  const onOpenChange = vi.fn();
  render(<MatureAgeSheet open onOpenChange={onOpenChange} />);
  expect(confirm()).toBeDisabled();
  pick('5', '21', '1990');
  fireEvent.click(confirm());
  await waitFor(() => expect(mocks.turnOn).toHaveBeenCalledWith('1990-05-21'));
  expect(mocks.push).toHaveBeenCalledWith('1990-05-21');
  await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
});

it('refuses under 18 and does not offer another date', async () => {
  render(<MatureAgeSheet open onOpenChange={vi.fn()} />);
  pick('1', '1', String(year - 15));
  fireEvent.click(confirm());
  expect(await screen.findByRole('alert')).toHaveTextContent('You need to be');
  expect(mocks.push).toHaveBeenCalledWith(`${year - 15}-01-01`);
  expect(mocks.turnOn).not.toHaveBeenCalled();
  expect(screen.queryByLabelText('Year')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Show mature content' })).toBeNull();
});

it('confirms the date given at sign-up instead of asking again', async () => {
  mocks.saved = '1988-02-03';
  render(<MatureAgeSheet open onOpenChange={vi.fn()} />);
  expect(await screen.findByText(/1988/)).toBeInTheDocument();
  expect(screen.queryByLabelText('Year')).toBeNull();
  fireEvent.click(confirm());
  await waitFor(() => expect(mocks.turnOn).toHaveBeenCalledWith('1988-02-03'));
  expect(mocks.push).not.toHaveBeenCalled();
});

it('asks for the age check when the server wants one, then turns it on', async () => {
  mocks.saved = '1988-02-03';
  mocks.turnOn.mockRejectedValueOnce(Object.assign(new Error('no'), { code: 'MATURE_AGE_CHECK_NEEDED' }));
  const onOpenChange = vi.fn();
  render(<MatureAgeSheet open onOpenChange={onOpenChange} />);
  await screen.findByText(/1988/);
  fireEvent.click(confirm());
  const passed = await screen.findByText('face ok');
  expect(onOpenChange).not.toHaveBeenCalled();
  expect(screen.queryByRole('button', { name: 'Show mature content' })).toBeNull();
  fireEvent.click(passed);
  await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  expect(mocks.turnOn).toHaveBeenCalledTimes(2);
});

it('goes straight to the ID that is waiting', async () => {
  mocks.saved = '1988-02-03';
  mocks.standing = { status: 'review' };
  render(<MatureAgeSheet open onOpenChange={vi.fn()} />);
  expect(await screen.findByText('face ok')).toBeInTheDocument();
  expect(mocks.turnOn).not.toHaveBeenCalled();
});

it('reads dates strictly', () => {
  const today = new Date(2026, 11, 27);
  expect(birthFromDraft({ y: '2005', m: '2', d: '30' }, today)).toBeNull();
  expect(birthFromDraft({ y: '2026', m: '12', d: '28' }, today)).toBeNull();
  expect(birthFromIso('nonsense')).toBeNull();
  expect(birthToIso({ y: 1990, m: 5, d: 1 })).toBe('1990-05-01');
  expect(ageOn({ y: 2008, m: 12, d: 27 }, today)).toBe(18);
  expect(ageOn({ y: 2008, m: 12, d: 28 }, today)).toBe(17);
});
