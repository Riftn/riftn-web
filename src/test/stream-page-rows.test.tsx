import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import StreamPage from '@/pages/StreamPage';

let ready = false;
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => (ready ? key : ''), i18n: { resolvedLanguage: 'en' } }),
  Trans: () => null,
}));
vi.mock('@/components/SEOHead', () => ({ SEOHead: () => null }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: false, openLoginModal: () => undefined }) }));

/** The page's words arrive after it: rows keyed by their blank words were drawn twice once they did. */
it('shows each fact once when the words arrive after the page', () => {
  ready = false;
  const page = () => <MemoryRouter><StreamPage /></MemoryRouter>;
  const { container, rerender } = render(page());
  expect(container.querySelectorAll('ul > li')).toHaveLength(3);
  ready = true;
  rerender(page());
  expect(container.querySelectorAll('ul > li')).toHaveLength(3);
  expect(container.querySelectorAll('h3')).toHaveLength(11);
});
