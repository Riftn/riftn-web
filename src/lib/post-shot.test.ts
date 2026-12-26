import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { canScreenshotComment, canScreenshotPost, setPostShotClosed } from './post-shot';
import { POST_SHOT_ENGINE } from './post-shot-engine';

describe('Screenshot post', () => {
  it('is offered only on posts everyone can open', () => {
    expect(canScreenshotPost({})).toBe(true);
    expect(canScreenshotPost({ visibility: 'public', contentRating: 'safe', subscriberPlans: [] })).toBe(true);
    for (const post of [{ isPPV: true }, { isLocked: true }, { subscriberPlans: [{}] }, { visibility: 'followers' }, { contentRating: 'mature' }]) {
      expect(canScreenshotPost(post)).toBe(false);
    }
  });

  it('drops the option from comments under a closed post', () => {
    expect(canScreenshotComment('12', '3')).toBe(true);
    setPostShotClosed('12', true);
    expect(canScreenshotComment('12', '3')).toBe(false);
    setPostShotClosed('12', false);
    expect(canScreenshotComment('12', 'temp-3')).toBe(false);
  });

  it('draws with the same file on the site and in the app', () => {
    const page = readFileSync('public/post-shot/index.html', 'utf8');
    expect(page).toContain(`./${POST_SHOT_ENGINE.split('/').pop()}`);
  });

  it('has no pattern that older iPhones cannot read', () => {
    expect(readFileSync('public/post-shot/engine.js', 'utf8')).not.toMatch(/\(\?<[!=]/);
  });
});
