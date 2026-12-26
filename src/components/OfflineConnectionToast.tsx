import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { RTL_LANGUAGES } from '@/i18n';
import titles from '@/i18n/offline-connection-titles.json';
import { resolveLanguage } from '@/lib/user-language-store';

const OFFLINE_DEBOUNCE_MS = 4000;
/** Long enough to read. It lies over the page's header, so it does not stay there. */
const SHOWN_MS = 5000;
const titlesByLanguage: Record<string, string> = titles;
const hasTitle = (code: string) => Object.prototype.hasOwnProperty.call(titlesByLanguage, code);

function WifiOffGlyph() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-3.5 w-3.5 flex-none" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20h.01M8.5 16.43a5 5 0 0 1 7 0M2 8.82a15 15 0 0 1 4.17-2.65M10.66 5c4.01-.36 8.14.9 11.34 3.76M16.85 11.25a10 10 0 0 1 2.22 1.68M5 13a10 10 0 0 1 5.24-2.76M2 2l20 20" />
    </svg>
  );
}

/**
 * A slim pill at the top of the screen when the device has really gone offline
 * (4 s of no network, so a Wi-Fi handoff never shows it). Nothing is blocked:
 * loaded videos keep playing and pick up again by themselves when the
 * connection comes back, and a page that cannot load says so itself. Bundled copy, because the first offline visit may
 * have no cached locale pack.
 */
export function OfflineConnectionToast() {
  const { pathname } = useLocation();
  const isStreamOverlay = pathname.startsWith('/overlay/');
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    if (isStreamOverlay) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      setOffline(!navigator.onLine);
      if (!navigator.onLine) timer = setTimeout(() => setOffline(false), SHOWN_MS);
    };
    const onOffline = () => {
      clearTimeout(timer);
      timer = setTimeout(check, OFFLINE_DEBOUNCE_MS);
    };
    const onOnline = () => {
      clearTimeout(timer);
      setOffline(false);
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    check();
    return () => {
      clearTimeout(timer);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [isStreamOverlay]);

  if (isStreamOverlay) return null;
  const requested = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('hl')?.toLowerCase() : undefined;
  const language = requested && hasTitle(requested) ? requested : resolveLanguage();
  const code = hasTitle(language) ? language : 'en';

  return (
    <div
      data-offline-pill
      role="status"
      aria-hidden={!offline}
      dir={RTL_LANGUAGES.has(code) ? 'rtl' : 'ltr'}
      lang={code.replace('_', '-')}
      className={`pointer-events-none fixed left-1/2 z-[10000] flex h-7 max-w-[calc(100vw-32px)] -translate-x-1/2 items-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold transition-[opacity,transform] duration-200 motion-reduce:transition-none ${offline ? 'translate-y-0 opacity-100 ease-out' : '-translate-y-2 opacity-0 ease-in'}`}
      style={{ top: 'calc(env(safe-area-inset-top, 0px) + 8px)' }}
    >
      <WifiOffGlyph />
      <span className="truncate">{titlesByLanguage[code]}</span>
    </div>
  );
}
