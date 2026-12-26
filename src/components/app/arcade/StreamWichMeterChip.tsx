/**
 * The StreamWich live meter: a small chip on your own live stream that ticks
 * up while you stream and shows each minute's payout landing. Only the
 * streamer sees it. Tapping it opens the game in a new tab, so a browser
 * broadcast keeps running.
 *
 * The server pays the coins (riftn-backend src/streamwich); this chip only
 * reads the meter every 20 seconds and counts the current minute in between.
 */
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { streamWichMeter } from '@/lib/api/dehub/games';
import { formatCount } from '@/lib/format-count';
import { cn } from '@/lib/utils';
import { SandwichArt, skinOf } from './streamwich-skins';

export function StreamWichMeterChip({ className }: { className?: string }) {
  const { t } = useTranslation();
  const { data } = useQuery({
    queryKey: ['streamwich', 'meter'],
    queryFn: streamWichMeter,
    refetchInterval: 20_000,
    staleTime: 10_000,
  });
  const [now, setNow] = useState(() => Date.now());
  const [pop, setPop] = useState<number | null>(null);
  const lastPaid = useRef<string | null>(null);
  const earning = !!data?.live?.earning;

  useEffect(() => {
    if (!earning) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [earning]);

  useEffect(() => {
    const at = data?.lastPaidAt ?? null;
    if (lastPaid.current && at && at !== lastPaid.current && (data?.lastPaidCoins ?? 0) > 0) {
      setPop(data!.lastPaidCoins);
      const id = window.setTimeout(() => setPop(null), 2200);
      lastPaid.current = at;
      return () => window.clearTimeout(id);
    }
    lastPaid.current = at;
    return undefined;
  }, [data?.lastPaidAt, data?.lastPaidCoins, data]);

  if (!data?.live) return null;
  const skin = skinOf(data.skin);
  const next = Date.parse(data.live.nextPayAt);
  const into = Math.max(0, Math.min(60, 60 - (next - now) / 1000));
  const soFar = earning ? Math.floor(into * data.perSecond) : 0;

  const line = earning
    ? t('games.streamwich.chipEarning', { defaultValue: '+{{n}} this minute', n: formatCount(soFar) })
    : data.live.reason === 'paused'
      ? t('games.streamwich.chipPaused', { defaultValue: 'Paused' })
      : t('games.streamwich.chipWaiting', { defaultValue: 'Waiting for a viewer' });

  return (
    <a
      href="/arcade/streamwich"
      target="_blank"
      rel="noopener"
      data-on-media
      data-no-navigate
      data-streamwich-meter={data.live.reason}
      onClick={(e) => e.stopPropagation()}
      aria-label={t('games.streamwich.chipLabel', { defaultValue: 'StreamWich: {{coins}} coins. {{line}}', coins: formatCount(data.balance), line })}
      className={cn('relative flex items-center gap-2 rounded-[10px] py-1 pl-1 pr-2.5 text-white backdrop-blur-md', className)}
      style={{ background: 'rgba(0,0,0,0.55)', boxShadow: `0 0 0 1px ${skin.id === 'paper' ? 'rgba(255,255,255,0.25)' : skin.panelEdge}` }}
    >
      <span className="flex h-7 w-7 flex-none items-center justify-center rounded-lg" style={{ background: skin.id === 'paper' ? '#fbf8f1' : 'rgba(255,255,255,0.06)' }}>
        <SandwichArt skin={skin} size={24} live={earning} />
      </span>
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="text-[13px] font-bold tabular-nums" style={{ color: '#fff' }}>{formatCount(data.balance)}</span>
        <span className="text-[11px] tabular-nums" style={{ color: 'rgba(255,255,255,0.8)' }}>{line}</span>
      </span>
      {pop != null ? (
        <span
          className="pointer-events-none absolute -top-3 right-1 rounded-md px-1.5 py-0.5 text-[11px] font-extrabold tabular-nums motion-safe:animate-bounce"
          style={{ background: skin.buttonBg, color: skin.buttonInk }}
        >
          +{formatCount(pop)}
        </span>
      ) : null}
    </a>
  );
}

export default StreamWichMeterChip;
