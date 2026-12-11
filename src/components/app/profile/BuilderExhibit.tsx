import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BuilderPin } from '../features/BuilderPin';
import { useTopBuilders, type useMuseumBuilder } from '@/hooks/use-top-builders';

export function BuilderExhibit({ entry }: { entry: NonNullable<ReturnType<typeof useMuseumBuilder>> }) {
  const { t } = useTranslation();
  const [hover, setHover] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const open = hover || expanded;
  const leaders = useTopBuilders('all', open);
  const { builder, rank } = entry;
  return <section className="bm-exhibit mx-auto max-w-lg rounded-2xl border border-white/10 p-4 text-center"
    onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
    onKeyDown={event => { if (event.key === 'Escape') { setHover(false); setExpanded(false); } }}>
    <button type="button" className="inline-flex flex-col items-center" aria-expanded={open} onClick={() => setExpanded(!expanded)}>
      <BuilderPin rank={rank} size={84} />
      <strong>{t('badgeMuseum.builder', 'Builder #{{rank}}', { rank })}</strong>
      <small>{t('features.topBuilders.allTime', 'All time')}</small>
    </button>
    {open && <div className="mt-3 space-y-2 text-sm">
      <p>{t('features.topBuilders.breakdown', '{{shipped}} shipped ({{sp}}) · {{votes}} upvotes ({{vp}}) · {{comments}} comments ({{cp}})', { ...builder, sp: builder.shippedPoints, vp: builder.votePoints, cp: builder.commentPoints })}</p>
      <h3 className="font-semibold">{t('badgeMuseum.allTimeLeaders', 'Top builders · All time')}</h3>
      <ol>{leaders.builders.slice(0, 3).map((b, i) => <li key={b.wallet}>{i + 1}. {b.username ?? b.wallet} · {t('features.topBuilders.pts', '{{n}} pts', { n: b.points })}</li>)}</ol>
      <a className="inline-block underline" href="/build?tab=shipped">{t('badgeMuseum.viewBuild', 'View on Build')}</a>
    </div>}
  </section>;
}
