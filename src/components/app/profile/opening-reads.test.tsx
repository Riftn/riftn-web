import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { act } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ token: null as string | null, kids: false, asked: [] as string[], given: undefined as unknown }));
const named = (name: string) => (...args: unknown[]) => ({ queryKey: [name, ...args], queryFn: async () => { state.asked.push([name, ...args].join(' ')); return 1; } });
vi.mock('@/components/app/pet/profile-pet', () => ({ creatorPetQuery: named('pet'), useCreatorPet: vi.fn() }));
vi.mock('@/components/app/profile/badge-panel', () => ({ badgePanelReady: () => true, loadBadgePanel: async () => {} }));
vi.mock('@/hooks/use-communities', () => ({ pinnedCommunitiesQuery: named('pinned'), usePinnedCommunities: vi.fn() }));
vi.mock('@/hooks/use-dehub-profile', () => ({ setOpeningReads: (reads: unknown) => { state.given = reads; } }));
vi.mock('@/hooks/use-milestones', () => ({ milestonesQuery: named('milestones'), useMilestones: vi.fn() }));
vi.mock('@/hooks/use-mutual-followers', () => ({ mutualFollowersQuery: named('mutuals'), useMutualFollowers: vi.fn() }));
vi.mock('@/hooks/use-profile-content-counts', () => ({ profileContentCountsQuery: named('counts') }));
vi.mock('@/hooks/use-story-highlights', () => ({ storyHighlightsQuery: named('highlights'), useStoryHighlights: vi.fn() }));
vi.mock('@/lib/api/dehub', () => ({ getAuthToken: () => state.token }));
vi.mock('@/lib/user-reposts', () => ({ userRepostsQuery: named('reposts'), userProposalRepostsQuery: named('proposals') }));
vi.mock('@/lib/kids-mode-lock', () => ({ isKidsModeLocked: () => state.kids }));
const { readOpening, useShapeFirst } = await import('./opening-reads');

beforeEach(() => { state.token = null; state.kids = false; state.asked.length = 0; });

it('asks for everything above the tabs, without the people a visitor follows', async () => {
  readOpening(new QueryClient(), '0xaa', undefined);
  await vi.waitFor(() => expect(state.asked).toEqual(['counts 0xaa', 'pinned 0xaa', 'milestones 0xaa', 'pet 0xaa', 'highlights 0xaa  false', 'reposts 0xaa', 'proposals 0xaa']));
});

it('asks as the member who is looking, with their own choice about mature stories', async () => {
  state.token = 'token';
  const client = new QueryClient();
  client.setQueryData(['dehub-profile', '0xme', undefined], { showMatureContent: true });
  readOpening(client, '0xaa', '0xme');
  await vi.waitFor(() => expect(state.asked).toHaveLength(8));
  expect(state.asked.slice(4, 6)).toEqual(['highlights 0xaa 0xme true', 'mutuals 0xme 0xaa']);
  state.kids = true;
  state.asked.length = 0;
  readOpening(client, '0xme', '0xme');
  await vi.waitFor(() => expect(state.asked).toHaveLength(7));
  expect(state.asked[4]).toBe('highlights 0xme 0xme false');
});

it('leaves the reposts for after the posts on a thin line', async () => {
  vi.stubGlobal('navigator', { connection: { downlink: 0.6 } });
  readOpening(new QueryClient(), '0xaa', undefined);
  await vi.waitFor(() => expect(state.asked).toHaveLength(5));
  expect(state.asked.join()).not.toContain('reposts');
  vi.unstubAllGlobals();
});

it('hands the reads to whoever answers the tap', () => {
  expect(state.given).toBe(readOpening);
});

let shown: string[] = [];
function Page() {
  shown.push(useShapeFirst() ? 'shape' : 'page');
  return <p>{shown.at(-1)}</p>;
}
/** What the page draws first when somebody taps on a person. */
async function open(client: QueryClient, go: (router: ReturnType<typeof createMemoryRouter>) => Promise<void>) {
  shown = [];
  const router = createMemoryRouter([{ path: '/', element: <p>feed</p> }, { path: '/:username', element: <Page /> }]);
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>);
  await act(() => go(router));
  await waitFor(() => expect(screen.getByText('page')).toBeTruthy());
  return shown[0];
}

it('answers a tap with the shape first', async () => {
  expect(await open(new QueryClient(), router => router.navigate('/mal'))).toBe('shape');
});

it('goes straight to a profile that was open before', async () => {
  const client = new QueryClient();
  client.setQueryData(['dehub-profile', 'mal', undefined], { walletAddress: '0xaa' });
  client.setQueryData(['milestones', '0xaa'], null);
  expect(await open(client, router => router.navigate('/mal'))).toBe('page');
});

it('leaves an opened link alone: its page is already drawn', async () => {
  shown = [];
  const router = createMemoryRouter([{ path: '/:username', element: <Page /> }], { initialEntries: ['/mal'] });
  render(<QueryClientProvider client={new QueryClient()}><RouterProvider router={router} /></QueryClientProvider>);
  expect(shown[0]).toBe('page');
});
