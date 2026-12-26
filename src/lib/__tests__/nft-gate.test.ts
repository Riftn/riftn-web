import { describe, expect, it } from 'vitest';
import { decodeNftGateRef, encodeNftGateRef, nftGateCopies, nftGateIdFromLabel, nftGateLabel, parseNftGateInput } from '../nft-gate';

describe('nft gate helpers', () => {
  it('round-trips the composer reference', () => {
    const ref = { chainId: 8453, tokenId: '9679', contract: '0x9f8012074d27F8596C0E5038477ACB52057BC934' };
    expect(decodeNftGateRef(encodeNftGateRef(ref))).toEqual(ref);
    expect(decodeNftGateRef('0x9f8012074d27F8596C0E5038477ACB52057BC934')).toBeNull();
  });

  it('only treats the NFT label as an NFT lock', () => {
    expect(nftGateIdFromLabel(nftGateLabel(9679))).toBe('9679');
    expect(nftGateIdFromLabel('DHB')).toBeNull();
    expect(nftGateIdFromLabel('NFT')).toBeNull();
    expect(nftGateIdFromLabel(undefined)).toBeNull();
  });

  it('reads post numbers out of links and plain numbers', () => {
    expect(parseNftGateInput('9679')).toBe('9679');
    expect(parseNftGateInput('#9679')).toBe('9679');
    expect(parseNftGateInput('https://riftn.com/app/post/9679')).toBe('9679');
    expect(parseNftGateInput('https://riftn.com/app/post/9679-vulcan-hand')).toBe('9679');
    expect(parseNftGateInput('riftn.com/app?post=9679')).toBe('9679');
    expect(parseNftGateInput('vulcan hand')).toBeNull();
  });

  it('needs at least one whole copy', () => {
    expect(nftGateCopies('')).toBe(1);
    expect(nftGateCopies('0')).toBe(1);
    expect(nftGateCopies('2.2')).toBe(3);
    expect(nftGateCopies(10)).toBe(10);
  });
});
