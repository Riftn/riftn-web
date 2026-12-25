import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { previewProfileImages, seedProfileCache } from '@/lib/profile-cache-seed';

describe('seedProfileCache', () => {
  it('keeps notification counts and an explicit false relationship for first paint', () => {
    const client = new QueryClient();

    seedProfileCache(client, {
      address: '0xactor',
      username: 'actor',
      displayName: 'Actor',
      followers: 0,
      following: 14,
      isFollowing: false,
      followsYou: true,
      isPending: false,
    }, '0xviewer');

    expect(client.getQueryData(['dehub-profile', 'actor', '0xviewer'])).toMatchObject({
      walletAddress: '0xactor',
      followers: 0,
      following: 14,
      isFollowing: false,
      followsYou: true,
      isPending: false,
    });
  });

  it('keys address-only notifications the same way as the profile route', () => {
    const client = new QueryClient();

    seedProfileCache(client, {
      address: '0xactor',
      followers: 3,
    });

    expect(client.getQueryData(['dehub-profile', '0xactor', undefined])).toMatchObject({
      walletAddress: '0xactor',
      followers: 3,
    });
  });
});

it('keeps upload previews on the edited profile in the current account', () => {
  const client = new QueryClient();
  const owner = ['dehub-profile', 'alice', '0xAA'];
  const other = ['dehub-profile', 'bob', '0xAA'];
  const switched = ['dehub-profile', 'alice', '0xbb'];
  client.setQueryData(owner, { walletAddress: '0xaa', avatarUrl: 'old' });
  client.setQueryData(other, { walletAddress: '0xbb', avatarUrl: 'other' });
  client.setQueryData(switched, { walletAddress: '0xaa', avatarUrl: 'public' });
  previewProfileImages(client, '0xAa', { avatarUrl: 'blob:preview' });
  expect(client.getQueryData(owner)).toMatchObject({ avatarUrl: 'blob:preview' });
  expect(client.getQueryData(other)).toMatchObject({ avatarUrl: 'other' });
  expect(client.getQueryData(switched)).toMatchObject({ avatarUrl: 'public' });
  seedProfileCache(client, { address: '0xaa', username: 'alice', avatarUrl: 'blob:preview' }, '0xAA');
  expect(client.getQueryData(['dehub-profile', 'alice', undefined])).toMatchObject({ avatarUrl: undefined });
});
