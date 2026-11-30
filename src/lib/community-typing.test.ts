import { describe, expect, it } from 'vitest';
import { liveTypers, typingLine, TYPING_TTL_MS } from './community-typing';

const t = (_key: string, opts: Record<string, unknown>) =>
  String(opts.defaultValue).replace(/\{\{(\w+)\}\}/g, (_, k) => String(opts[k]));

describe('group typing line', () => {
  it('names one, two, then the first and a count', () => {
    expect(typingLine([], t)).toBeNull();
    expect(typingLine(['Araf'], t)).toBe('Araf is typing…');
    expect(typingLine(['Araf', 'Mo'], t)).toBe('Araf and Mo are typing…');
    expect(typingLine(['Araf', 'Mo', 'Jo'], t)).toBe('Araf and 2 others are typing…');
  });

  it('leaves me out and drops anyone gone quiet, oldest first', () => {
    const now = 100_000;
    const typers = new Map([
      ['0xb', { name: 'Mo', at: now - 1000 }],
      ['0xa', { name: 'Araf', at: now - 2000 }],
      ['0xme', { name: 'Me', at: now }],
      ['0xold', { name: 'Old', at: now - TYPING_TTL_MS - 1 }],
    ]);
    expect(liveTypers(typers, '0xME', now)).toEqual(['Araf', 'Mo']);
  });
});
