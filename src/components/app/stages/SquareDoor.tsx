import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { useSquareNow } from '@/hooks/use-square-now';
import { formatCount } from '@/lib/format-count';
import { seasonal } from '@/pages/square/season';

/** The way into the town hall square, with how many people are in it now. */
export function SquareDoor() {
  const { t } = useTranslation(), navigate = useNavigate(), { kids, now: data } = useSquareNow();
  if (kids) return null;
  const on = data?.halls[0]?.title;
  return (
    <section data-page-bento className="mb-2 rounded-2xl border border-transparent bg-zinc-900 sm:mb-3">
      <div className="flex items-center gap-3 p-3 sm:gap-4">
      <img src={`/square/door${seasonal('-snow')}.webp`} alt="" width={480} height={360} loading="lazy" className="h-[72px] w-24 shrink-0 rounded-lg object-cover sm:h-24 sm:w-32" />
      <div className="min-w-0 flex-1">
        <h2 className="text-[15px] font-semibold text-white">{t('square.title', 'Town Hall Square')}</h2>
        <p className="mt-0.5 line-clamp-2 text-[13px] text-zinc-400">{on || t('square.entryHint', 'A live 3D place. Listen in, or host as a giant hologram.')}</p>
        {!!data?.people && <p className="mt-0.5 text-[13px] text-zinc-400">{t('square.here', { defaultValue: '{{people}} here', people: formatCount(data.people) })}</p>}
      </div>
      <KitButton className="shrink-0" onClick={() => navigate('/square')} aria-label={t('square.entry', 'Walk into the square')}>{t('square.enter', 'Walk in')}</KitButton>
      </div>
    </section>
  );
}
