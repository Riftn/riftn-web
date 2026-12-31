import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import FeaturesPage from '@/pages/app/FeaturesPage';
import { DEFAULT_BAR_IDS, MobileBottomNav } from './MobileBottomNav';
import { setPostingCommunity } from '@/lib/posting-community';
import { warmPostComposer } from '@/lib/preload-post-composer';
const prefs = vi.hoisted(() => ({ theme: 'system', shortsEnabled: true, guest: false, order: [] as string[] }));
vi.mock('@/contexts/ThemeContext', async importOriginal => ({
  ...await importOriginal<typeof import('@/contexts/ThemeContext')>(),
  useAppTheme: () => ({ theme: prefs.theme, themeChoice: prefs.theme }),
}));
vi.mock('@/contexts/ShortsEnabledContext', () => ({ useShortsEnabled: () => prefs }));
vi.mock('@/contexts/AuthContext', async () => ({ AuthContext: (await import('react')).createContext(null), useAuth: () => ({ isAuthenticated: !prefs.guest }) }));
vi.mock('@/contexts/StageContext', () => ({ useStage: () => ({}) }));
vi.mock('./spaces/StageNavChip', () => ({ StageNavChip: () => null }));
vi.mock('./AuthPrompt', () => ({ AuthPrompt: () => null }));
vi.mock('@/lib/preload-post-composer', () => ({ warmPostComposer: vi.fn() }));
vi.mock('@/features/post/PostModal', () => ({ PostModal: ({ initialCategory }: { initialCategory?: string }) => <div role="dialog">Post {initialCategory}</div> }));
vi.mock('@/hooks/use-nav-order', () => ({ useNavOrderEditor: () => ({ order: [] }) }));
vi.mock('@/hooks/use-drag-reorder', () => ({ useDragReorder: () => ({ order: prefs.order, itemProps: () => ({ style: {} }) }) }));
vi.mock('@/lib/dm-unread-store', () => ({ useDmUnreadCount: () => 0 }));
vi.mock('@/hooks/use-public-chat-unread', () => ({ usePublicChatMenuCount: () => 0 }));
vi.mock('@/hooks/use-notifications', () => ({ useUnreadNotificationCount: () => ({}) }));
vi.mock('@/hooks/use-custom-notifications', () => ({ useCustomUnreadCount: () => ({}) }));
vi.mock('@/lib/route-preload', () => ({ preloadRoute: vi.fn() }));
vi.mock('@/components/app/war/WarHudIcon', () => ({ ThemedIcon: () => null, BrandIcon: () => null }));

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} });
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() });
});
afterAll(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
});

function LocationProbe() {
  return <output aria-label="Current search">{useLocation().search}</output>;
}

it.each(['/build', '/build/'])('routes Create to the request composer from %s', path => {
  render(<MemoryRouter initialEntries={[path + '?tab=shipped&id=42']}><MobileBottomNav /><LocationProbe /></MemoryRouter>);
  const create = screen.getByRole('button');
  fireEvent.focus(create);
  fireEvent.click(create);
  expect(screen.getByRole('status', { name: 'Current search' })).toHaveTextContent('tab=shipped&id=42&compose=request');
  expect(warmPostComposer).not.toHaveBeenCalled();
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('opens the post composer on Home', async () => {
  render(<MemoryRouter initialEntries={['/app']}><MobileBottomNav /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Create post' }));
  expect(await screen.findByRole('dialog')).toHaveTextContent('Post');
});

it('posts into the community whose page is open', async () => {
  const leave = setPostingCommunity('deso');
  try {
    render(<MemoryRouter initialEntries={['/app/communities/deso']}><MobileBottomNav /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'Create post' }));
    expect(await screen.findByRole('dialog')).toHaveTextContent('Post deso');
  } finally {
    leave();
  }
});

vi.mock('@/components/SEOHead', () => ({ SEOHead: () => null }));
vi.mock('@/components/app/features/TopBuildersCard', () => ({ TopBuildersCard: () => null }));
vi.mock('@/components/app/cards/ActionBar', () => ({ ActionBar: () => null }));
vi.mock('@/components/app/cards/CardHeader', () => ({ CardHeader: () => null }));
vi.mock('@/components/app/features/FeatureRequestComments', () => ({ FeatureRequestComments: () => null }));
vi.mock('@/components/app/feeds/FeedSwallowMotion', () => ({ FeedSwallowMotion: ({ children }: { children: React.ReactNode }) => children }));
vi.mock('@/hooks/use-wallet-profiles', () => ({ useWalletProfiles: () => ({}), useWalletProfilesState: () => ({ profiles: {}, waiting: () => false }) }));
vi.mock('@/hooks/use-feature-requests', () => ({
  useFeatureRequests: () => ({}), useShippedFeatures: () => ({}), useInProgressFeatures: () => ({}),
  useNotFeasibleFeatures: () => ({}), useOptionFeatures: () => ({}), useFeatureRequest: () => ({}), useUserVotes: () => ({}),
  useVoteFeatureRequest: () => ({}), useFeatureCounts: () => ({}), useSubmitFeatureRequest: () => ({}), usePrivateFeatureRequests: () => ({}), useFeatureRequestsByIds: () => ({}),
}));

it('takes a queued-board reader to the existing request field on every tap', () => {
  const client = new QueryClient();
  client.setQueryDefaults(['public-client-activity'], { enabled: false });
  const view = render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/build?tab=queued']}><FeaturesPage /><MobileBottomNav /><LocationProbe /></MemoryRouter>
    </QueryClientProvider>,
  );
  const field = view.container.querySelector('[data-feature-composer] textarea')!;
  expect(field).not.toBeVisible();
  const create = view.container.querySelector('[data-bottom-nav] [data-nav-create]')!.closest('button')!;
  for (let tap = 0; tap < 2; tap++) {
    create.focus();
    fireEvent.click(create);
    expect(field).toBeVisible();
    expect(field).toHaveFocus();
    expect(screen.getByRole('status', { name: 'Current search' })).toHaveTextContent('?tab=requests');
  }
});

it.each([
  ['scroller', true, '/app/notifications'],
  ['immersive', true, '/shorts'],
  ['immersive', false, '/app/explore'],
] as const)('uses the %s primary destinations with Shorts enabled = %s', (theme, enabled, second) => {
  prefs.theme = theme;
  prefs.shortsEnabled = enabled;
  try {
    const { container } = render(<MemoryRouter initialEntries={['/app']}><MobileBottomNav /></MemoryRouter>);
    const nav = container.querySelector('[data-media-nav] nav')!;
    const slots = Array.from(nav.querySelectorAll('a,button')).slice(0, 5);
    expect(slots.map(item => item.getAttribute('href'))).toEqual(['/app', second, null, '/app/messages', '/app/profile']);
    expect(slots[2].querySelector('[data-nav-create]')).toBeTruthy();
    expect(nav.querySelectorAll('.scroller-label')).toHaveLength(4);
  } finally {
    prefs.theme = 'system';
    prefs.shortsEnabled = true;
  }
});

it.each(['scroll', 'focus', 'touchMove', 'wheel'] as const)('keeps saved phone links live and draws the rest on %s', event => {
  const previous = location.href;
  history.replaceState(null, '', '/?hl=es');
  document.documentElement.dataset.phoneWelcome = 'on';
  prefs.guest = true;
  prefs.order = [...DEFAULT_BAR_IDS].reverse();
  try {
    const { container } = render(<MemoryRouter><MobileBottomNav /></MemoryRouter>);
    const links = container.querySelectorAll<HTMLAnchorElement>('[data-bottom-nav] a');
    expect(links).toHaveLength(DEFAULT_BAR_IDS.length);
    expect(links[0]).toHaveAttribute('href', '/app/ads');
    expect(links[0].querySelector('[data-nav-glyph]')).toBeTruthy();
    const last = links[links.length - 1];
    expect(last).toHaveAttribute('href', '/app');
    expect(last).toHaveAccessibleName();
    expect(last.querySelector('[data-nav-glyph]')).toBeNull();
    fireEvent[event](event === 'focus' ? last : last.parentElement!);
    expect(last.querySelector('[data-nav-glyph]')).toBeTruthy();
    expect(last.isConnected).toBe(true);
  } finally {
    prefs.guest = false;
    prefs.order = [];
    delete document.documentElement.dataset.phoneWelcome;
    history.replaceState(null, '', previous);
  }
});
