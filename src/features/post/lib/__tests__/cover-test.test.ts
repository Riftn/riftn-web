import { describe, expect, it } from 'vitest';
import { testOf } from '../cover-test';

const cover = new Blob(['x']);
describe('testOf', () => {
  it('is nothing when only the post’s own cover and title are there', () => {
    expect(testOf(undefined, 'A')).toBeNull();
    expect(testOf({ covers: [undefined, undefined], title: ' A ', hours: 24 }, 'A')).toBeNull();
  });
  it('sends what was added, without the gaps', () => {
    expect(testOf({ covers: [undefined, cover], title: ' B ', hours: 6 }, 'A')).toEqual({ covers: [cover], titles: ['B'], hours: 6 });
  });
});
