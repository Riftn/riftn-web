import type { ReactNode } from 'react';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import LinkTvPage from './LinkTvPage';

const state = vi.hoisted(() => ({ code: '', request: vi.fn() }));
vi.mock('react-router-dom', () => ({
  useSearchParams: () => [new URLSearchParams({ code: state.code })],
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@/lib/api/dehub/core', () => ({ apiCall: state.request }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: true }) }));
vi.mock('@/components/SEOHead', () => ({ SEOHead: () => null }));
vi.mock('@/components/app/tv/NowOnTv', () => ({ NowOnTv: () => null }));
vi.mock('@/components/app/StatusNote', () => ({ StatusNote: () => null }));
vi.mock('@/components/app/page-kit/PageKit', () => ({
  PageIsland: () => null, PageEmpty: () => null,
  PageBody: ({ children }: { children: ReactNode }) => children,
  PageSection: ({ children }: { children: ReactNode }) => children,
  KitButton: ({ children, onClick }: { children: ReactNode; onClick: () => void }) =>
    <button onClick={onClick}>{children}</button>,
}));

beforeEach(() => {
  state.request.mockReset();
  state.code = '';
});
afterEach(cleanup);

it('drops an unfinished lookup when the code is edited', async () => {
  let finish!: (value: { deviceName: string }) => void;
  state.request.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
  const page = render(<LinkTvPage />);
  const input = page.getByRole('textbox');
  fireEvent.change(input, { target: { value: 'abcd1234' } });
  await page.findByText('linkTv.checking');
  fireEvent.change(input, { target: { value: 'abcd123' } });
  await act(async () => { finish({ deviceName: 'Old TV' }); });
  expect(page.queryByText('linkTv.checking')).toBeNull();
  expect(page.queryByText('Old TV')).toBeNull();
});

it('looks up the new Xbox code before allowing a decision', async () => {
  state.code = 'abcd1234';
  state.request.mockResolvedValueOnce({ deviceName: 'Old TV' }).mockResolvedValueOnce({ deviceName: 'Riftn TV (Xbox)' });
  const page = render(<LinkTvPage />);
  await page.findByText('Old TV');
  state.code = 'wxyz-5678';
  page.rerender(<LinkTvPage />);
  await page.findByText('Riftn TV (Xbox)');
  expect(page.queryByText('Old TV')).toBeNull();
  expect(state.request).toHaveBeenLastCalledWith('/api/tv/pair/lookup', expect.objectContaining({ params: { code: 'WXYZ-5678' } }));
  state.request.mockResolvedValueOnce({});
  fireEvent.click(page.getByText('linkTv.approve'));
  await waitFor(() => expect(state.request).toHaveBeenCalledTimes(3));
  expect(state.request).toHaveBeenLastCalledWith('/api/tv/pair/approve', expect.objectContaining({ body: { code: 'WXYZ-5678' } }));
});

it('keeps the device after an interrupted refusal and waits for a new decision', async () => {
  state.code = 'abcd1234';
  state.request.mockResolvedValueOnce({ deviceName: 'Xbox' }).mockRejectedValueOnce({ httpStatus: 429 });
  const page = render(<LinkTvPage />);
  fireEvent.click(await page.findByText('linkTv.refuse'));
  await page.findByText('linkTv.checkTv');
  expect(page.getByText('Xbox')).toBeTruthy();
  expect(page.queryByText('linkTv.failed')).toBeNull();
  expect(state.request).toHaveBeenCalledTimes(2);
});

it.each([400, 404, 410, 422])('clears a rejected %s decision and accepts a fresh code', async (httpStatus) => {
  state.code = 'abcd1234';
  state.request.mockResolvedValueOnce({ deviceName: 'Xbox' }).mockRejectedValueOnce({ httpStatus })
    .mockResolvedValueOnce({ deviceName: 'Next TV' });
  const page = render(<LinkTvPage />);
  fireEvent.click(await page.findByText('linkTv.approve'));
  await page.findByText('linkTv.notFound');
  expect(page.queryByText('Xbox')).toBeNull();
  expect(page.queryByText('linkTv.refuse')).toBeNull();
  const input = page.getByRole('textbox') as HTMLInputElement;
  expect(input.value).toBe('');
  expect(state.request).toHaveBeenCalledTimes(2);
  fireEvent.change(input, { target: { value: 'wxyz5678' } });
  await page.findByText('Next TV');
  expect(state.request).toHaveBeenCalledTimes(3);
});

it.each([401, 403, 408, 429, 502])('keeps the code after a %s and lets the viewer retry', async (httpStatus) => {
  state.code = 'abcd1234';
  state.request.mockRejectedValueOnce({ httpStatus }).mockResolvedValueOnce({ deviceName: 'Riftn TV (Xbox)' });
  const page = render(<LinkTvPage />);
  await page.findByText(httpStatus === 429 ? 'linkTv.waitToRetry' : 'linkTv.network');
  expect(page.queryByText(httpStatus === 429 ? 'linkTv.network' : 'linkTv.waitToRetry')).toBeNull();
  expect(page.queryByText('linkTv.notFound')).toBeNull();
  expect((page.getByRole('textbox') as HTMLInputElement).value).toBe('ABCD-1234');
  fireEvent.click(page.getByText('common.retry'));
  await page.findByText('Riftn TV (Xbox)');
  expect(state.request).toHaveBeenCalledTimes(2);
  expect(state.request.mock.calls[0]).toEqual(state.request.mock.calls[1]);
});

it.each([400, 404, 410, 422])('keeps the existing code error for %s', async (httpStatus) => {
  state.code = 'abcd1234';
  state.request.mockRejectedValueOnce({ httpStatus });
  const page = render(<LinkTvPage />);
  await page.findByText('linkTv.notFound');
  expect(page.queryByText('common.retry')).toBeNull();
});
