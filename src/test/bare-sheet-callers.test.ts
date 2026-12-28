import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// `ui/sheet` paints no background of its own: only the Scroller theme's side
// menus fill it. Any other pop-up built on it lets the page show through its
// words, so everything else uses `ui/drawer`.
const FILLED_BY_THEIR_OWN_STYLES = [
  'src/components/app/NotificationsDrawer.tsx',
  'src/components/app/navigation/ScrollerMoreMenu.tsx',
  'src/components/app/profile/ScrollerProfileMenu.tsx',
  'src/pages/app/NotificationsPage.tsx',
];

describe('bare sheets', () => {
  it('are used only where a style fills them', () => {
    const files = (readdirSync('src', { recursive: true }) as string[])
      .filter((file) => file.endsWith('.tsx') && !file.includes('.test.'))
      .map((file) => `src/${file.replaceAll('\\', '/')}`)
      .filter((file) => readFileSync(file, 'utf8').includes("components/ui/sheet'"));
    expect(files.sort()).toEqual(FILLED_BY_THEIR_OWN_STYLES);
  });
});
