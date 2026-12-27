import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useAppTheme } from '@/contexts/ThemeContext';
import { useUserPreferences } from '@/contexts/UserPreferencesContext';
import { festiveInviteDue, markWinterNoticeSeen, winterNoticeDue } from '@/lib/default-theme';

const DELAY_MS = 2_500;
const STAY_MS = 15_000;

/**
 * Once per device: tells people who got Winter Drops as the default that it
 * is on, with a button back to System, and asks people on a theme they picked
 * to get festive. Anyone who picked Winter never sees either.
 */
export function WinterDefaultToast() {
  const { t } = useTranslation();
  const { themeChoice, setTheme } = useAppTheme();
  const { isAuthenticated, isLoading } = useAuth();
  const hydrated = useUserPreferences()?.hydrated ?? false;
  // A signed-in account may still bring its own theme.
  const ready = !isLoading && (!isAuthenticated || hydrated);

  useEffect(() => {
    const due = () => (themeChoice === 'winter' ? winterNoticeDue(isAuthenticated) : festiveInviteDue(themeChoice));
    if (!ready || !due() || window.self !== window.top || 'ReactNativeWebView' in window) return;
    const timer = window.setInterval(() => {
      if (!due()) { window.clearInterval(timer); return; }
      // Wait out the December intro, the Arcade street, sign-in sheets and other dialogs.
      if (document.hidden || document.querySelector('[role="dialog"], [role="alertdialog"], .riftn-xmas-intro, [data-arcade-street], [data-arcade-night]')) return;
      window.clearInterval(timer);
      markWinterNoticeSeen();
      if (themeChoice !== 'winter') {
        void import('./FestiveInviteToast').then((m) => m.showFestiveInviteToast(themeChoice, setTheme)).catch(() => undefined);
        return;
      }
      toast(t('winterDefault.title', { defaultValue: 'Riftn has a new look for Christmas' }), {
        id: 'winter-default',
        description: t('winterDefault.body', { defaultValue: 'Winter Drops is on. Change it any time in Settings.' }),
        duration: STAY_MS,
        action: { label: t('winterDefault.turnOff', { defaultValue: 'Turn off' }), onClick: () => setTheme('system') },
      });
    }, DELAY_MS);
    return () => window.clearInterval(timer);
  }, [isAuthenticated, ready, setTheme, t, themeChoice]);

  return null;
}
