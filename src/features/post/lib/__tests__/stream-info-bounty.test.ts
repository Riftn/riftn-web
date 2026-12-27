import { describe, it, expect } from 'vitest';
import { buildStreamInfo, type BuildStreamInfoInput } from '../stream-info';

const base: BuildStreamInfoInput = {
  chainId: 56,
  isTokenGated: false,
  tokenAmount: '',
  tokenContract: '',
  tokenSymbol: '',
  isPPV: false,
  ppvAmount: '',
  ppvCurrency: 'DHB',
  isWatch2Earn: true,
  w2eTotal: '2',
  w2eViews: '0',
  w2eComments: '',
  isSubscribersOnly: false,
  myPlanIds: [],
};

describe('buildStreamInfo like and follow bounties', () => {
  it('writes a likes and follows bounty with no viewers', () => {
    const { streamInfo, bounty } = buildStreamInfo({ ...base, w2eLikes: '20', w2eFollows: '5' });
    expect(streamInfo).toMatchObject({
      isAddBounty: true, addBountyAmount: 2, addBountyFirstXViewers: 0, addBountyFirstXComments: 0,
      addBountyFirstXLikes: 20, addBountyFirstXFollows: 5,
    });
    expect(bounty).toEqual({ amount: 2, viewers: 0, commenters: 0, likes: 20, follows: 5 });
  });

  it('leaves the keys off when only views and comments pay', () => {
    const { streamInfo } = buildStreamInfo({ ...base, w2eViews: '10', w2eComments: '3' });
    expect(streamInfo.addBountyFirstXViewers).toBe(10);
    expect(streamInfo.addBountyFirstXLikes).toBeUndefined();
    expect(streamInfo.addBountyFirstXFollows).toBeUndefined();
  });

  it('writes no bounty when every count is zero', () => {
    const { streamInfo, bounty } = buildStreamInfo({ ...base, w2eLikes: '0', w2eFollows: '' });
    expect(streamInfo.isAddBounty).toBe(false);
    expect(bounty).toBeNull();
  });
});
