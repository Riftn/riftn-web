import { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { EMPTY_PROFILE_FILTERS, useDeHubUserContent } from '@/hooks/use-dehub-profile';
import { useIsMobile } from '@/hooks/use-mobile';
import { ProfileContentToolbar } from './ProfileContentToolbar';

vi.mock('@/hooks/use-mobile', () => ({ useIsMobile: vi.fn() }));

function ProfileSearch() {
  const [search, setSearch] = useState('');
  const feed = useDeHubUserContent({
    userId: 'creator', viewerAddress: 'viewer', search: useDebouncedValue(search, 350),
  });
  const rows = feed.data?.pages.flatMap(page => page.data) ?? [];
  return <>
    <ProfileContentToolbar
      sort="newest" search={search} filters={EMPTY_PROFILE_FILTERS} filtersOpen={false}
      onSortChange={vi.fn()} onSearchChange={setSearch} onFiltersChange={vi.fn()}
      onFiltersReset={vi.fn()} onFiltersOpenChange={vi.fn()} showPostType showViewToggle
      resultCount={rows.length} isLoading={feed.isLoading}
    />
    {rows.map(row => <div key={row.tokenId}>{row.description}</div>)}
  </>;
}

afterEach(() => vi.unstubAllGlobals());

it.each([true, false])('opens scoped profile search and excludes foreign posts and reposts (phone=%s)', async phone => {
  vi.mocked(useIsMobile).mockReturnValue(phone);
  const requests: URL[] = [];
  vi.stubGlobal('fetch', async (input: string) => {
    const url = new URL(input);
    requests.push(url);
    const result = url.searchParams.get('search') === 'Christmas' ? [
      { tokenId: 1, minter: 'CREATOR', description: 'Christmas original', isReposted: true },
      { tokenId: 2, minter: 'other', description: 'Christmas other' },
      { tokenId: 3, minter: 'creator', isRepost: true, description: 'Christmas repost' },
    ] : [];
    return Response.json({ result, pagination: { hasMore: false, totalCount: result.length } });
  });
  const client = new QueryClient();
  render(<MemoryRouter><QueryClientProvider client={client}><ProfileSearch /></QueryClientProvider></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: /searchThisChannel|Search this channel/i }));
  fireEvent.change(await screen.findByRole('searchbox'), { target: { value: 'Christmas' } });
  await waitFor(() => expect(screen.getByText('Christmas original')).toBeTruthy());
  const request = requests.find(url => url.searchParams.get('search') === 'Christmas');
  expect(request?.pathname).toBe('/api/feed');
  expect(request?.searchParams.get('minter')).toBe('creator');
  expect(screen.queryByText('Christmas other')).toBeNull();
  expect(screen.queryByText('Christmas repost')).toBeNull();
});
