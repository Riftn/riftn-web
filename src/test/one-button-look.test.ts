import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const files = readdirSync('src', { recursive: true, encoding: 'utf8' })
  .filter(file => file.endsWith('.tsx') && !file.includes('.test.'))
  .map(file => `src/${file}`);
const TAG = /<Button\b((?:[^<>"{}]|"[^"]*"|\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\})*)>/g;

describe('one button look', () => {
  it('has its corner and letter weight in one place', () => {
    const button = readFileSync('src/components/ui/button.tsx', 'utf8');
    expect(button).toMatch(/whitespace-nowrap rounded-\[10px\] text-sm font-semibold/);
  });

  it('is not given another corner by the page it stands on', () => {
    const odd = files.flatMap(file => {
      const source = readFileSync(file, 'utf8');
      return [...source.matchAll(TAG)]
        .filter(([, props]) => !props.includes('size="icon') && /className="[^"]*\brounded-xl\b/.test(props))
        .map(match => `${file}:${source.slice(0, match.index).split('\n').length}`);
    });
    expect(odd).toEqual([]);
  });
});
