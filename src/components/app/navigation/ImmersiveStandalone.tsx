import { useLayoutEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Back from '@/components/ui/cut-icons/back';
import { useAppTheme, useDarkSurface } from '@/contexts/ThemeContext';
import { useIsDesktopViewport } from '@/hooks/use-is-desktop';
import { immersiveDestination } from '@/lib/immersive-destinations';

// Standalone routes don't mount AppLayout. Keep their viewport, focus
// traps and provider boundaries intact, including direct entry and reload.
export function ImmersiveStandalone({ pathname }: { pathname: string }) {
  const { theme } = useAppTheme();
  const desktop = useIsDesktopViewport(theme === 'immersive');
  const navigate = useNavigate();
  const { t } = useTranslation();
  const target = theme === 'immersive' ? immersiveDestination(pathname) : null;
  const layout = target?.standalone ? target.layout : undefined;
  useDarkSurface(layout === 'reader');
  useLayoutEffect(() => {
    if (!layout) return;
    const root = document.documentElement;
    root.dataset.imStandalone = layout;
    return () => { delete root.dataset.imStandalone; };
  }, [layout]);
  if (!desktop || !layout || !target || /^\/(?:docs|guides)(?:\/|$)/.test(pathname)) return null;
  const label = t('copy.6aadac2f2b7a', { defaultValue: 'Go back' });
  return (
    <button data-im-return type="button" aria-label={label} title={label}
      onClick={() => window.history.state?.idx > 0 ? navigate(-1) : navigate(target.parent, { replace: true })}>
      <Back className="size-5" />
      <span>{label}</span>
    </button>
  );
}
