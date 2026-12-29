import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Hide and mute are quiet and one-way, block is not. A hook called
 * `useMuteAuthor` once called the block API, so the soft word sat on the hard
 * action. These keep the two apart.
 */
const src = (p: string) => readFileSync(resolve(__dirname, '..', p), 'utf8');
const code = (p: string) => src(p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

const HIDE = code('hooks/use-person-view.ts') + code('lib/api/dehub/person-view.ts');
const BLOCK = code('hooks/use-block-author.ts');

describe('hiding hides, and blocking blocks', () => {
  it('never reaches for the other one', () => {
    expect(HIDE).toContain('/api/person-view');
    expect(HIDE).not.toMatch(/blockUser|\/api\/block|block-list/);
    expect(BLOCK).toContain('blockUser');
    expect(BLOCK).not.toMatch(/person-view|muteUser|mute-list/);
  });

  it('exposes no way to see who hid you', () => {
    expect(HIDE + code('lib/api/dehub/mutes.ts')).not.toMatch(/mutedYou|hidYou|muted-?by|hidden-?by/i);
  });

  it.each(['PostCard', 'VideoCard', 'ImageCard'])('%s offers both, each under its own name', (card) => {
    const text = src(`components/app/cards/${card}.tsx`);
    expect(text).toContain("t('hidePerson.menu'");
    expect(text).toContain('openHidePerson(');
    expect(text).toContain("t('postOptions.blockCreator')");
    expect(text).toContain('blockAuthor(');
  });
});
