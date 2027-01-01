import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import YoutubeImportPage from './YoutubeImportPage';

const api = vi.hoisted(() => ({
  account: 'first', list: vi.fn(), queue: vi.fn(), error: vi.fn(), message: vi.fn(),
}));
vi.mock('@/lib/api/dehub/youtube-import', () => ({
  listYoutubeImports: api.list, importFromYoutube: api.queue, cancelYoutubeImport: vi.fn(),
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: true, user: { address: api.account } }) }));
vi.mock('@/components/app/AuthPrompt', () => ({ useAuthPrompt: () => ({ requireAuth: (run: () => void) => run() }) }));
vi.mock('@/hooks/use-surface-draft', () => ({ useSurfaceDraft: () => ['', { complete: vi.fn() }] }));
vi.mock('sonner', () => ({ toast: api }));
vi.mock('react-i18next', () => {
  const t = (key: string) => key;
  return { useTranslation: () => ({ t }) };
});
vi.mock('@/lib/utils', () => ({ cn: () => '' }));
vi.mock('@/components/app/navigation/ImmersiveSearch', () => ({ useImmersivePage: () => false }));
vi.mock('@/components/app/page-kit/PageKit', () => ({ PageBody: 'div', PageIsland: 'div', PageSection: 'section', PageTabs: 'div' }));
vi.mock('@/components/app/FeedbackLink', () => ({ FeedbackLink: () => null }));
vi.mock('@/components/app/converter/BringTabs', () => ({ BringTabs: () => null }));
vi.mock('@/components/app/converter/ImportDetailsDialog', () => ({ ImportDetailsDialog: () => null }));
vi.mock('@/components/app/converter/PodcastImportSection', () => ({ PodcastImportSection: () => null }));
vi.mock('@/components/app/mint/MintChainSheet', () => ({ MintChainSheet: () => null }));
vi.mock('@/components/app/converter/useConverterMint', () => ({
  canMint: () => true, markForMint: vi.fn(), wantsMint: () => false, useConverterMint: () => ({ ask: null, isMinting: false }),
}));
vi.mock('@/components/SEOHead', () => ({ SEOHead: () => null }));
vi.mock('@/components/ui/button', () => ({ Button: () => null }));
vi.mock('@/components/ui/checkbox', () => ({ Checkbox: () => null }));
vi.mock('@/components/ui/input', () => ({ Input: () => null }));
vi.mock('@/components/ui/cut-icons/link', () => ({ default: () => null }));
vi.mock('@/components/ui/cut-icons/close', () => ({ default: () => null }));
vi.mock('@/components/ui/cut-icons/download', () => ({ default: () => null }));
vi.mock('react-router-dom', () => ({ Link: 'a' }));
vi.mock('lucide-react', () => ({
  Loader2: 'i', ArrowDownToLine: 'i', Clipboard: 'i', CheckCircle2: 'i', XCircle: 'i', Clock: 'i',
}));

const failed = { jobId: 1, state: 'failed', url: 'https://example.invalid/a', failedReason: 'Old error' };
const retry = () => screen.getByRole('button', { name: 'converter.tryAgain' });
const poll = async () => { await act(async () => { vi.advanceTimersByTime(5000); }); };
beforeEach(() => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  api.account = 'first';
  api.list.mockResolvedValue([failed]);
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.useRealTimers();
});

it('keeps the previous error separate while a delayed retry advances and completes', async () => {
  const next = { ...failed, jobId: '2', failedReason: undefined };
  api.queue.mockResolvedValue({ jobId: 2 });
  await act(async () => { render(<YoutubeImportPage />); });
  await act(async () => { fireEvent.click(retry()); });
  expect(screen.queryByText('converter.tryAgain')).toBeNull();
  expect(screen.getByText('converter.previousAttempt')).toBeTruthy();
  for (const [state, label] of [['waiting', 'statusQueued'], ['active', 'statusDownloading'], ['completed', 'statusImported']]) {
    api.list.mockResolvedValue([{ ...next, state }, failed]);
    await poll();
    expect(screen.getByText('converter.' + label)).toBeTruthy();
    expect(screen.getByText('Old error')).toBeTruthy();
  }
  fireEvent.click(screen.getAllByLabelText('converter.dismiss')[1]);
  expect(screen.queryByText('Old error')).toBeNull();
  expect(screen.getByText('converter.statusImported')).toBeTruthy();
});

it('locks the retry and ignores acceptance after an account switch', async () => {
  let finish!: () => void;
  api.queue.mockReturnValue(new Promise(resolve => { finish = () => resolve({ jobId: 2 }); }));
  const view = render(<YoutubeImportPage />);
  await act(async () => {});
  const button = retry();
  fireEvent.click(button);
  fireEvent.click(button);
  expect(api.queue).toHaveBeenCalledTimes(1);
  expect(button.hasAttribute('disabled')).toBe(true);
  api.account = 'second';
  api.list.mockResolvedValue([]);
  await act(async () => { view.rerender(<YoutubeImportPage />); });
  await act(async () => { finish(); });
  expect(screen.queryByText('Old error')).toBeNull();
  expect(api.message).not.toHaveBeenCalled();
  expect(api.list).toHaveBeenCalledTimes(2);
});

it('leaves a rejected retry actionable and shows the error', async () => {
  api.queue.mockRejectedValue(new Error('Rejected'));
  await act(async () => { render(<YoutubeImportPage />); });
  await act(async () => { fireEvent.click(retry()); });
  expect(api.error).toHaveBeenCalledWith('Rejected');
  expect(retry().hasAttribute('disabled')).toBe(false);
});

it('discards a late history response even when both accounts are signed in', async () => {
  let finish!: () => void;
  api.list.mockReturnValueOnce(new Promise(resolve => { finish = () => resolve([failed]); }));
  const view = render(<YoutubeImportPage />);
  api.account = 'second';
  api.list.mockResolvedValue([{ jobId: 1, title: 'Second account', state: 'completed' }]);
  await act(async () => { view.rerender(<YoutubeImportPage />); });
  await act(async () => { finish(); });
  expect(screen.getByText('Second account')).toBeTruthy();
  expect(screen.queryByText('Old error')).toBeNull();
  expect(api.error).not.toHaveBeenCalled();
});

it('keeps a genuine new failure actionable even for the same URL', async () => {
  api.queue.mockResolvedValue({ jobId: 2 });
  await act(async () => { render(<YoutubeImportPage />); });
  api.list.mockResolvedValue([{ ...failed, jobId: 2, failedReason: 'New error' }, failed]);
  await act(async () => { fireEvent.click(retry()); });
  expect(api.error).toHaveBeenCalledWith('New error');
  expect(screen.getByText('New error')).toBeTruthy();
  expect(retry().hasAttribute('disabled')).toBe(false);
});
