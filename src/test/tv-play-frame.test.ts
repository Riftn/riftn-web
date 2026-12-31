import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/** play.js blanks a game that is shown inside a website that is not ours. */
const player = readFileSync(resolve(process.cwd(), 'public/tv-play/play.js'), 'utf8');
const guard = player.slice(player.indexOf('  if (framed) {'), player.indexOf('  var A = 0'));

function blanked(page: { ancestorOrigins?: string[]; referrer?: string; framed?: boolean }) {
  let to = '';
  const location = { ancestorOrigins: page.ancestorOrigins, replace: (url: string) => { to = url; } };
  new Function('framed', 'location', 'document', guard)(page.framed ?? true, location, { referrer: page.referrer ?? '' });
  return to === 'about:blank';
}

describe('who may show a game', () => {
  it('lets our own pages and the TV apps in', () => {
    expect(blanked({ framed: false, ancestorOrigins: [] })).toBe(false);
    expect(blanked({ ancestorOrigins: ['https://riftn.com'] })).toBe(false);
    expect(blanked({ ancestorOrigins: ['https://riftn.com', 'https://riftn.com', 'file://'] })).toBe(false);
    expect(blanked({ ancestorOrigins: ['http://localhost:5199'] })).toBe(false);
  });

  it('refuses another website, however it hides', () => {
    expect(blanked({ ancestorOrigins: ['https://example.com'] })).toBe(true);
    expect(blanked({ ancestorOrigins: ['https://riftn.com', 'https://example.com'] })).toBe(true);
    expect(blanked({ ancestorOrigins: ['https://riftn.com.example.com'] })).toBe(true);
    expect(blanked({ ancestorOrigins: ['null'] })).toBe(true);
  });

  it('asks who opened the page where the browser keeps no list', () => {
    expect(blanked({ referrer: 'https://riftn.com/app/arcade/faultline' })).toBe(false);
    expect(blanked({ referrer: 'https://example.com/?https://riftn.com' })).toBe(true);
    expect(blanked({ referrer: '' })).toBe(true);
  });
});
