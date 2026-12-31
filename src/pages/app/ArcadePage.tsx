/**
 * Arcade Page
 * ===========
 * The front door to every playable game, at `/arcade`: a street at night where
 * each game is a building with its maker's name on it. Walk along it, stop in
 * front of one and go in. `?view=list` is the same games as a plain list, which
 * is also what a device without 3D gets.
 */

import { lazy, Suspense, useContext, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { SEOHead } from '@/components/SEOHead';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { ArcadeSubmissionForm } from '@/components/app/arcade/ArcadeSubmissionForm';
import { useArcadePlaces } from '@/components/app/arcade/arcade-places';
import { PageBody, PageIsland } from '@/components/app/page-kit/PageKit';
import { ArcadeListLoading } from '@/components/app/arcade/ArcadeListLoading';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { CachedPageActiveContext } from '@/contexts/CachedPageActiveContext';
import { ARCADE_GAMES } from '@/config/arcade-games';
import { ArcadeNight } from '@/components/app/arcade/ArcadeNight';
import { can3D, preferList, prefersList } from '@/components/app/arcade/arcade-view';

const ArcadeList = lazy(() => import('@/components/app/arcade/ArcadeList'));
const ArcadeStreet = lazy(() => import('@/components/app/arcade/ArcadeStreet'));
const MakeGame = lazy(() => import('@/components/app/arcade/ArcadeStreet').then((street) => ({ default: street.MakeGame })));

export default function ArcadePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const change = (name: string, value: string | null) => setSearchParams((previous) => {
    const next = new URLSearchParams(previous);
    if (value === null) next.delete(name); else next.set(name, value);
    return next;
  });
  const { walletAddress } = useAuth();
  const wallet = walletAddress?.toLowerCase() ?? null;
  const { places, pending, failed } = useArcadePlaces(wallet);
  // The street lets go of the graphics card while a game is being played.
  const active = useContext(CachedPageActiveContext);
  const [flat, setFlat] = useState(() => !can3D());
  const asked = searchParams.get('view');
  const list = flat || asked === 'list' || (asked !== 'street' && prefersList());
  const show = (view: 'list' | 'street') => {
    if (view === 'street') setFlat(false);
    preferList(view === 'list');
    change('view', view === 'list' ? 'list' : null);
  };

  return (
    <div className="min-h-screen">
      <SEOHead
        title={t('arcade.seoTitle')}
        description={t('arcade.seoDescription')}
        // The same card CLOUDFLARE_WORKER_SEO.js serves crawlers for /arcade.
        // Both variants must name one image: the worker declares it 1200x630,
        // and a scraper that ran the SPA instead would inherit that claim for
        // whatever this said.
        image="https://riftn.com/og/arcade.jpg"
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: 'Riftn Arcade',
          url: 'https://riftn.com/arcade',
          hasPart: ARCADE_GAMES.map((game) => ({
            '@type': 'VideoGame',
            name: game.title,
            description: game.tagline,
            url: `https://riftn.com/arcade/${game.slug}`,
            image: `https://riftn.com${game.art}`,
            applicationCategory: 'Game',
            gamePlatform: 'Web browser',
            operatingSystem: 'Any',
          })),
        }}
      />

      {list ? (
        <>
          <PageIsland
            className="mx-auto max-w-6xl"
            icon="arcade"
            title={t('arcade.title')}
            actions={<Suspense fallback={null}><MakeGame onSubmit={() => change('submit', '1')} /></Suspense>}
          />
          <PageBody className="mx-auto max-w-6xl">
            {can3D() && <Button type="button" variant="secondary" className="mb-4 min-h-11" onClick={() => show('street')}>{t('arcade.walkStreet', 'Walk the street')}</Button>}
            <Suspense fallback={<ArcadeListLoading />}><ArcadeList places={places} pending={pending} failed={failed} wallet={wallet} /></Suspense>
          </PageBody>
        </>
      ) : active && (pending ? <ArcadeNight /> : (
        <ErrorBoundary compact label="ArcadeStreet" fallback={null} onError={() => setFlat(true)}>
          <Suspense fallback={<ArcadeNight />}>
            <ArcadeStreet places={places.filter((place) => !place.listing?.hidden)} wallet={wallet} onList={() => show('list')} onHome={() => navigate('/app')} onFailed={() => setFlat(true)}>
              <MakeGame onSubmit={() => change('submit', '1')} />
            </ArcadeStreet>
          </Suspense>
        </ErrorBoundary>
      ))}
      {searchParams.get('submit') === '1' && <ArcadeSubmissionForm onClose={() => change('submit', null)} />}
    </div>
  );
}
