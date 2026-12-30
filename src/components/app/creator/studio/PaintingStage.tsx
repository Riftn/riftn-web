import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2, Square } from 'lucide-react';
import { MediaControlIcon } from '@/components/app/video/MediaControlIcon';
import Close from '@/components/ui/cut-icons/close';
import Download from '@/components/ui/cut-icons/download';
import Play from '@/components/ui/cut-icons/play';
import Scissors from '@/components/ui/cut-icons/trim';
import Film from '@/components/ui/cut-icons/video';
import { useAppTheme } from '@/contexts/ThemeContext';
import { askConfirm } from '@/lib/ask';
import { pictureRect } from '@/lib/creator/dotWall';
import { jobErrorText, stageWithoutTime } from '@/lib/creator/jobText';
import { promptPalette } from '@/lib/creator/paintPalette';
import { getEditorImportIds, subscribeToEditorImports } from '@/lib/creator/sendToEditor';
import { jobRatio, nextOnStage, stageLayout, type StageCell } from '@/lib/creator/stageLayout';
import { roughTime, usualSeconds } from '@/lib/creator/usualTime';
import { writeShape } from '@/lib/remembered-shape';
import { isLightChoice } from '@/lib/theme-light';
import { useGenerationStore, type GenerationJob } from '@/store/generationStore';
import { DotWall } from './DotWall';
import { RecentGenerationsStrip } from './RecentGenerationsStrip';
import { useJobDownload, useSendToTimeline } from './useJobActions';

/** Matches the height transition of [data-cr-stage]. */
const CLOSE_MS = 340;
/** The space over the stage, folded away with it. */
const ABOVE = 12;

interface PaintingStageProps {
  wallet: string | null;
  onAnimate: (job: GenerationJob) => void;
  onOpenEditor: () => void;
}

/**
 * Where a run is watched: right under the prompt box and exactly as wide. A wall
 * of dots moves while the work is on, then becomes the picture, which stays with
 * its next steps until it is closed or a new run starts. Everything else is in
 * the row beneath.
 */
export const PaintingStage = memo(function PaintingStage({ wallet, onAnimate, onOpenEditor }: PaintingStageProps) {
  const jobs = useGenerationStore((s) => s.jobs);
  const [ids, setIds] = useState<string[]>(() => nextOnStage([], jobs));
  const next = nextOnStage(ids, jobs);
  if (next.join() !== ids.join()) setIds(next);
  const on = useMemo(() => ids.map((id) => jobs.find((job) => job.id === id)).filter((job): job is GenerationJob => !!job), [ids, jobs]);

  // What was last on it stays while it folds away.
  const [leaving, setLeaving] = useState<GenerationJob[]>([]);
  const last = useRef<GenerationJob[]>([]);
  const open = on.length > 0;
  useEffect(() => {
    if (open) {
      last.current = on;
      return;
    }
    if (!last.current.length) return;
    setLeaving(last.current);
    last.current = [];
    const gone = window.setTimeout(() => setLeaving([]), CLOSE_MS);
    return () => window.clearTimeout(gone);
  }, [open, on]);
  const cast = open ? on : last.current.length ? last.current : leaving;

  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ width: 0, window: 0 });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    // The window's height only counts when the width changes: phones resize it with every scroll.
    const measure = () => setRoom((was) => (was.width === el.clientWidth ? was : { width: el.clientWidth, window: document.documentElement.clientHeight }));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  // A stage that opens out of sight is brought in. One that was open on arrival is left where it is.
  const settledIn = useRef(false);
  const newest = ids[ids.length - 1];
  useEffect(() => {
    if (!settledIn.current) {
      settledIn.current = true;
      return;
    }
    if (!newest) return;
    const opened = window.setTimeout(() => box.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), CLOSE_MS);
    return () => window.clearTimeout(opened);
  }, [newest]);

  const ratio = cast.length ? jobRatio(cast[0]) : null;
  const layout = useMemo(() => stageLayout(Math.max(1, cast.length), ratio, room.width, room.window), [cast.length, ratio, room]);
  const close = useCallback(() => setIds([]), []);

  // A refresh finds the same run still on, so the loading shape keeps this much room (page-bones-look.ts).
  const waiting = on.some((job) => job.status === 'running');
  useEffect(() => writeShape('creatorStage', waiting && room.width ? layout.height + ABOVE : 0), [waiting, room.width, layout.height]);
  // Open on arrival, it is simply there. Only later changes move.
  const [moves, setMoves] = useState(false);
  useEffect(() => {
    const later = window.setTimeout(() => setMoves(true), 100);
    return () => window.clearTimeout(later);
  }, []);

  return (
    <>
      <div ref={box} data-cr-stage data-open={open || undefined} data-moves={moves || undefined} style={{ height: open && room.width ? layout.height + ABOVE : 0 }}>
        {cast.length > 0 && room.width > 0 && (
          <Stage key={cast[0].id} cast={cast} cells={layout.cells} height={layout.height} wallet={wallet} onAnimate={onAnimate} onOpenEditor={onOpenEditor} onClose={close} />
        )}
      </div>
      <RecentGenerationsStrip without={ids} />
    </>
  );
});

function Stage({ cast, cells, height, wallet, onAnimate, onOpenEditor, onClose }: PaintingStageProps & { cast: GenerationJob[]; cells: StageCell[]; height: number; onClose: () => void }) {
  const { t } = useTranslation();
  const light = isLightChoice(useAppTheme().themeChoice);
  const [since] = useState(() => performance.now());
  const busy = cast.filter((job) => job.status === 'running');
  const words = busy[0] ?? null;
  const floor = Math.max(...cells.map((cell) => cell.top));

  return (
    <section aria-label={t('creator.beingMade', { defaultValue: 'Being made now' })} data-tone={light ? 'light' : 'dark'} className="relative" style={{ height, marginTop: ABOVE }}>
      {cast.map((job, n) => cells[n] && (
        <StageSeat key={job.id} job={job} cell={cells[n]} since={since} light={light} shaded={!!words && cells[n].top === floor} wallet={wallet} onAnimate={onAnimate} onOpenEditor={onOpenEditor} />
      ))}
      <StageWords job={words} busy={busy} ready={cast.length - busy.length} total={cast.length} />
      <button type="button" data-media-icon data-cr-stage-close data-shown={!words || undefined} disabled={!!words} onClick={onClose} title={t('creator.close')} aria-label={t('creator.close')}>
        <MediaControlIcon icon={Close} size={20} />
      </button>
    </section>
  );
}

function StageSeat({ job, cell, since, light, shaded, wallet, onAnimate, onOpenEditor }: PaintingStageProps & { job: GenerationJob; cell: StageCell; since: number; light: boolean; shaded: boolean }) {
  const { t } = useTranslation();
  const focus = useGenerationStore((s) => s.focus);
  const [settled, setSettled] = useState<{ ratio: number | null } | null>(null);
  const done = job.status === 'done';
  const failed = job.status === 'failed';
  const { kind, url, posterUrl } = job;

  // Held by value: a job is a new object on every step of its progress.
  const result = useMemo(() => {
    if (!done) return null;
    if (kind === 'image' && url) return { kind: 'image' as const, url };
    if (kind === 'video' && url) return posterUrl ? { kind: 'image' as const, url: posterUrl } : { kind: 'video' as const, url };
    if (kind === 'model3d' && posterUrl) return { kind: 'image' as const, url: posterUrl };
    return null;
  }, [done, kind, url, posterUrl]);
  const palette = useMemo(() => promptPalette(job.prompt), [job.prompt]);
  const onSettled = useCallback((_painted: boolean, ratio: number | null) => setSettled({ ratio }), []);
  const rect = pictureRect(cell.width, cell.height, settled?.ratio ?? jobRatio(job) ?? cell.width / cell.height);
  const place = { left: rect.x, top: rect.y, width: rect.width, height: rect.height };
  const label = job.prompt || t('creator.generatedImageAlt');

  return (
    <div data-cr-seat aria-busy={job.status === 'running'} style={{ left: cell.left, top: cell.top, width: cell.width, height: cell.height }}>
      <DotWall
        width={cell.width}
        height={cell.height}
        left={cell.left}
        top={cell.top}
        since={since}
        palette={palette}
        reference={job.sourceImage}
        light={light}
        result={result}
        stopped={failed || (done && kind === 'audio')}
        onSettled={onSettled}
      />
      {settled && result && (kind === 'video' && url
        ? <video src={url} poster={posterUrl} autoPlay muted loop playsInline data-cr-stage-result style={place} />
        : <img src={result.url} alt={label} decoding="async" data-cr-stage-result style={place} />)}
      <span data-cr-stage-scrim data-shown={shaded || undefined} aria-hidden="true" />
      {(done || failed) && (
        <button type="button" data-cr-stage-open onClick={() => focus(job.id)} aria-label={failed ? undefined : label}>
          {failed ? (
            <FailedWords error={job.error} />
          ) : !result && (
            <MediaControlIcon icon={Play} size={28} />
          )}
        </button>
      )}
      {done && (settled || !result) && <SeatActions job={job} wallet={wallet} onAnimate={onAnimate} onOpenEditor={onOpenEditor} />}
    </div>
  );
}

function FailedWords({ error }: { error?: string }) {
  const { t } = useTranslation();
  const why = jobErrorText(error, t('buyCoins.tokensUnit'));
  return (
    <span data-cr-stage-note>
      <strong>{t('creator.failed')}</strong>
      <span className="line-clamp-3">{why ?? t('creator.somethingWentWrong')}</span>
    </span>
  );
}

function SeatActions({ job, wallet, onAnimate, onOpenEditor }: PaintingStageProps & { job: GenerationJob }) {
  const { t } = useTranslation();
  const download = useJobDownload();
  const sendToTimeline = useSendToTimeline(wallet, onOpenEditor);
  const sending = useSyncExternalStore(subscribeToEditorImports, getEditorImportIds).includes(job.id);
  const button = (name: string, icon: React.ComponentProps<typeof MediaControlIcon>['icon'], act: () => void, waiting = false) => (
    <button type="button" data-media-icon disabled={waiting} onClick={act} title={name} aria-label={name}>
      <MediaControlIcon icon={waiting ? Loader2 : icon} spinning={waiting} size={20} />
    </button>
  );
  return (
    <div data-cr-stage-actions>
      {(job.url || job.transcript) && button(t('creator.download'), Download, () => void download(job))}
      {job.kind !== 'model3d' && !!job.url && button(t('creator.editInTimeline'), Scissors, () => void sendToTimeline(job), sending)}
      {job.kind === 'image' && !!job.url && button(t('creator.animateThis'), Film, () => onAnimate(job))}
    </div>
  );
}

/** What is being made, how long it has been, and the way out. */
function StageWords({ job, busy, ready, total }: { job: GenerationJob | null; busy: GenerationJob[]; ready: number; total: number }) {
  const { t, i18n } = useTranslation();
  const jobs = useGenerationStore((s) => s.jobs);
  const cancel = useGenerationStore((s) => s.cancel);
  // Kept while the words fade.
  const last = useRef(job);
  if (job) last.current = job;
  const shown = last.current;
  const [now, setNow] = useState(() => Date.now());
  const running = !!job;
  useEffect(() => {
    if (!running) return;
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, [running]);
  const usual = useMemo(() => (shown ? usualSeconds(jobs, shown) : null), [jobs, shown]);
  if (!shown) return null;

  const seconds = Math.max(0, Math.floor((now - shown.createdAt) / 1000));
  const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  const stage = total > 1 && ready > 0
    ? t('creator.someReady', { ready, total, defaultValue: '{{ready}} of {{total}} ready' })
    : stageWithoutTime(shown.stage) || t('creator.working');
  const hint = usual === null ? null
    : seconds > usual * 1.6 + 5 ? t('creator.longerThanUsual', { defaultValue: 'taking longer than usual' })
      : t('creator.usuallyAbout', { time: roughTime(usual, i18n.language), defaultValue: 'usually about {{time}}' });

  const stop = async () => {
    // Video and 3D are queued and paid for already, so leaving is asked about first.
    const paid = busy.some((one) => one.kind === 'video' || one.kind === 'model3d');
    if (paid && !(await askConfirm(t('creator.stopWaitingAsk', { defaultValue: 'Stop waiting for this one? It is already paid for, so it keeps going and turns up in Your generations when it is done.' }), { action: t('creator.stopWaiting'), danger: true }))) return;
    for (const one of busy) cancel(one.id);
  };

  return (
    <div data-cr-stage-words data-shown={running || undefined}>
      <div className="min-w-0 flex-1">
        <p data-cr-stage-prompt className="line-clamp-2" dir="auto">{shown.prompt || shown.modelName}</p>
        <p data-cr-stage-meta>
          <span role="status">{stage}</span>
          <span aria-hidden="true"> · </span>
          <span className="tabular-nums">{clock}</span>
          {hint && <><span aria-hidden="true"> · </span><span>{hint}</span></>}
        </p>
      </div>
      <button type="button" disabled={!running} onClick={() => void stop()} title={t('creator.stopWaiting')} aria-label={t('creator.stopWaiting')}>
        <Square size={18} strokeWidth={1.75} fill="currentColor" aria-hidden="true" />
      </button>
    </div>
  );
}
