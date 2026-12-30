import { describe, expect, it } from 'vitest';
import { menuPath } from './menu-path';

describe('Explore selection', () => {
  it.each(['/explore', '/explore/', '/app/explore', '/app/explore/'])(
    'matches the same menu row on a direct visit or client navigation to %s',
    path => {
      const location = new URL(path + '?q=music#new-members', 'https://riftn.com');
      expect(menuPath(location.pathname)).toBe('/app/explore');
    },
  );

  it.each(['/', '/app', '/explorer', '/explore-more', '/app/profile', '/chat', '/app/settings/privacy'])(
    'preserves the original path for %s',
    path => expect(menuPath(path)).toBe(path),
  );
});
