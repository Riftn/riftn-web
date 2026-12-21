import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { CATEGORIES, FEATURES, PLATFORMS } from '@/data/platform-comparison';
import ComparePage from '@/pages/app/ComparePage';

vi.mock('@/contexts/ThemeContext', () => ({ useAppTheme: () => ({ theme: 'system' }) }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    i18n: { language: 'en' },
    t: (key: string, options: { defaultValue?: string }) => options.defaultValue ?? key,
  }),
}));
vi.mock('@/components/SEOHead', () => ({ SEOHead: () => null }));
vi.mock('@/components/app/page-kit/PageKit', () => {
  const wrapper = ({ children }: { children: React.ReactNode }) => children;
  return { PageBody: wrapper, PageIsland: wrapper, PageSection: wrapper, PageEmpty: wrapper, KitButton: wrapper };
});

it('renders every category and feature across all platforms without paging', () => {
  const html = renderToStaticMarkup(<MemoryRouter><ComparePage /></MemoryRouter>);
  expect(html.match(/<tbody/g)).toHaveLength(CATEGORIES.length);
  expect(html.match(/scope="row"/g)).toHaveLength(FEATURES.length);
  expect(html.match(/scope="col"/g)).toHaveLength(PLATFORMS.length + 2);
  expect(html.match(/<td /g)).toHaveLength((FEATURES.length + CATEGORIES.length) * (PLATFORMS.length + 1));
});

it('sorts across categories without dropping rows or platform cells', () => {
  const html = renderToStaticMarkup(<MemoryRouter initialEntries={['/compare?sort=most']}><ComparePage /></MemoryRouter>);
  expect(html.match(/<tbody/g)).toHaveLength(1);
  expect(html.match(/scope="row"/g)).toHaveLength(FEATURES.length);
  expect(html.match(/<td /g)).toHaveLength(FEATURES.length * (PLATFORMS.length + 1));
});
