import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const card = { url: 'https://example.com/a', title: 'A page', description: '', image: null, siteName: 'example.com' };
const answers = new Map<string, unknown>();
const known = new Map<string, unknown>();
vi.mock('@/lib/api/link-preview', async (original) => ({
  ...(await original<typeof import('@/lib/api/link-preview')>()),
  fetchLinkPreview: (url: string) => Promise.resolve(answers.get(url) ?? null),
  peekLinkPreview: (url: string) => known.get(url) ?? null,
}));
vi.mock('@/components/app/cards/LinkPreviewContent', () => ({ LinkPreviewContent: ({ preview }: { preview: { title: string } }) => <b>{preview.title}</b> }));

import { ChatLinkPreviews } from '@/components/app/chat/ChatLinkPreviews';

beforeEach(() => { answers.clear(); known.clear(); });
afterEach(cleanup);

it('draws the card of a link it knows at once, without a placeholder', async () => {
  answers.set(card.url, card);
  known.set(card.url, card);
  const { container } = render(<ChatLinkPreviews content={`look ${card.url}`} />);
  expect(container.querySelector('b')?.textContent).toBe('A page');
  await act(async () => {});
  expect(container.querySelector('b')?.textContent).toBe('A page');
});

it('opens a line for a card once, not again when the link has none', async () => {
  const first = render(<ChatLinkPreviews content="look https://example.com/none" />);
  expect(first.container.firstElementChild).not.toBeNull();
  await act(async () => {});
  expect(first.container.firstElementChild).toBeNull();
  first.unmount();
  const again = render(<ChatLinkPreviews content="look https://example.com/none" />);
  expect(again.container.firstElementChild).toBeNull();
  await act(async () => {});
});
