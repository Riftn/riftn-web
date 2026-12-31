import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { defaultTheme, saveTheme, startingTheme } from '@/lib/default-theme';

const script = readFileSync('index.html', 'utf8').split('<script data-look>')[1].split('</script>')[0];

function firstPaint() {
  const page = document.implementation.createHTMLDocument();
  new Function('document', script)(page);
  return page.documentElement;
}

describe('default theme', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('dehub.halloween2026.optOut', '1');
  });

  it.each([
    [null, 'system'],
    ['system', 'system'],
    ['hazy', 'hazy'],
    ['winter', 'winter'],
    ['christmas', 'winter'],
  ])('agrees with first paint for %s before and after the Winter rollout', (saved, expected) => {
    if (saved) localStorage.setItem('dehub.theme', saved);
    for (const marker of [null, 'winter', 'system']) {
      if (marker) localStorage.setItem('dehub.defaultTheme', marker);
      expect(firstPaint().dataset.theme).toBe(expected);
      expect(startingTheme()).toBe(expected);
      expect(defaultTheme()).toBe('system');
      expect(localStorage.getItem('dehub.winterNotice')).toBeNull();
    }
  });

  it('preserves the System Light choice and paints its light tone', () => {
    saveTheme('system-light');
    expect(firstPaint().dataset.systemTone).toBe('light');
    expect(startingTheme()).toBe('system-light');
  });

  it('keeps a browser dark mode from repainting the light themes', () => {
    expect(readFileSync('src/index.css', 'utf8')).toContain('color-scheme: only light !important;');
    expect(readFileSync('src/contexts/ThemeContext.tsx', 'utf8')).toContain("? 'only light' : 'dark'");
  });

  it('does not make a manual Winter pick the next default', () => {
    saveTheme('winter');
    expect(startingTheme()).toBe('winter');
    saveTheme(null);
    expect(firstPaint().dataset.theme).toBe('system');
    expect(startingTheme()).toBe('system');
  });

  it('paints Legacy when storage is disabled', () => {
    const blocked = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    try {
      const root = firstPaint();
      expect(root.dataset.theme).toBe('system');
      expect(root.style.getPropertyValue('--boot-bg')).toBe('#000');
      expect(startingTheme()).toBe('system');
    } finally {
      blocked.mockRestore();
    }
  });
});
