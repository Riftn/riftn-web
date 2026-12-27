import { cleanup, render, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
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

// The phone has nothing better to do: the rows after the first screen follow at once.
beforeEach(() => {
  vi.stubGlobal('requestIdleCallback', (run: () => void) => window.setTimeout(run));
  vi.stubGlobal('cancelIdleCallback', (id: number) => window.clearTimeout(id));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

/** Every row in a test browser takes several seconds on a busy machine. */
const WHOLE_TABLE_MS = 30_000;

/** The page once its table is complete, and how many rows it opened with. */
async function open(address = '/compare') {
  const { container } = render(<MemoryRouter initialEntries={[address]}><ComparePage /></MemoryRouter>);
  const rows = () => container.querySelectorAll('[scope="row"]').length;
  const first = rows();
  await waitFor(() => expect(rows()).toBe(FEATURES.length), { timeout: 20_000, interval: 100 });
  return { html: container.innerHTML, first };
}

it('renders every category and feature across all platforms without paging, the first screen first', async () => {
  const { html, first } = await open();
  expect(first).toBe(16);
  expect(html.match(/<tbody/g)).toHaveLength(CATEGORIES.length);
  expect(html.match(/scope="row"/g)).toHaveLength(FEATURES.length);
  expect(html.match(/scope="col"/g)).toHaveLength(PLATFORMS.length + 2);
  expect(html.match(/<td /g)).toHaveLength((FEATURES.length + CATEGORIES.length) * (PLATFORMS.length + 1));
}, WHOLE_TABLE_MS);

it('sorts across categories without dropping rows or platform cells', async () => {
  const { html } = await open('/compare?sort=most');
  expect(html.match(/<tbody/g)).toHaveLength(1);
  expect(html.match(/scope="row"/g)).toHaveLength(FEATURES.length);
  expect(html.match(/<td /g)).toHaveLength(FEATURES.length * (PLATFORMS.length + 1));
}, WHOLE_TABLE_MS);
