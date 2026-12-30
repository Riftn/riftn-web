import { act, render } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { SEOHead } from '@/components/SEOHead';
import { localizedPageUrl, publicPageLanguages } from '@/lib/seo/public-locales';

vi.mock('@/hooks/usePublicPageLocale', () => ({
  usePublicPageLocale: () => ({ route: '/', language: 'es', localized: true }),
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const links = () => Array.from(document.head.querySelectorAll<HTMLLinkElement>('link[hreflang]'));
const head = (title: string, noindex = false) => (
  <HelmetProvider><MemoryRouter><SEOHead title={title} noindex={noindex} /></MemoryRouter></HelmetProvider>
);

afterEach(() => {
  delete document.documentElement.dataset.phoneWelcome;
  vi.unstubAllGlobals();
  document.head.querySelectorAll('link[hreflang], meta[property^="og:locale"]').forEach(node => node.remove());
});

it('keeps localized alternates intact across title updates', () => {
  const view = render(head('Home'));
  const original = links();
  const languages = ['en', ...publicPageLanguages('/'), 'x-default'];
  expect(original.map(link => link.href)).toEqual(languages.map(code => localizedPageUrl('/', code)));
  expect(document.head.querySelector('meta[property="og:locale"]')?.getAttribute('content')).toBe('es_ES');
  view.rerender(head('New title'));
  expect(links()[0]).toBe(original[0]);
});

it('cancels a pending phone welcome write when indexing changes', async () => {
  document.documentElement.dataset.phoneWelcome = 'on';
  vi.stubGlobal('IntersectionObserver', class {});
  const turns: Array<() => void> = [];
  vi.stubGlobal('scheduler', { yield: () => new Promise<void>(resolve => turns.push(resolve)) });
  const view = render(head('Home'));
  view.rerender(head('Private', true));
  expect(turns).toHaveLength(2);
  await act(async () => { turns[0](); });
  expect(links()).toHaveLength(0);
  await act(async () => { turns[1](); });
  expect(links()).toHaveLength(0);
});
