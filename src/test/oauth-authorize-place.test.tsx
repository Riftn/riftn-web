import type React from 'react';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';

const describeRequest = vi.hoisted(() => vi.fn());
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, words?: { place?: string }) => (words?.place ? `${key}:${words.place}` : key) }) }));
vi.mock('@/components/app/page-kit/PageKit', () => ({
  PageSection: ({ children }: { children?: React.ReactNode }) => <section>{children}</section>,
  PageRowsLoading: () => null,
}));
vi.mock('@/components/SEOHead', () => ({ SEOHead: () => null }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: true, user: { username: 'sam' } }) }));
vi.mock('@/lib/api/dehub/mastodon-apps', () => ({
  AUTHORIZE_PARAMS: ['client_id'], approveAuthorizeRequest: vi.fn(), describeAuthorizeRequest: describeRequest,
}));
import OAuthAuthorizePage from '@/pages/OAuthAuthorizePage';

const PLACE = /mastodonApps\.authSendsTo:/;
const open = async (redirectUri: string, outOfBand = false) => {
  describeRequest.mockResolvedValue({ name: 'Riftn Support', website: null, scopes: ['read'], redirectUri, outOfBand });
  render(<MemoryRouter initialEntries={['/oauth/authorize?client_id=1']}><OAuthAuthorizePage /></MemoryRouter>);
  await waitFor(() => screen.getByText('mastodonApps.allow'));
};
afterEach(cleanup);

it.each([
  ['https://login.example.com/callback?x=1', 'login.example.com'],
  ['ivory://oauth', 'ivory://'],
])('says that %s goes to %s', async (redirectUri, place) => {
  await open(redirectUri);
  expect(screen.getByText(PLACE).textContent).toBe(`mastodonApps.authSendsTo:${place}`);
});

it('says nothing about a place when the code is only shown', async () => {
  await open('urn:ietf:wg:oauth:2.0:oob', true);
  expect(screen.queryByText(PLACE)).toBeNull();
});
