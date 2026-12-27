import { useId, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, Gamepad2, Play } from 'lucide-react';
import { useArcadePlaces } from '../arcade/arcade-places';

export default function GamesCarousel() {
  const headingId = useId();
  const { t } = useTranslation();
  const rail = useRef<HTMLDivElement>(null);
  const { places } = useArcadePlaces(null);
  const games = places.filter(place => !place.listing?.hidden);
  if (!games.length) return null;
  return (
    <section aria-labelledby={headingId} className="min-w-0">
      <div className="mb-3 flex items-center gap-2">
        <Gamepad2 aria-hidden size={22} />
        <h3 id={headingId} className="text-lg font-bold" translate="no">Riftn Games</h3>
        <Link to="/arcade" className="ms-auto px-2 text-sm font-medium hover:underline">{t('arcade.viewAll', 'View arcade')}</Link>
        {[-1, 1].map(step => (
          <button key={step} type="button" className="grid size-9 place-items-center rounded-full bg-current/5 hover:bg-white/15"
            aria-label={step < 0 ? t('common.previous', 'Previous') : t('common.next', 'Next')}
            onClick={() => {
              const el = rail.current;
              if (el) el.scrollBy({ left: step * el.clientWidth * 0.9, behavior: 'smooth' });
            }}>
            {step < 0 ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
          </button>
        ))}
      </div>
      <div ref={rail} className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 [scrollbar-width:none]">
        {games.map(game => (
          <Link key={game.id} to={game.href} className="group w-[clamp(200px,24%,360px)] shrink-0 snap-start rounded-xl focus-visible:outline-offset-[-2px]">
            <div className="relative aspect-video overflow-hidden rounded-xl">
              <img src={game.art} alt="" loading="lazy" decoding="async" className="size-full object-cover motion-safe:transition-transform group-hover:scale-105"
                style={game.focus && { objectPosition: `${game.focus[0] * 100}% ${game.focus[1] * 100}%` }} />
              <span className="absolute bottom-3 left-3 flex items-center gap-1 rounded-full bg-white px-3 py-1 text-sm font-semibold text-black opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100">
                <Play size={14} fill="currentColor" />{game.action}
              </span>
            </div>
            <div className="mt-2 truncate font-semibold">{game.title}</div>
            {game.price && <div className="text-xs opacity-75">{game.price}</div>}
          </Link>
        ))}
      </div>
    </section>
  );
}
