import { describe, expect, it } from 'vitest';
import { getDefaultVisibility } from '@/lib/post-visibility';

describe('getDefaultVisibility', () => {
  it('starts new posts as followers only when the account chose private', () => {
    expect(getDefaultVisibility({ defaultPostVisibility: 'private' })).toBe('followers');
  });
  it('is public for everyone else', () => {
    expect(getDefaultVisibility({ defaultPostVisibility: 'public' })).toBe('public');
    expect(getDefaultVisibility({})).toBe('public');
    expect(getDefaultVisibility(null)).toBe('public');
  });
});
