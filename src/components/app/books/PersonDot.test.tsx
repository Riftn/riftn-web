import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PersonDot } from './BookParts';
import { booksRowShown } from '@/lib/profile-cards';

const writer = {
  address: '0xd627ad6a37e91985b9413a721a000feed9d9125f', username: 'usd', displayName: 'Patriots In Control',
  avatar: 'avatars/0xd627ad6a37e91985b9413a721a000feed9d9125f-2874ffc204850d28eb6e693e9d8d28eb.jpg',
};

describe('the small face beside a writer or reader', () => {
  it('turns the stored path into a full link', () => {
    const { container } = render(<PersonDot person={writer} />);
    expect(container.querySelector('img')?.getAttribute('src')).toMatch(/^https:\/\//);
  });

  it('ends on the letter when no picture loads', () => {
    const { container } = render(<PersonDot person={writer} />);
    for (let i = 0; i < 3; i++) {
      const img = container.querySelector('img');
      if (img) fireEvent.error(img);
    }
    expect(container.querySelector('img')).toBeNull();
    expect(container.textContent).toBe('P');
  });
});

describe('books on the profile', () => {
  it('shows them until the writer hides them', () => {
    expect(booksRowShown(undefined)).toBe(true);
    expect(booksRowShown({ booksRowVisibility: 'shown' })).toBe(true);
    expect(booksRowShown({ booksRowVisibility: 'hidden' })).toBe(false);
  });
});
