import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Router, UNSAFE_createBrowserHistory as createBrowserHistory, type Location, type NavigationType } from 'react-router-dom';
import { answerFirst } from '@/lib/answer-first';

type Place = { action: NavigationType; location: Location };

/**
 * The site's router: react-router's own BrowserRouter, with one difference.
 *
 * A tap that opens another page is answered first (the pressed button, the
 * menu that slides away) and the page is drawn right after that. Drawn inside
 * the tap, a slow phone stood still for half a second before anything moved.
 * The address changes with the tap as always; everything else that navigates
 * (Back, redirects, tabs that only change the query) shows at once.
 *
 * Never as a React transition: a page switch drawn in the background starts
 * over on every small update, which held Back up for seconds on busy phones.
 */
export function AppRouter({ children }: { children: ReactNode }) {
  const [history] = useState(() => createBrowserHistory({ v5Compat: true }));
  const [place, setPlace] = useState<Place>({ action: history.action as NavigationType, location: history.location });
  const shown = useRef(place.location.pathname);
  shown.current = place.location.pathname;

  useLayoutEffect(() => {
    let cancel: (() => void) | null = null;
    const stop = history.listen((next) => {
      cancel?.();
      cancel = null;
      const show = () => {
        cancel = null;
        setPlace({ action: next.action as NavigationType, location: next.location });
      };
      if (next.action === 'PUSH' && next.location.pathname !== shown.current) cancel = answerFirst(show);
      else show();
    });
    return () => {
      stop();
      cancel?.();
    };
  }, [history]);

  return (
    <Router location={place.location} navigationType={place.action} navigator={history} useTransitions={false}>
      {children}
    </Router>
  );
}
