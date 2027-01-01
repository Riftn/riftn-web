import { beforeEach, describe, expect, it } from 'vitest';
import { shownTestVersion, showTestVersions, versionFor } from './post-test';

const row = (tokenId: number, over = {}) => ({
  tokenId, minter: '0xCreator', name: 'My day', imageUrl: 'images/a.jpg',
  postTest: { covers: ['images/b.jpg', 'images/c.jpg'], titles: ['Over a volcano'] }, ...over,
});

beforeEach(() => localStorage.setItem('dehub_wallet', '0xViewer'));

describe('versionFor', () => {
  it('spreads people evenly and stays the same for each of them', () => {
    const seen = [0, 0, 0];
    for (let i = 0; i < 3000; i++) seen[versionFor(`0x${i.toString(16)}`, 42, 'cover', 3)]++;
    for (const n of seen) expect(Math.abs(n - 1000)).toBeLessThan(110);
    expect(versionFor('0xabc', 42, 'cover', 3)).toBe(versionFor('0xabc', 42, 'cover', 3));
  });

  it('picks covers and titles apart from each other', () => {
    const pairs = new Set<string>();
    for (let i = 0; i < 200; i++) pairs.add(`${versionFor(`v${i}`, 7, 'cover', 3)}${versionFor(`v${i}`, 7, 'title', 2)}`);
    expect(pairs.size).toBe(6);
  });
});

describe('showTestVersions', () => {
  it('puts the version on the post and keeps it for the reports', () => {
    const post = row(1);
    showTestVersions({ result: [{ quotedPost: post }] });
    const { c, n } = shownTestVersion(1);
    expect(post.imageUrl).toBe(['images/a.jpg', 'images/b.jpg', 'images/c.jpg'][c!]);
    expect(post.name).toBe(['My day', 'Over a volcano'][n!]);
  });

  it('shows the same after a second pass, whoever is signed in by then', () => {
    const post = row(2);
    showTestVersions(post);
    const before = { name: post.name, imageUrl: post.imageUrl };
    localStorage.setItem('dehub_wallet', '0xSomeoneElse');
    showTestVersions(JSON.parse(JSON.stringify(post)));
    showTestVersions(post);
    expect(post).toMatchObject(before);
  });

  it('leaves the creator and ordinary posts alone', () => {
    localStorage.setItem('dehub_wallet', '0xcreator');
    const mine = row(3);
    showTestVersions(mine);
    expect(mine).toEqual(row(3));
    expect(shownTestVersion(3)).toEqual({});
    const plain = { tokenId: 4, minter: '0x1', name: 'x' };
    showTestVersions({ result: plain });
    expect(plain).toEqual({ tokenId: 4, minter: '0x1', name: 'x' });
  });
});
