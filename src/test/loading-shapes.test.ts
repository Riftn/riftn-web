import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * A list, a sheet or a page that is on its way shows the shape of what comes
 * (PageRowsLoading, PageTilesLoading), not one wheel in the middle of nothing.
 * A wheel stays for something being done to a picture that is already there.
 */
const ALLOWED = [
  // On top of a picture or a video.
  'components/app/cards/PostSwipeSlide.tsx',
  'components/app/cards/VideoSlide.tsx',
  'components/app/communities/CommunityHeader.tsx',
  'components/app/creator/flow/PublicFlowViewer.tsx',
  'components/app/creator/flow/nodes/ImageGenNode.tsx',
  'components/app/creator/flow/nodes/VideoGenNode.tsx',
  'components/app/live/costream/CoStreamGuestRoom.tsx',
  'components/app/modals/EditPostCover.tsx',
  'components/app/spaces/StageRadioPanel.tsx',
  'components/app/tv/TVSurf.tsx',
  'pages/ArcadeGamePage.tsx',
  // Older messages arriving above the ones on screen, a note opening, a payment being made.
  'components/app/chat/DirectMessageChat.tsx',
  'components/app/chat/NotesRow.tsx',
  'pages/app/PostInfoPage.tsx',
];
const LONE = /<(div|p|li|section|main)\b([^<>]*?)>\s*<(?:Loader2|RefreshCw|span|div)\b[^<>]*animate-spin[^<>]*\/>\s*<\/\1>/g;

describe('loading', () => {
  it('has the shape of what is coming, not a lone wheel', () => {
    const lone = readdirSync('src', { recursive: true, encoding: 'utf8' })
      .map((file) => file.split('\\').join('/'))
      .filter((file) => file.endsWith('.tsx') && !file.includes('test'))
      .filter((file) => [...readFileSync(`src/${file}`, 'utf8').matchAll(LONE)].some((m) => /justify-center|text-center/.test(m[2])))
      .sort();
    expect(lone.filter((file) => !ALLOWED.includes(file))).toEqual([]);
  });
});
