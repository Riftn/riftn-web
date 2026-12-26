import { describe, expect, it } from 'vitest';
import { Interface } from 'ethers';
import { BURN_ADDRESS, burnCall, encodeBurn } from './burn';

const me = '0x1111111111111111111111111111111111111111';
const iface = new Interface([
  'function transferFrom(address from, address to, uint256 tokenId)',
  'function safeBatchTransferFrom(address from, address to, uint256[] ids, uint256[] amounts, bytes data)',
]);

describe('burnNft call', () => {
  it('sends an ERC-721 to the dead address with transferFrom', () => {
    const data = encodeBurn({ chainId: 56, contract: me, tokenId: '3129596', standard: 'erc721' }, me, 1n);
    const d = iface.parseTransaction({ data })!;
    expect(d.name).toBe('transferFrom');
    expect(d.args[0]).toBe(me);
    expect(d.args[1]).toBe(BURN_ADDRESS);
    expect(d.args[2]).toBe(3129596n);
  });

  it('sends every held ERC-1155 copy in a one-item batch', () => {
    const data = encodeBurn({ chainId: 8453, contract: me, tokenId: '9679', standard: 'erc1155' }, me, 25n);
    const d = iface.parseTransaction({ data })!;
    expect(d.name).toBe('safeBatchTransferFrom');
    expect(d.args[1]).toBe(BURN_ADDRESS);
    expect(d.args[2]).toEqual([9679n]);
    expect(d.args[3]).toEqual([25n]);
  });

  it('refuses an empty burn or a missing wallet', () => {
    expect(() => burnCall({ chainId: 1, contract: me, tokenId: '1', standard: 'erc1155' }, me, 0n)).toThrow();
    expect(() => burnCall({ chainId: 1, contract: me, tokenId: '1', standard: 'erc721' }, '', 1n)).toThrow();
  });
});
