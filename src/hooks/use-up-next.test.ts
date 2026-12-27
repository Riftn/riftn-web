import { describe, expect, it, vi } from 'vitest';

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({}) }));
vi.mock('@/hooks/use-home-post-filter', () => ({ useHomePostFilter: () => () => true }));

import { songsAfter } from '@/hooks/use-up-next';

const chart = ['1', '2', '3'].map(tokenId => ({ tokenId, audioUrl: `${tokenId}.mp3`, title: tokenId, artist: 'nick' }));
const ids = (tokenId: string) => songsAfter(chart, tokenId).map(track => track.tokenId);

describe('songsAfter', () => {
  it('carries on down the chart and round to the top', () => {
    expect(ids('2')).toEqual(['3', '1']);
  });
  it('gives the whole chart to a song that is not in it', () => {
    expect(ids('99')).toEqual(['1', '2', '3']);
  });
});
