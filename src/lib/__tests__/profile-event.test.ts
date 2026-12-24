import { expect, it, vi } from 'vitest';
import { openProfileEvent } from '../profile-event';
import type { ImagePost, TextPost } from '@/types/feed.types';

const url = 'https://riftn.com/app/events/42';
const photo = { type: 'image', image: 'cover.jpg', caption: url } as ImagePost;

it('opens the event from a profile cover or text tile and marks the return path', () => {
  for (const post of [photo, { ...photo, title: url }, { type: 'post', content: url } as TextPost]) {
    const navigate = vi.fn();
    expect(openProfileEvent(post, navigate)).toBe(true);
    expect(navigate).toHaveBeenCalledWith('/app/events/42', { state: { fromProfile: true } });
  }
});

it.each([
  { caption: 'Photo' }, { caption: 'https://example.com/app/events/42' },
  { caption: url + ' /app/events/43' }, { caption: '/app/events/0' },
  { isPPV: true }, { isLocked: true }, { isW2E: true }, { isQuotePost: true },
  { contentRating: 'mature' }, { spoilerText: 'Warning' }, { visibility: 'direct' },
  { hiddenLinkPreviews: [url] }, { layout: 'comic' },
])('keeps the normal viewer for %o', (fields) => {
  const navigate = vi.fn();
  expect(openProfileEvent({ ...photo, ...fields } as ImagePost, navigate)).toBe(false);
  expect(navigate).not.toHaveBeenCalled();
});
