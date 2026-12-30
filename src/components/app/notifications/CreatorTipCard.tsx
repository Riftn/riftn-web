import { useRef, useState } from 'react';
import { dropZeroCounts } from '@/lib/drop-zero-counts';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Lightbulb, X } from 'lucide-react';
import { apiCall } from '@/lib/api/dehub/core';
import { TIP_GROUP, TIP_HEAD, TIP_TRY, pickCreatorTip, tipDue, tipWeek, type CreatorTip, type TipPost, type TipSide } from '@/lib/creator-tip';
import { useCreatorTipPrefs } from '@/lib/creator-tip-prefs';
import { useLateArrival } from '@/hooks/use-late-arrival';
import { formatCount } from '@/lib/format-count';

const chip = 'inline-flex min-h-9 items-center rounded-[10px] border border-white/15 bg-white/[0.06] px-3 text-[13px] font-medium text-white transition-transform active:scale-[0.97]';

/** The last tip is kept on the device, so the list below doesn't drop each time the page opens. */
const savedKey = (wallet: string) => `riftn.creatorTip:${wallet.toLowerCase()}`;
function savedTip(wallet: string): CreatorTip | undefined {
  try {
    const saved = JSON.parse(localStorage.getItem(savedKey(wallet)) ?? 'null') as { week: number; tip: CreatorTip } | null;
    return saved?.week === tipWeek(Date.now()) ? saved.tip : undefined;
  } catch { return undefined; }
}

/** One tip a week from the creator's own numbers, above their notifications (Requests 43928dc6). */
export function CreatorTipCard({ wallet }: { wallet: string }) {
  const { prefs, close, setPace } = useCreatorTipPrefs(wallet);
  const due = tipDue(prefs.pace, prefs.closedWeek, Date.now());
  const { data: tip } = useQuery({
    queryKey: ['creator-tip', wallet.toLowerCase()],
    enabled: due,
    staleTime: 6 * 60 * 60_000,
    placeholderData: () => savedTip(wallet),
    queryFn: async () => {
      const res = await apiCall<{ result?: TipPost[] }>('/api/feed', {
        params: { minter: wallet.toLowerCase(), sortBy: 'createdAt', sortOrder: 'desc', page: 1, limit: 50 },
      });
      const tip = pickCreatorTip(res?.result ?? [], Date.now());
      try { localStorage.setItem(savedKey(wallet), JSON.stringify({ week: tipWeek(Date.now()), tip })); } catch { /* it slides in next time */ }
      return tip;
    },
  });
  const boxRef = useRef<HTMLDivElement>(null);
  const shown = due && !!tip;
  useLateArrival(boxRef, shown);
  if (!shown) return null;
  return (
    <div ref={boxRef} className="flow-root">
      <CreatorTipView tip={tip} onClose={close} onPace={(pace) => { setPace(pace); close(); }} />
    </div>
  );
}

export function CreatorTipView({ tip, onClose, onPace }: { tip: CreatorTip; onClose: () => void; onPace: (pace: 'month' | 'off') => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<'why' | 'fewer' | null>(null);
  const side = (row: TipSide, best: boolean) => (
    <div className="flex items-center gap-3 text-[13px]">
      <span className={`min-w-0 flex-1 truncate ${best ? 'font-medium text-white' : 'text-zinc-400'}`}>{t(`creatorTip.group.${row.group}`, { defaultValue: TIP_GROUP[row.group] })}</span>
      <span className={`shrink-0 tabular-nums ${best ? 'font-medium text-white' : 'text-zinc-400'}`}>
        {dropZeroCounts(t('creatorTip.side', { defaultValue: '{{views}} views · {{posts}} posts', views: formatCount(row.views), posts: formatCount(row.posts) }))}
      </span>
    </div>
  );
  return (
    <section data-page-bento data-kit-section data-creator-tip aria-label={t('creatorTip.title', { defaultValue: 'Your tip this week' })}
      className="mb-3 p-3">
      <div className="flex items-start gap-3">
        <Lightbulb className="mt-0.5 size-5 shrink-0 text-white" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold text-white">{t('creatorTip.title', { defaultValue: 'Your tip this week' })}</h2>
          <p className="mt-1 text-sm leading-5 text-white">
            {t(`creatorTip.head.${tip.kind}`, { defaultValue: TIP_HEAD[tip.kind], times: tip.times })}{' '}
            <span className="text-zinc-400">{t(`creatorTip.try.${tip.kind}`, { defaultValue: TIP_TRY[tip.kind] })}</span>
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label={t('common.close', { defaultValue: 'Close' })}
          className="-mr-2 -mt-2 flex size-11 shrink-0 items-center justify-center text-zinc-400 [@media(hover:hover)]:hover:text-white">
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
      {open === 'why' && (
        <div className="mt-3 space-y-2 ps-8">
          {side(tip.better, true)}
          {side(tip.other, false)}
          <p className="text-xs leading-4 text-zinc-400">{t('creatorTip.how', { defaultValue: 'Typical views per post, from your latest posts.' })}</p>
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-2 ps-8">
        {open === 'fewer' ? (
          <>
            <button type="button" className={chip} onClick={() => onPace('month')}>{t('creatorTip.monthly', { defaultValue: 'Once a month' })}</button>
            <button type="button" className={chip} onClick={() => onPace('off')}>{t('creatorTip.off', { defaultValue: 'Turn off tips' })}</button>
          </>
        ) : (
          <>
            <button type="button" className={chip} aria-expanded={open === 'why'} onClick={() => setOpen(open === 'why' ? null : 'why')}>
              {t('creatorTip.why', { defaultValue: 'See why' })}
            </button>
            <button type="button" className={chip} onClick={() => setOpen('fewer')}>{t('creatorTip.fewer', { defaultValue: 'Fewer tips' })}</button>
          </>
        )}
      </div>
    </section>
  );
}
