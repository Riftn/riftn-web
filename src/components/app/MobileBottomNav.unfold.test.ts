import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const source = readFileSync(resolve(__dirname, 'MobileBottomNav.tsx'), 'utf8');
const folded = source.slice(source.indexOf('data-nav-unfold') - 600, source.indexOf('data-nav-unfold') + 600);

describe('folded bottom bar button', () => {
  it('opens the bar as the finger lands instead of running the Home tap', () => {
    expect(folded).toContain('onPointerDown={unfoldNavBar}');
    expect(folded).not.toContain("handleProtectedNavClick(event, '/app')");
  });

  it('swallows the lift that would land on the full bar\'s Home tab', () => {
    const helper = source.slice(source.indexOf('function unfoldNavBar'), source.indexOf('export function MobileBottomNav'));
    expect(helper).toContain("window.addEventListener('click', eat, true)");
    expect(helper).toContain('event.preventDefault()');
    expect(helper).toContain('event.stopPropagation()');
    expect(helper).toContain('revealNavChrome()');
  });

  it('shows a press state', () => {
    expect(folded).toContain('active:scale-90');
  });
});
