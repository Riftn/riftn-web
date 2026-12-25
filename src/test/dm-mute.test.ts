// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { isDmMuted, setDmMuted, useDmMute } from '@/hooks/use-dm-mute';

it('keeps the inbox, settings and incoming banner in sync, including other tabs', () => {
  localStorage.setItem('dehub_dm_dnd', 'true');
  const menu = renderHook(useDmMute);
  const settings = renderHook(useDmMute);
  try {
    expect(menu.result.current).toBe(true);
    act(() => { setDmMuted(false); });
    expect(settings.result.current).toBe(false);
    expect(isDmMuted()).toBe(false);
    act(() => {
      localStorage.setItem('dehub_dm_dnd', 'true');
      window.dispatchEvent(new StorageEvent('storage', { key: 'dehub_dm_dnd' }));
    });
    expect(menu.result.current).toBe(true);
    expect(settings.result.current).toBe(true);
  } finally {
    menu.unmount();
    settings.unmount();
    localStorage.removeItem('dehub_dm_dnd');
  }
});
