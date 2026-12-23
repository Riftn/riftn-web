import { describe, expect, it } from 'vitest';
import { isSearchField } from '@/hooks/use-surface-draft';

describe('search boxes are never saved as drafts', () => {
  it('matches search field names', () => {
    expect(isSearchField('components/app/profile/FollowersListDrawer.tsx:searchQuery')).toBe(true);
    expect(isSearchField('pages/Wallet.tsx:txSearch')).toBe(true);
    expect(isSearchField('x.tsx:search')).toBe(true);
  });
  it('keeps other fields', () => {
    expect(isSearchField('components/app/profile/FollowersListDrawer.tsx:newGroupName')).toBe(false);
    expect(isSearchField('x.tsx:researchNotes')).toBe(false);
  });
});
