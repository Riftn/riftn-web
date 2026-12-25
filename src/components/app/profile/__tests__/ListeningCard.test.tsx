import { describe, expect, it, afterEach } from 'vitest';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ListeningCard } from '../ListeningCard';
import { _resetNowPlayingForTests, listenStart } from '@/lib/now-playing';

describe('ListeningCard', () => {
  afterEach(() => _resetNowPlayingForTests());

  it("opens someone else's profile while this device plays music without a render loop", () => {
    listenStart('card', { kind: 'song', id: '7', title: 'Night drive', artist: 'A' }, { position: 3, duration: 200 });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, enabled: false } } });
    expect(() =>
      render(
        <QueryClientProvider client={qc}>
          <MemoryRouter>
            <ListeningCard address="0xabc" isOwn={false} />
          </MemoryRouter>
        </QueryClientProvider>,
      ),
    ).not.toThrow();
  });
});
