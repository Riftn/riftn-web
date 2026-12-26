import { describe, expect, it } from 'vitest';
import { ccLicense, getDefaultLicense, parsePostLicense } from '@/lib/post-license';

describe('post license', () => {
  it('reads what the API stores and falls back to all rights reserved', () => {
    expect(parsePostLicense('cc-by-sa')).toBe('cc-by-sa');
    expect(parsePostLicense(undefined)).toBe('all-rights-reserved');
    expect(parsePostLicense('cc-by-nd')).toBe('all-rights-reserved');
  });

  it('only gives a badge for Creative Commons', () => {
    expect(ccLicense('cc0')).toBe('cc0');
    expect(ccLicense('all-rights-reserved')).toBeNull();
    expect(ccLicense(null)).toBeNull();
  });

  it('starts new posts from the account default', () => {
    expect(getDefaultLicense({ defaultLicense: 'cc-by' })).toBe('cc-by');
    expect(getDefaultLicense({})).toBe('all-rights-reserved');
    expect(getDefaultLicense(null)).toBe('all-rights-reserved');
  });
});
