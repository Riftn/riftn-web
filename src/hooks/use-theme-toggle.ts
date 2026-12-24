import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/contexts/ThemeContext';
import { LIGHT_PAIRS } from '@/lib/theme-light';

const DARK_OF: Record<string, string> = Object.fromEntries(
  Object.entries(LIGHT_PAIRS).map(([dark, light]) => [light, dark]),
);

/**
 * Light mode toggle. It only switches between the two halves of a theme that
 * has both (System, Minimal, Scroller, Immersive); `available` is false on every other
 * theme, which has no light mode, so the toggle is left out there.
 */
export function useThemeToggle() {
  const { themeChoice, setTheme } = useAppTheme();
  const { t } = useTranslation();
  const light = themeChoice in DARK_OF;
  const available = light || themeChoice in LIGHT_PAIRS;
  const label = light ? t('common.darkMode', 'Dark mode') : t('common.lightMode', 'Light mode');
  function toggle() {
    const next = light ? DARK_OF[themeChoice] : LIGHT_PAIRS[themeChoice];
    if (next) setTheme(next);
  }
  return { light, available, label, toggle };
}
