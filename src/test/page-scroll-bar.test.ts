import { beforeEach, describe, expect, it } from 'vitest';
import { keepPageScrollBarFor, pageScrollBarOn, setPageScrollBar } from '@/lib/page-scroll-bar';

const ASKED = '0xD627ad6a37e91985b9413a721a000feed9d9125f';

describe('page scroll bar setting', () => {
  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.pageScrollBar;
  });

  it('is off until someone turns it on', () => {
    keepPageScrollBarFor(null);
    keepPageScrollBarFor('0x0000000000000000000000000000000000000001');
    expect(pageScrollBarOn()).toBe(false);
    setPageScrollBar(true);
    expect(pageScrollBarOn()).toBe(true);
    expect(localStorage.getItem('riftn.pageScrollBar')).toBe('on');
  });

  it('stays on for the account that asked, until they switch it off', () => {
    keepPageScrollBarFor(ASKED);
    expect(pageScrollBarOn()).toBe(true);
    setPageScrollBar(false);
    keepPageScrollBarFor(ASKED);
    expect(pageScrollBarOn()).toBe(false);
  });
});
