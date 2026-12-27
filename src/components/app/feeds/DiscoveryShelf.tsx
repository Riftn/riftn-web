import { lazy } from 'react';

const Games = lazy(() => import('./GamesCarousel'));
const Members = lazy(() => import('../NewMembersCarousel').then(m => ({ default: m.NewMembersCarousel })));
const Suggestions = lazy(() => import('../mobile/MobileWhoToFollowCarousel').then(m => ({ default: m.MobileWhoToFollowCarousel })));
const Leaderboard = lazy(() => import('./LeaderboardCarousel'));

export function DiscoveryShelf({ kind }: { kind: 'games' | 'members' | 'suggestions' | 'leaderboard' }) {
  const Shelf = { games: Games, members: Members, suggestions: Suggestions, leaderboard: Leaderboard }[kind];
  return <Shelf />;
}
