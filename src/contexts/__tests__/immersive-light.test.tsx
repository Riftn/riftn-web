import { MemoryRouter } from 'react-router-dom';
import { ImmersiveStandalone } from '@/components/app/navigation/ImmersiveStandalone';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { ThemeProvider, useAppTheme } from '../ThemeContext';
import { ThemeFamilyPicker } from '@/components/app/settings/ThemeFamilyPicker';
import { useThemeToggle } from '@/hooks/use-theme-toggle';
import { usesRoundProfileAvatar } from '@/lib/theme-light';

vi.mock('@/lib/theme-curtain', () => ({ isSwitchingTheme: () => false, switchBehindCurtain: (_label: string, _ready: unknown, change: () => void) => change() }));
vi.mock('@/contexts/UserPreferencesContext', () => ({ useSyncedPreference: () => ({ push: vi.fn() }) }));
vi.mock('@/lib/theme-css', () => ({ loadThemeCss: () => null }));
vi.mock('@/hooks/use-is-desktop', () => ({ useIsDesktopViewport: () => true }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (_key: string, label: string) => label }) }));
vi.mock('@/components/app/settings/ThemePreviewCard', () => ({
  ThemePreviewCard: ({ value, onSelect }: { value: string; onSelect: () => void }) =>
    <button onClick={onSelect}>{value}</button>,
}));

const choices = ['system', 'system-light', 'immersive', 'immersive-light', 'scroller', 'scroller-light'];

it('keeps Immersive selected through tone changes, media holds and restoration', () => {
  localStorage.clear();
  let release!: () => void;
  function Appearance() {
    const { themeChoice, setTheme, holdDarkSurface } = useAppTheme();
    const mode = useThemeToggle();
    return <>
      <ThemeFamilyPicker choices={choices} choice={themeChoice} onChange={setTheme} />
      <button onClick={mode.toggle}>Toggle</button>
      <button onClick={() => { release = holdDarkSurface(); }}>Media</button>
    </>;
  }
  const mount = () => render(<ThemeProvider><Appearance /></ThemeProvider>);
  const click = (name: string) => fireEvent.click(screen.getByText(name));
  const root = document.documentElement;
  const app = mount();
  expect(root.dataset.theme).toBe('winter');
  click('immersive');
  expect(root.dataset.systemTone).toBe('dark');
  click('Light mode');
  expect(root.dataset.theme).toBe('immersive');
  expect(root.dataset.systemTone).toBe('light');
  expect(usesRoundProfileAvatar('immersive-light')).toBe(true);
  click('Media');
  expect(root.dataset.systemTone).toBe('dark');
  expect(localStorage.getItem('dehub.theme')).toBe('immersive-light');
  act(() => release());
  expect(root.dataset.systemTone).toBe('light');
  app.unmount();
  const restored = mount();
  expect(screen.getByText('Light mode').getAttribute('aria-pressed')).toBe('true');
  expect(root.dataset.theme).toBe('immersive');
  click('scroller-light');
  expect(root.dataset.theme).toBe('scroller');
  click('Toggle');
  expect(localStorage.getItem('dehub.theme')).toBe('scroller');
  click('immersive');
  click('Toggle');
  expect(localStorage.getItem('dehub.theme')).toBe('immersive-light');
  click('Dark mode');
  expect(localStorage.getItem('dehub.theme')).toBe('immersive');
  restored.unmount();
});

it('leaves standalone readers in control and restores light navigation on exit', () => {
  localStorage.setItem('dehub.theme', 'immersive-light');
  const route = (pathname: string) => (
    <MemoryRouter><ThemeProvider><ImmersiveStandalone pathname={pathname} /></ThemeProvider></MemoryRouter>
  );
  const root = document.documentElement;
  const app = render(route('/docs/overview'));
  expect(root.dataset.imStandalone).toBe('reader');
  expect(root.dataset.systemTone).toBe('dark');
  expect(localStorage.getItem('dehub.theme')).toBe('immersive-light');
  app.rerender(route('/app'));
  expect(root.dataset.imStandalone).toBeUndefined();
  expect(root.dataset.systemTone).toBe('light');
  app.unmount();
  localStorage.clear();
});
