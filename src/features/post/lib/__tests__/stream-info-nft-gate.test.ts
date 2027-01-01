import { describe, it, expect } from 'vitest';
import { buildStreamInfo, type BuildStreamInfoInput } from '../stream-info';
import { encodeNftGateRef } from '@/lib/nft-gate';

const collection = '0x9f8012074d27F8596C0E5038477ACB52057BC934';
const base: BuildStreamInfoInput = {
  chainId: 56,
  isTokenGated: true,
  tokenAmount: '1',
  tokenContract: encodeNftGateRef({ chainId: 8453, tokenId: '9679', contract: collection }),
  tokenSymbol: 'NFT #9679',
  isPPV: false,
  ppvAmount: '',
  ppvCurrency: 'DHB',
  isWatch2Earn: false,
  w2eTotal: '',
  w2eViews: '',
  w2eComments: '',
  isSubscribersOnly: false,
  myPlanIds: [],
};

describe('buildStreamInfo holders of one NFT', () => {
  it('locks to the NFT on its own chain, not the post chain', () => {
    const { error, streamInfo } = buildStreamInfo(base);
    expect(error).toBeUndefined();
    expect(streamInfo).toMatchObject({
      isLockContent: true,
      lockContentNftTokenId: '9679',
      lockContentChainIds: [8453],
      lockContentContractAddress: collection,
      lockContentTokenSymbol: 'NFT #9679',
      lockContentAmount: 1,
    });
  });

  it('asks for whole fractions, at least one', () => {
    expect(buildStreamInfo({ ...base, tokenAmount: '' }).streamInfo.lockContentAmount).toBe(1);
    expect(buildStreamInfo({ ...base, tokenAmount: '25' }).streamInfo.lockContentAmount).toBe(25);
  });

  it('writes nothing when the lock is off', () => {
    const { streamInfo } = buildStreamInfo({ ...base, isTokenGated: false });
    expect(streamInfo.isLockContent).toBe(false);
    expect(streamInfo.lockContentNftTokenId).toBeUndefined();
  });
});
