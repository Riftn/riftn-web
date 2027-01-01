import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { HazyNightsBackground } from '@/components/app/HazyNightsBackground';
import { SwarmsBackground } from '@/components/app/SwarmsBackground';
import { NebulaBackground } from '@/components/ui/NebulaBackground';

const look = vi.hoisted(() => ({ theme: 'hazy' }));

vi.mock('@/contexts/ThemeContext', () => ({
  DEFAULT_THEME_HUES: { cosmic: 260, hazy: 260, swarms: 260 },
  useAppTheme: () => ({ theme: look.theme, themeHues: {}, brandColors: [] }),
}));
vi.mock('three', async importOriginal => {
  const actual = await importOriginal<typeof import('three')>();
  return { ...actual, WebGLRenderer: vi.fn(function () { throw new TypeError('e is not a function'); }) };
});

beforeEach(() => vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false }))));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it.each([
  ['cosmic', NebulaBackground],
  ['hazy', HazyNightsBackground],
  ['swarms', SwarmsBackground],
] as const)('keeps the page up in a browser with 3D graphics off (%s)', (theme, Background) => {
  look.theme = theme;
  const page = render(<main><Background /><h1>Home</h1></main>);
  expect(page.getByRole('heading')).toHaveTextContent('Home');
  page.unmount();
});
