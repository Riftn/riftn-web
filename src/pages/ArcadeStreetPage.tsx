import { useCallback, useEffect } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { useArcadePlaces, type ArcadePlace } from '@/components/app/arcade/arcade-places';
import ArcadeStreet from '@/components/app/arcade/ArcadeStreet';
import { can3D } from '@/components/app/arcade/arcade-view';

type Bridge = { postMessage: (message: string) => void };

/**
 * The Arcade street by itself, for the phone app: it is shown inside the app's
 * own Arcade screen, which opens the games and people it names. In a browser
 * the address goes to the Arcade. `?without=a,b` leaves games out, `?top=` and
 * `?bottom=` keep the words clear of the phone's own bars.
 */
export default function ArcadeStreetPage() {
  const [params] = useSearchParams();
  const bridge = (window as Window & { ReactNativeWebView?: Bridge }).ReactNativeWebView;
  const say = useCallback((message: string) => bridge?.postMessage(message), [bridge]);
  const { places, pending } = useArcadePlaces(null);
  const without = params.get('without')?.split(',') ?? [];
  const able = can3D();
  const top = Number(params.get('top')) || 0, bottom = Number(params.get('bottom')) || 0;
  useEffect(() => {
    const { style } = document.documentElement;
    style.setProperty('--street-top', `${top}px`);
    style.setProperty('--street-bottom', `${bottom}px`);
  }, [top, bottom]);
  useEffect(() => { if (!able) say('arcade:list'); }, [able, say]);
  if (!bridge) return <Navigate to="/arcade" replace />;
  if (pending || !able) return <div className="fixed inset-0 bg-[#070912]" />;
  return (
    <ArcadeStreet
      // The native bridge only accepts game slugs installed in the app.
      places={places.filter((place) => !place.external && !place.listing?.hidden && !without.includes(place.id))}
      onList={() => say('arcade:list')}
      onFailed={() => say('arcade:list')}
      onBack={() => say('arcade:back')}
      // Apps from before the portal only know the way back.
      onHome={() => say(params.get('home') ? 'arcade:home' : 'arcade:back')}
      onReady={() => say('arcade:ready')}
      open={(what: 'game' | 'person', place: ArcadePlace, href: string) => say(what === 'game' ? `arcade:game:${place.id}:${href}` : `arcade:person:${place.maker.username ?? place.maker.profileUrl ?? ''}`)}
    />
  );
}
