import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ArticleReader } from '@/components/app/article/ArticleReader';
import { setViewerAffiliateCode } from '@/lib/share-url';
import { trackShare } from '@/lib/analytics';

vi.mock('@/lib/analytics', () => ({ trackShare: vi.fn() }));
vi.mock('@/components/app/article/ArticleBody', () => ({ ArticleBody: () => null }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ i18n: { language: 'en' }, t: (key: string) => key }),
}));

const url = 'https://riftn.com/app/post/summer-reading';

afterEach(() => {
  cleanup();
  setViewerAffiliateCode(null);
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

function openReader(share?: ReturnType<typeof vi.fn>) {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { clipboard: { writeText }, share });
  render(<ArticleReader title="Summer reading" body="A chapter" shareUrl={url} onComment={vi.fn()} />);
  return writeText;
}

it('copies the article post link directly even when native sharing is available', async () => {
  const share = vi.fn();
  const writeText = openReader(share);
  setViewerAffiliateCode('reader');
  fireEvent.click(screen.getByRole('button', { name: 'postOptions.copyLink' }));
  expect(writeText).toHaveBeenCalledWith(url + '?ref=reader');
  expect(share).not.toHaveBeenCalled();
  await waitFor(() => expect(trackShare).toHaveBeenCalledWith('copy_link', { kind: 'article' }));
});

it('keeps native sharing separate and respects cancellation', async () => {
  const share = vi.fn().mockRejectedValue(new DOMException('Cancelled', 'AbortError'));
  const writeText = openReader(share);
  fireEvent.click(screen.getByRole('button', { name: 'articles.share' }));
  await Promise.resolve();
  expect(share).toHaveBeenCalledWith({ title: 'Summer reading', url });
  expect(writeText).not.toHaveBeenCalled();
});

it('keeps the signed-out share fallback when native sharing is unavailable', async () => {
  const writeText = openReader();
  fireEvent.click(screen.getByRole('button', { name: 'articles.share' }));
  expect(writeText).toHaveBeenCalledWith(url);
});
