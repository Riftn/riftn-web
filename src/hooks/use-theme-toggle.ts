import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/contexts/ThemeContext';

// The rail and Settings can both trigger a round trip in the same session.
let previousDark = 'system';

export function useThemeToggle() {
  const { themeChoice, setTheme } = useAppTheme();
  const { t } = useTranslation();
  const light = themeChoice === 'light' || themeChoice === 'system-light';
  const label = light ? t('common.darkMode', 'Dark mode') : t('common.lightMode', 'Light mode');
  function toggle() {
    if (light) {
      setTheme(themeChoice === 'light' ? 'minimal' : previousDark);
      return;
    }
    if (themeChoice !== 'minimal') previousDark = themeChoice;
    setTheme(themeChoice === 'minimal' ? 'light' : 'system-light');
  }
  return { light, label, toggle };
}
