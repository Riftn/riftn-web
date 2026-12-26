import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { ShelfEntry } from '@/lib/api/dehub/stories';
import { StoryOpening } from './StoryLoading';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (_: string, o?: { defaultValue?: string }) => o?.defaultValue ?? _ }) }));

const entry = { own: false, author: { address: '0x' + 'a'.repeat(40), username: 'river', displayName: 'River', avatarImageUrl: 'https://cdn.example/avatars/river.jpg' }, items: [{ id: 'one', type: 'photo' }] } as unknown as ShelfEntry;

it('shows whose Story it is with a loading ring while the viewer is on its way, and can be closed', () => {
  const onClose = vi.fn();
  render(<StoryOpening entry={entry} item={-1} onClose={onClose} />);
  const page = screen.getByRole('dialog', { name: 'River' });
  expect(page.getAttribute('aria-busy')).toBe('true');
  expect(page.querySelector('[data-sv-loading] img')).not.toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(onClose).toHaveBeenCalledTimes(2);
});
