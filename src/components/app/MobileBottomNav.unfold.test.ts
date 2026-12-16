import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const source = readFileSync(resolve(__dirname, 'MobileBottomNav.tsx'), 'utf8');
const folded = source.slice(source.indexOf('data-nav-unfold') - 600, source.indexOf('data-nav-unfold') + 600);

describe('folded bottom bar button', () => {
  it('opens the bar as the finger lands instead of running the Home tap', () => {
    expect(folded).toContain('onPointerDown={revealNavChrome}');
    expect(folded).not.toContain("handleProtectedNavClick(event, '/app')");
  });

  it('shows a press state', () => {
    expect(folded).toContain('active:scale-90');
  });
});
