import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { AppState } from '@/components/app/AppState';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { ChevronDown, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { PageTabs } from '@/components/app/page-kit/PageKit';
import { Button } from '@/components/ui/button';
import Back from '@/components/ui/cut-icons/back';
import Pause from '@/components/ui/cut-icons/pause';
import Play from '@/components/ui/cut-icons/play';
import Search from '@/components/ui/cut-icons/search';
import Upload from '@/components/ui/cut-icons/upload';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerTrigger } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { fetchRiftn, waveFor, type SoundCandidate } from '@/features/post/components/SoundPicker';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { audioContext } from '@/lib/call-ringtone';
import { cutClip, keepClip, loopRing, RING_SOURCE_MAX_SECONDS, savedRing, soundPeaks, toneRing, type Ringable } from '@/lib/ring-player';
import { saveRingtone, useRingtone, type RingtoneState } from '@/lib/ringtone-choice';
import { RING_FILE_MAX_MB, RING_SECONDS, RINGTONE_IDS, RINGTONE_NAMES, ringPart, type RingtoneId } from '@/lib/ringtone-tones';
import { clock, suggestedSoundStart } from '@/lib/sound-window';
import { cn } from '@/lib/utils';
import { ChoiceDot } from './ChoiceDot';
import { SETTINGS_CONTROL_CLASS, SETTINGS_FIELD_CLASS } from './SettingsRow';
import { LoadFailed } from '@/components/app/LoadFailed';

/** One preview at a time; opening another, or closing the sheet, stops it. */
function useRingPreview() {
  const [playing, setPlaying] = useState<string | null>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const turn = useRef(0);
  const stop = useCallback(() => {
    turn.current++;
    stopRef.current?.();
    stopRef.current = null;
    setPlaying(null);
  }, []);
  const play = useCallback(async (key: string, open: (ctx: AudioContext) => Ringable | null | Promise<Ringable | null>) => {
    stop();
    // Inside the tap, so the browser lets it sound.
    const ctx = audioContext();
    if (!ctx) return;
    const mine = turn.current;
    setPlaying(key);
    const ring = await Promise.resolve(open(ctx)).catch(() => null);
    if (turn.current !== mine) return;
    if (!ring) { stop(); return; }
    stopRef.current = loopRing(ctx, ring, stop);
  }, [stop]);
  useEffect(() => stop, [stop]);
  return { playing, play, stop };
}
type Preview = ReturnType<typeof useRingPreview>;

function PlayDot({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} aria-pressed={on} onClick={onClick}
      className="grid size-9 shrink-0 place-items-center rounded-full border border-white/25 text-white transition-colors [@media(hover:hover)]:hover:bg-white/10">
      {on ? <Pause className="size-3.5 fill-current" /> : <Play className="size-3.5 translate-x-px fill-current" />}
    </button>
  );
}

/** The incoming call sound: the value on the row, and the sheet that changes it. */
export function RingtoneSetting() {
  const { t } = useTranslation();
  const saved = useRingtone();
  const preview = useRingPreview();
  const [open, setOpen] = useState(false);
  const [making, setMaking] = useState(false);
  const { stop } = preview;
  const toneName = (id: RingtoneId) => t(`ringtone.tones.${id}`, RINGTONE_NAMES[id]);
  const value = saved.pick === 'own' ? saved.own?.title : toneName(saved.pick);
  const save = (next: RingtoneState) => {
    if (!saveRingtone(next)) toast.error(t('ringtone.failed', "Couldn't use this sound. Try another one."));
  };
  const change = (next: boolean) => {
    setOpen(next);
    if (!next) { stop(); setMaking(false); }
  };

  const row = (key: string, name: string, on: boolean, listen: () => void, pick: () => void) => (
    <div key={key} className="flex min-h-14 items-center gap-3">
      <PlayDot on={preview.playing === key} onClick={() => { if (preview.playing === key) stop(); else listen(); }}
        label={preview.playing === key ? t('ringtone.stop', { defaultValue: 'Stop {{name}}', name }) : t('ringtone.play', { defaultValue: 'Play {{name}}', name })} />
      <button type="button" role="radio" aria-checked={on} onClick={pick} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 text-start">
        <span className="min-w-0 flex-1 truncate font-medium text-white">{name}</span>
        <ChoiceDot on={on} />
      </button>
    </div>
  );

  return (
    <Drawer open={open} onOpenChange={change}>
      <DrawerTrigger asChild>
        <button type="button" className={cn(SETTINGS_CONTROL_CLASS, 'flex min-w-[6.5rem] max-w-[10rem] items-center justify-between gap-2 sm:max-w-[14rem]')}>
          <span className="min-w-0 truncate">{value}</span>
          <ChevronDown className="size-4 shrink-0 text-zinc-500" aria-hidden="true" />
        </button>
      </DrawerTrigger>
      <DrawerContent column glass className="max-h-[90dvh] border-t border-white/10">
        <DrawerHeader className="pb-2 text-start">
          <DrawerTitle className="flex items-center gap-2 text-white">
            {making && (
              <button type="button" onClick={() => { stop(); setMaking(false); }} aria-label={t('common.back', 'Back')} className="-my-2 -ms-2 grid size-9 place-items-center">
                <Back className="size-5" />
              </button>
            )}
            {making ? t('ringtone.make', 'Make a ringtone') : t('ringtone.title', 'Call ringtone')}
          </DrawerTitle>
        </DrawerHeader>
        {making ? (
          <RingtoneMaker preview={preview} onSave={own => { stop(); save({ pick: 'own', own }); setMaking(false); }} />
        ) : (
          <>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 scrollbar-hide">
              <div role="radiogroup" aria-label={t('ringtone.title', 'Call ringtone')} className="divide-y divide-white/10">
                {saved.own && row('own', saved.own.title, saved.pick === 'own',
                  () => void preview.play('own', ctx => savedRing(ctx, { ...saved, pick: 'own' })),
                  () => save({ ...saved, pick: 'own' }))}
                {RINGTONE_IDS.map(id => row(id, toneName(id), saved.pick === id,
                  () => void preview.play(id, ctx => toneRing(ctx, id)),
                  () => save({ ...saved, pick: id })))}
              </div>
            </div>
            <div className="px-4 pb-6 pt-3">
              <p className="mb-3 text-sm leading-5 text-zinc-400">{t('ringtone.openOnly', 'Rings while Riftn is open.')}</p>
              <Button type="button" variant="secondary" className="h-[42px] w-full" onClick={() => { stop(); setMaking(true); }}>{t('ringtone.upload', 'Upload my own sound')}</Button>
            </div>
          </>
        )}
      </DrawerContent>
    </Drawer>
  );
}

/** A sound being cut: opened whole when it can be, else streamed from its link. */
interface Source { key: string; title: string; duration: number; buffer?: AudioBuffer; url?: string }

async function openSound(data: ArrayBuffer): Promise<AudioBuffer> {
  const ctx = audioContext();
  if (!ctx) throw new Error('No audio here');
  return ctx.decodeAudioData(data);
}

/** Length of a sound without opening it whole. */
function readLength(url: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const audio = new Audio();
    const timer = setTimeout(() => reject(new Error('Too slow')), 15_000);
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => { clearTimeout(timer); resolve(audio.duration); };
    audio.onerror = () => { clearTimeout(timer); reject(new Error('Not a sound')); };
    audio.src = url;
  });
}

const BARS = 56;

function RingtoneMaker({ preview, onSave }: { preview: Preview; onSave: (own: NonNullable<RingtoneState['own']>) => void }) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<'file' | 'riftn'>('file');
  const [source, setSource] = useState<Source | null>(null);
  const [start, setStart] = useState(0);
  const [fadeIn, setFadeIn] = useState(true);
  const [vibrate, setVibrate] = useState(true);
  const [opening, setOpening] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const job = useRef(0);
  const { play, stop, playing } = preview;
  useEffect(() => () => { job.current++; }, []);
  const canVibrate = typeof navigator !== 'undefined' && 'vibrate' in navigator && window.matchMedia?.('(pointer: coarse)').matches;
  const failed = () => toast.error(t('ringtone.failed', "Couldn't use this sound. Try another one."));

  const begin = (next: Source) => {
    setSource(next);
    setStart(ringPart(suggestedSoundStart(next.duration, RING_SECONDS), next.duration).start);
  };
  const pickFile = async (file?: File) => {
    if (!file) return;
    stop();
    const tooBig = () => toast.error(t('ringtone.tooBig', { defaultValue: 'Choose a sound under {{max}} MB and {{minutes}} minutes.', max: RING_FILE_MAX_MB, minutes: RING_SOURCE_MAX_SECONDS / 60 }));
    if (file.size > RING_FILE_MAX_MB * 1024 * 1024) { tooBig(); return; }
    const mine = ++job.current;
    setOpening(true);
    const url = URL.createObjectURL(file);
    try {
      if (await readLength(url) > RING_SOURCE_MAX_SECONDS) { if (job.current === mine) tooBig(); return; }
      const buffer = await openSound(await file.arrayBuffer());
      if (job.current !== mine) return;
      begin({ key: `${file.name}:${file.size}`, title: file.name.replace(/\.[^.]+$/, '') || file.name, duration: buffer.duration, buffer });
    } catch {
      if (job.current === mine) failed();
    } finally {
      URL.revokeObjectURL(url);
      if (job.current === mine) setOpening(false);
    }
  };
  const pickSong = async (song: SoundCandidate) => {
    stop();
    const mine = ++job.current;
    setOpening(true);
    try {
      const duration = song.duration || await readLength(song.url);
      if (job.current !== mine) return;
      const base: Source = { key: song.key, title: song.title, duration, url: song.url };
      begin(base);
      if (duration > RING_SOURCE_MAX_SECONDS) return;
      // Opened whole when the song can be read; its link rings otherwise.
      const buffer = await fetch(song.url, { signal: AbortSignal.timeout(30_000) })
        .then(res => {
          // A big video is not pulled in whole just for its sound.
          const tooBig = Number(res.headers.get('content-length')) > RING_FILE_MAX_MB * 1024 * 1024;
          if (tooBig) void res.body?.cancel();
          if (!res.ok || tooBig) throw new Error(`song ${res.status}`);
          return res.arrayBuffer();
        })
        .then(openSound).catch(() => undefined);
      if (job.current === mine && buffer) setSource({ ...base, duration: buffer.duration, buffer });
    } catch {
      if (job.current === mine) failed();
    } finally {
      if (job.current === mine) setOpening(false);
    }
  };

  const part = source ? ringPart(start, source.duration) : null;
  const latest = source && part ? Math.max(0, source.duration - part.length) : 0;
  const ring = (): Ringable | null => {
    if (!source || !part) return null;
    if (source.buffer) return { buffer: source.buffer, ...part, fadeIn };
    return source.url ? { url: source.url, ...part, fadeIn } : null;
  };
  const listening = playing === 'part';
  // Moving the part while it plays starts it again from the new place.
  const latestRing = useRef(ring);
  latestRing.current = ring;
  const from = part?.start;
  useEffect(() => {
    if (!listening) return;
    const timer = setTimeout(() => void play('part', () => latestRing.current()), 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, fadeIn]);

  const bars = useMemo(() => !source ? [] : source.buffer ? soundPeaks(source.buffer, BARS) : waveFor(source.key, BARS), [source]);

  const confirm = async () => {
    if (!source || !part || saving) return;
    setSaving(true);
    const id = crypto.randomUUID();
    let kept = false;
    if (source.buffer) {
      try { await keepClip(id, cutClip(source.buffer, part.start, part.length)); kept = true; } catch { /* the link still rings */ }
    }
    setSaving(false);
    if (!kept && !source.url) { failed(); return; }
    onSave({ id, title: source.title, ...part, fadeIn, vibrate, url: source.url, saved: kept });
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="px-4 pb-3">
        <PageTabs value={tab} variant="underline" onChange={next => { stop(); job.current++; setOpening(false); setSource(null); setTab(next); }}
          tabs={[{ id: 'file', label: t('ringtone.mySound', 'My sound') }, { id: 'riftn', label: t('ringtone.riftnMusic', 'Riftn music') }]} />
      </div>
      {source && part ? (
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 pb-6">
          <div className="flex items-center gap-3">
            <PlayDot on={listening} onClick={() => { if (listening) stop(); else void play('part', ring); }}
              label={listening ? t('ringtone.stop', { defaultValue: 'Stop {{name}}', name: source.title }) : t('ringtone.play', { defaultValue: 'Play {{name}}', name: source.title })} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-white">{source.title}</p>
              <p className="text-sm tabular-nums text-zinc-400">{clock(source.duration)}</p>
            </div>
            <Button type="button" variant="outline" size="sm" className={SETTINGS_CONTROL_CLASS} onClick={() => { stop(); job.current++; setOpening(false); setSource(null); }}>
              {t('ringtone.change', 'Change')}
            </Button>
          </div>
          <div>
            <div className="relative rounded-xl has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-white/50">
              <div className="flex h-16 items-center gap-[3px] text-white" aria-hidden="true">
                {bars.map((height, i) => {
                  const at = ((i + 0.5) / bars.length) * source.duration;
                  return <i key={i} className={cn('block flex-1 rounded-full bg-current', at >= part.start && at <= part.start + part.length ? 'opacity-100' : 'opacity-25')}
                    style={{ height: `${Math.round(height * 100)}%` }} />;
                })}
              </div>
              {latest > 0 && (
                <input type="range" min={0} max={latest} step={0.1} value={part.start} onChange={event => setStart(Number(event.target.value))}
                  aria-label={t('ringtone.where', 'Where the ring starts')} aria-valuetext={clock(part.start)}
                  className="dh-sound-range absolute inset-0 size-full cursor-grab opacity-0" />
              )}
            </div>
            <div className="mt-2 flex justify-between text-sm tabular-nums text-zinc-400">
              <span>{clock(part.start)}</span>
              <span>{t('ringtone.seconds', { defaultValue: '{{total}} seconds', total: Math.round(part.length) })}</span>
              <span>{clock(part.start + part.length)}</span>
            </div>
          </div>
          <div className="divide-y divide-white/10">
            <label className="flex min-h-12 items-center justify-between gap-3 font-medium text-white">
              {t('ringtone.fadeIn', 'Fade in')}
              <Switch checked={fadeIn} onCheckedChange={setFadeIn} />
            </label>
            {canVibrate && (
              <label className="flex min-h-12 items-center justify-between gap-3 font-medium text-white">
                {t('ringtone.vibrate', 'Vibrate too')}
                <Switch checked={vibrate} onCheckedChange={setVibrate} />
              </label>
            )}
          </div>
          <Button type="button" className="h-[42px] w-full" onClick={() => void confirm()} disabled={saving || opening} aria-busy={saving || opening || undefined}>
            {t('ringtone.use', 'Use as my ringtone')}
          </Button>
        </div>
      ) : tab === 'file' ? (
        <div className="px-4 pb-6"
          onDragOver={event => { if (event.dataTransfer.types.includes('Files')) { event.preventDefault(); setDragging(true); } }}
          onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false); }}
          onDrop={event => { event.preventDefault(); setDragging(false); void pickFile(event.dataTransfer.files[0]); }}>
          <input ref={input} type="file" hidden accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac,.webm"
            onChange={event => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ''; void pickFile(file); }} />
          <Button type="button" variant="outline" loading={opening} onClick={() => input.current?.click()}
            className={cn('h-24 w-full border-dashed', dragging && 'ring-1 ring-ring')}>
            {!opening && <Upload aria-hidden />}
            {t('ringtone.choose', 'Choose a sound file')}
          </Button>
          <p className="mt-3 text-sm leading-5 text-zinc-400">{t('ringtone.private', 'Your sound stays on this device. Nobody else can hear it.')}</p>
        </div>
      ) : (
        <SongList preview={preview} busy={opening} onPick={song => void pickSong(song)} />
      )}
    </div>
  );
}

function SongList({ preview, busy, onPick }: { preview: Preview; busy: boolean; onPick: (song: SoundCandidate) => void }) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const term = useDebouncedValue(search.trim(), 350);
  const songs = useInfiniteQuery({
    queryKey: ['ringtone-songs', term],
    queryFn: ({ pageParam }) => fetchRiftn(term, pageParam, true),
    initialPageParam: 0,
    getNextPageParam: page => page.next,
    staleTime: 5 * 60_000,
  });
  const rows = useMemo(() => {
    const seen = new Set<string>();
    return (songs.data?.pages ?? []).flatMap(page => page.items).filter(song => !seen.has(song.key) && !!seen.add(song.key));
  }, [songs.data]);
  const label = t('ringtone.searchMusic', 'Search Riftn music');
  return (
    <>
      <div className="relative mx-4 mb-2">
        <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" aria-hidden="true" />
        <Input type="search" value={search} onChange={event => setSearch(event.target.value)} aria-label={label} placeholder={label} autoComplete="off"
          className={cn(SETTINGS_FIELD_CLASS, 'w-full ps-9')} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 scrollbar-hide">
        {songs.isLoading ? (
          <PageRowsLoading rows={7} round noTail className="py-2" />
        ) : songs.isLoadingError ? (
          <LoadFailed icon="audio" onRetry={songs.refetch} size="section" />
        ) : rows.length === 0 ? (
          <AppState icon="audio" size="drawer" title={t('ringtone.noMusic', 'No songs found')} />
        ) : (
          <ul className="divide-y divide-white/10">
            {rows.map(song => {
              const on = preview.playing === song.key;
              return (
                <li key={song.key} className="flex min-h-14 items-center gap-3">
                  <PlayDot on={on} label={on ? t('ringtone.stop', { defaultValue: 'Stop {{name}}', name: song.title }) : t('ringtone.play', { defaultValue: 'Play {{name}}', name: song.title })}
                    onClick={() => {
                      if (on) preview.stop();
                      else void preview.play(song.key, () => ({ url: song.url, ...ringPart(suggestedSoundStart(song.duration, RING_SECONDS), song.duration || RING_SECONDS), fadeIn: false }));
                    }} />
                  <button type="button" disabled={busy} onClick={() => onPick(song)} className="min-h-14 min-w-0 flex-1 text-start disabled:opacity-60">
                    <span className="block truncate text-sm font-medium text-white">{song.title}</span>
                    <span className="block truncate text-xs text-zinc-400">{song.creator}{song.duration ? ` · ${clock(song.duration)}` : ''}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {songs.hasNextPage && (
          <button type="button" disabled={songs.isFetchingNextPage} onClick={() => void songs.fetchNextPage()} className="w-full py-3 text-sm text-zinc-400">
            {songs.isFetchingNextPage ? <Loader2 className="mx-auto size-4 animate-spin" /> : t('common.loadMore', 'Load more')}
          </button>
        )}
      </div>
    </>
  );
}
