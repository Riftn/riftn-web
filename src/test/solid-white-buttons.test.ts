import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(__dirname, '../styles/system-light.css'), 'utf8');

describe('solid white buttons on System Light', () => {
  // `bg-white text-black hover:bg-white/90` is the main button of the dark look
  // and turns ink here. The washes for see-through fills find `bg-white/` in its
  // hover class, cleared the ink and left a white label on nothing.
  it('are left out of every wash that goes by the letters "bg-white/"', () => {
    const washes = css.split('\n').filter(line => /\[class\*="(hover:)?bg-white\/"\]/.test(line) && /background-color:/.test(line));
    expect(washes.length).toBeGreaterThan(2);
    for (const line of washes) expect(line.split('{')[0]).toContain(':not(.bg-white)');
  });
});
