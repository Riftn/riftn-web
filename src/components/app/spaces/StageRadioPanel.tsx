import { useTranslation as _useCopy } from 'react-i18next';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
/**
 * StageRadioPanel — the host's deck: radio stations, or their own clips
 * =====================================================================
 *
 * Two sources, one air path. **Stations** is the Riftn Radio catalogue — the
 * same radio-browser client, the same genre channels and the same react-query
 * keys the Radio page uses, so a host who was already browsing opens this on a
 * warm cache. **My music** is whatever the host has uploaded: a set they can
 * step through, which plays on and hands over to the next clip on its own.
 *
 * Both go out through `lib/stage-radio.ts` and are published by StageContext,
 * so a clip is subject to the same broadcast level and the same monitor toggle
 * as a station, and keeps playing while the host is muted. The one thing that
 * differs is what the end of the audio means — see `kind` on StageRadioStation.
 *
 * Clips live in the `soundboard-sounds` bucket under `<wallet>/music/`,
 * deliberately reusing the bucket the soundboard already owns rather than
 * adding one: a new bucket is a migration, and migrations here do not apply on
 * merge, which would have shipped this dead. That subfolder is why
 * StageSoundboard now skips folder rows when it lists a host's pads.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from '@/i18n';
import { useQuery } from '@tanstack/react-query';
import { Square, Loader2 } from "lucide-react";
import Radio from "@/components/ui/cut-icons/live";
import SkipBack from "@/components/ui/cut-icons/previous";
import SkipForward from "@/components/ui/cut-icons/next-track";
import Music from "@/components/ui/cut-icons/music";
import Volume2 from "@/components/ui/cut-icons/volume";
import VolumeX from "@/components/ui/cut-icons/mute";
import Trash2 from "@/components/ui/cut-icons/delete";

import Search from "@/components/ui/cut-icons/search";
import Play from "@/components/ui/cut-icons/play";
import Pause from "@/components/ui/cut-icons/pause";
import Plus from "@/components/ui/cut-icons/add";

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import { GlassFilterRow } from '@/components/app/feeds/GlassFilterRow';
import { HostToolFold } from '@/components/app/shared/HostTool';
import { PageTabs } from '@/components/app/page-kit/PageKit';
import { Switch } from '@/components/ui/switch';
import { askConfirm } from '@/lib/ask';
import { cn } from '@/lib/utils';
import { supabase } from '@/integrations/supabase/client';
import { walletScopedClient } from '@/lib/supabase-wallet-client';
import { useAuth } from '@/contexts/AuthContext';
import { useStage } from '@/contexts/StageContext';
import { useRadioPlayer } from '@/hooks/use-radio-player';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { toast } from 'sonner';
import {
  RADIO_GENRES,
  getStationsByGenre,
  searchStationsAdvanced,
  parseSearchQuery,
  registerStationClick,
  getCountryFlag,
  getPrimaryTags,
  formatBitrate,
  type RadioStation,
  type RadioGenreId,
} from '@/lib/api/radio-browser';
import type { StageRadioStation } from '@/lib/stage-radio';
import { LoadFailed } from '@/components/app/LoadFailed';

const MUSIC_BUCKET = 'soundboard-sounds';
const MAX_MUSIC_CLIPS = 12;
const MAX_MUSIC_MB = 15;
const ACCEPTED_AUDIO_TYPES = [
  'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/ogg',
  'audio/webm', 'audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/flac',
];

/** A clip carries its storage path so it can be deleted; a station never has one. */
type MusicClip = StageRadioStation & { path: string };

/**
 * radio-browser serves plenty of `http://` favicons, which a page on https can
 * only fail to load. Dropping them here means the fallback mark renders first
 * time instead of after a blocked request.
 */
function secureLogo(favicon?: string): string | undefined {
  return favicon && favicon.startsWith('https://') ? favicon : undefined;
}

function toStageRadioStation(station: RadioStation): StageRadioStation {
  return {
    id: station.stationuuid,
    name: station.name?.trim() || i18n.t('stages.unknownStation'),
    url: station.url_resolved || station.url,
    kind: 'station',
    favicon: secureLogo(station.favicon),
    country: station.country || undefined,
    countrycode: station.countrycode || undefined,
    tags: station.tags || undefined,
    bitrate: station.bitrate || undefined,
  };
}

/** `1755740000000-my-set-part-1.mp3` → `my set part 1`. */
function prettyClipName(fileName: string): string {
  return (
    fileName
      .replace(/^\d+-/, '')
      .replace(/\.[^.]+$/, '')
      .replace(/[-_]+/g, ' ')
      .trim() || i18n.t('stages.untitledClip')
  );
}

/** Comma-separated tags and a bitrate, in one line, without a trailing separator. */
function describe(tags?: string, bitrate?: number): string {
  return [getPrimaryTags(tags || '').join(', '), formatBitrate(bitrate || 0)]
    .filter(Boolean)
    .join(' · ');
}

const ROUND_BUTTON = 'flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-white transition-colors hover:bg-white/20';

function SourceArt({
  src,
  kind,
  className,
  busy,
}: {
  src?: string;
  kind?: 'station' | 'track';
  className?: string;
  busy?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const Fallback = kind === 'track' ? Music : Radio;
  return (
    <div
      className={cn(
        'relative rounded-lg overflow-hidden shrink-0 bg-white/10 flex items-center justify-center',
        className,
      )}
    >
      {src && !failed ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          className="w-full h-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <Fallback className="w-4 h-4 text-white/40" />
      )}
      {busy && (
        <div data-keep-dark="" className="absolute inset-0 bg-black/60 flex items-center justify-center">
          <Loader2 className="w-4 h-4 animate-spin text-white" />
        </div>
      )}
    </div>
  );
}

export function StageRadioPanel() {
  const { t: _copy } = _useCopy();
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  const {
    radioStation,
    radioStatus,
    radioVolume,
    radioMonitor,
    radioQueue,
    startRadio,
    stopRadio,
    toggleRadioPause,
    radioNext,
    radioPrev,
    setRadioVolume,
    setRadioMonitor,
  } = useStage();
  const { isPlaying: pageRadioPlaying, pause: pausePageRadio } = useRadioPlayer();

  const [tab, setTab] = useState<'stations' | 'music'>('stations');
  const [query, setQuery] = useSurfaceDraft("components/app/spaces/StageRadioPanel.tsx:query", '');
  const debouncedQuery = useDebouncedValue(query, 300);
  const [genre, setGenre] = useState<RadioGenreId>('top');
  const [browseOpen, setBrowseOpen] = useState(true);

  const [clips, setClips] = useState<MusicClip[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isSearching = debouncedQuery.length > 0;
  const parsed = parseSearchQuery(debouncedQuery);
  const musicFolder = walletAddress ? `${walletAddress.toLowerCase()}/music` : null;

  // Keys match RadioSection's exactly so the two surfaces share one cache.
  const { data: genreStations, isLoading: loadingGenre, isLoadingError: genreFailed, refetch: refetchGenre } = useQuery({
    queryKey: ['radio-stations', genre],
    queryFn: () => getStationsByGenre(genre, 50),
    staleTime: 5 * 60 * 1000,
    enabled: browseOpen && tab === 'stations' && !isSearching,
  });

  const { data: searchResults, isLoading: loadingSearch, isLoadingError: searchFailed, refetch: refetchSearch } = useQuery({
    queryKey: ['radio-search', debouncedQuery],
    queryFn: () =>
      searchStationsAdvanced({
        name: parsed.name || undefined,
        countryCode: parsed.countryCode,
        limit: 50,
      }),
    staleTime: 2 * 60 * 1000,
    enabled: browseOpen && tab === 'stations' && isSearching,
  });

  const stations = useMemo(
    () => ((isSearching ? searchResults : genreStations) || []).map(toStageRadioStation),
    [isSearching, searchResults, genreStations],
  );
  const isLoadingStations = isSearching ? loadingSearch : loadingGenre;

  const loadClips = useCallback(async () => {
    if (!musicFolder) return;
    const { data, error } = await supabase.storage
      .from(MUSIC_BUCKET)
      .list(musicFolder, { limit: MAX_MUSIC_CLIPS, sortBy: { column: 'created_at', order: 'asc' } });
    if (error || !data) return;

    setClips(
      data
        // `id: null` marks a nested folder rather than a file, and Supabase's
        // own empty-folder marker is not a clip either.
        .filter((f) => f.id !== null && f.name !== '.emptyFolderPlaceholder')
        .map((f) => {
          const path = `${musicFolder}/${f.name}`;
          const { data: urlData } = supabase.storage.from(MUSIC_BUCKET).getPublicUrl(path);
          return {
            id: path,
            name: prettyClipName(f.name),
            url: urlData.publicUrl,
            kind: 'track' as const,
            path,
          };
        }),
    );
  }, [musicFolder]);

  useEffect(() => {
    void loadClips();
  }, [loadClips]);

  const onAir = !!radioStation;
  const onAirIsTrack = radioStation?.kind === 'track';
  const canSkip = radioQueue.length > 1;
  const positionInSet = radioStation ? radioQueue.findIndex((s) => s.id === radioStation.id) : -1;

  // A dropped stream leaves the host looking at a dead source behind a
  // collapsed browser. Put the catalogue back in front of them.
  useEffect(() => {
    if (radioStatus === 'error') setBrowseOpen(true);
  }, [radioStatus]);

  const putOnAir = async (source: StageRadioStation, queue: StageRadioStation[]) => {
    // Whatever the host was listening to on the Radio page is not what the room
    // is about to hear, and two streams at once on one pair of speakers helps
    // nobody. Stand the page player down first.
    if (pageRadioPlaying) pausePageRadio();
    if (source.kind === 'station') void registerStationClick(source.id);
    await startRadio(source, queue);
    setBrowseOpen(false);
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (!files.length || !musicFolder) return;

    if (clips.length + files.length > MAX_MUSIC_CLIPS) {
      toast.error(_copy("copy.f3c14becb5fd", { defaultValue: "Room for {{value1}} clips. Delete one first.", value1: MAX_MUSIC_CLIPS }));
      return;
    }

    setIsUploading(true);
    let added = 0;
    for (const file of files) {
      if (file.type && !ACCEPTED_AUDIO_TYPES.includes(file.type)) {
        toast.error(_copy("copy.5ef2449f06cb", { defaultValue: "{{value1}}: not an audio file", value1: file.name }));
        continue;
      }
      if (file.size > MAX_MUSIC_MB * 1024 * 1024) {
        toast.error(_copy("copy.140f7dc6c115", { defaultValue: "{{value1}}: over {{value2}}MB", value1: file.name, value2: MAX_MUSIC_MB }));
        continue;
      }
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').toLowerCase();
      const { error } = await supabase.storage
        .from(MUSIC_BUCKET)
        .upload(`${musicFolder}/${Date.now()}-${safeName}`, file, {
          contentType: file.type || 'audio/mpeg',
          upsert: false,
        });
      // Surface the server's own words: the one failure worth telling apart is
      // the project's upload size limit, and a flat "upload failed" hides it.
      if (error) toast.error(`${file.name}: ${error.message}`);
      else added += 1;
    }
    setIsUploading(false);

    if (added) {
      toast.success(t('stages.clipsAdded', { count: added }));
      await loadClips();
    }
  };

  const handleDelete = async (clip: MusicClip) => {
    if (!walletAddress) return;
    const question = _copy("copy.264fa40661cb", { defaultValue: "Delete {{value1}}", value1: clip.name });
    if (!(await askConfirm(question, { action: t('common.delete'), danger: true }))) return;
    // Deleting what is currently playing would leave the room on a URL that has
    // stopped existing, so take it off air first.
    if (radioStation?.id === clip.id) await stopRadio();
    // Wallet-scoped so the bucket's delete policy can see whose clip this is.
    // A refused delete comes back as an empty list, not as an error.
    const { data, error } = await walletScopedClient(walletAddress).storage.from(MUSIC_BUCKET).remove([clip.path]);
    if (error || !data?.length) {
      toast.error(t('stages.couldNotDeleteClip'));
      return;
    }
    setClips((prev) => prev.filter((c) => c.path !== clip.path));
  };

  const list: StageRadioStation[] = tab === 'stations' ? stations : clips;
  const isLoadingList = tab === 'stations' && isLoadingStations;

  return (
    <HostToolFold
      icon={<Radio className="h-4 w-4 shrink-0" />}
      title={_copy("copy.2a7dfeb2f2b0", { defaultValue: "Radio" })}
      open={browseOpen}
      onOpenChange={setBrowseOpen}
    >
      {/* What's on air, and everything a host reaches for while it is. */}
      {radioStation && (
        <div className="space-y-2.5">
          <div className="flex items-center gap-3">
            <SourceArt
              src={radioStation.favicon}
              kind={radioStation.kind}
              className="w-10 h-10"
              busy={radioStatus === 'connecting'}
            />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-white truncate">{radioStation.name}</p>
              <p className="truncate text-xs text-white/60">
                {radioStatus === 'connecting' && (onAirIsTrack ? t('stages.loadingClip') : t('stages.tuningIn'))}
                {radioStatus === 'paused' && t('stages.held')}
                {radioStatus === 'error' &&
                  (onAirIsTrack ? t('stages.clipWouldNotPlay') : t('stages.streamDropped'))}
                {radioStatus === 'idle' && t('stages.stopped')}
                {radioStatus === 'live' &&
                  (onAirIsTrack
                    ? (canSkip
                        ? _copy("copy.f5c65d387b57", { defaultValue: "Playing to the room · {{value1}} of {{value2}}", value1: positionInSet + 1, value2: radioQueue.length })
                        : t('stages.playingToRoom'))
                    : [
                        getCountryFlag(radioStation.countrycode || ''),
                        describe(radioStation.tags, radioStation.bitrate) || t('stages.playingToRoom'),
                      ].join(' '))}
              </p>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {canSkip && (
                <button
                  type="button"
                  onClick={radioPrev}
                  className={ROUND_BUTTON}
                  title={t('stages.previous')}
                >
                  <SkipBack className="w-3.5 h-3.5" />
                </button>
              )}
              {/* Pause belongs to a clip only: holding a live stream just
                  buffers it, and the room hears the gap when it resumes. */}
              {onAirIsTrack && (
                <button
                  type="button"
                  onClick={toggleRadioPause}
                  className={ROUND_BUTTON}
                  title={radioStatus === 'paused' ? t('stages.resume') : t('stages.pause')}
                >
                  {radioStatus === 'paused' ? (
                    <Play className="w-3.5 h-3.5" />
                  ) : (
                    <Pause className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
              {canSkip && (
                <button
                  type="button"
                  onClick={radioNext}
                  className={ROUND_BUTTON}
                  title={t('stages.next')}
                >
                  <SkipForward className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setBrowseOpen(true);
                  void stopRadio();
                }}
                className={ROUND_BUTTON}
                title={t('stages.takeOffAir')}
              >
                <Square className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <VolumeX className="h-4 w-4 shrink-0 text-white/60" />
            <Slider
              value={[radioVolume]}
              onValueChange={([v]) => setRadioVolume(v)}
              max={100}
              min={0}
              step={5}
              className="flex-1"
            />
            <Volume2 className="h-4 w-4 shrink-0 text-white/60" />
            <span className="w-9 text-right text-xs tabular-nums text-white/60">{radioVolume}%</span>
          </div>

          <label className="flex min-h-9 cursor-pointer items-center justify-between gap-3 text-sm text-white" title={radioMonitor ? t('stages.monitorOn') : t('stages.monitorOff')}>
            {t('stages.monitor')}
            <Switch checked={radioMonitor} onCheckedChange={setRadioMonitor} />
          </label>
        </div>
      )}

      {browseOpen && (
        <div className="space-y-2.5">
          <PageTabs
            size="sm"
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'stations', label: t('stages.stations') },
              { id: 'music', label: t('stages.myMusic') },
            ]}
          />

          {tab === 'stations' ? (
            <>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-white/60 pointer-events-none" />
                <Input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('stages.searchStations')}
                  className="h-9 rounded-xl pl-9 text-sm"
                />
              </div>

              {!isSearching ? (
                <GlassFilterRow
                  items={RADIO_GENRES.map((g) => ({ key: g.id, label: g.label }))}
                  activeKey={genre}
                  onSelect={(key) => setGenre(key as RadioGenreId)}
                  buttonClassName="px-2.5 py-1.5 text-xs"
                  borderRadius="0.5rem"
                />
              ) : (
                <p className="text-xs text-white/60">
                  {parsed.countryName
                    ? parsed.name
                      ? _copy("copy.1320a0e8db37", { defaultValue: "“{{value1}}” in {{value2}}", value1: parsed.name, value2: parsed.countryName })
                      : _copy("copy.9e3f664ecc42", { defaultValue: "All stations in {{value1}}", value1: parsed.countryName })
                    : parsed.name ? `“${parsed.name}”` : t('stages.allStations')}
                  {!isLoadingStations && stations.length > 0 && _copy("copy.7cb1d7585a38", { defaultValue: " · {{value1}} found", value1: stations.length })}
                </p>
              )}
            </>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-white/60">
                {t('stages.clipsCount', { count: clips.length, max: MAX_MUSIC_CLIPS, mb: MAX_MUSIC_MB })}
              </p>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading || clips.length >= MAX_MUSIC_CLIPS}
                className="h-7 px-2.5 text-[11px] rounded-lg bg-white/10 hover:bg-white/20 text-white disabled:opacity-40"
              >
                {isUploading ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Plus className="w-3 h-3" />
                )}
                <span className="ml-1.5">{isUploading ? t('stages.uploading') : t('stages.addMusic')}</span>
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*"
                multiple
                onChange={handleUpload}
                className="hidden"
              />
            </div>
          )}

          <div className="max-h-56 overflow-y-auto">
            {isLoadingList &&
              Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  aria-hidden
                  className="flex items-center gap-2.5 p-2"
                >
                  <div className="theme-skeleton h-9 w-9 shrink-0 rounded-lg" />
                  <div className="flex-1 space-y-1.5">
                    <div className="theme-skeleton h-2.5 w-1/2 rounded" />
                    <div className="theme-skeleton h-2 w-1/3 rounded" />
                  </div>
                </div>
              ))}

            {!isLoadingList && list.length === 0 && (tab === 'stations' && (isSearching ? searchFailed : genreFailed) ? (
              <LoadFailed onRetry={isSearching ? refetchSearch : refetchGenre} />
            ) : (
              <p className="py-3 text-xs leading-relaxed text-white/60">
                {tab === 'music'
                  ? t('stages.noClipsYet')
                  : isSearching
                    ? t('stages.noStationsMatch')
                    : t('stages.noStationsAvailable')}
              </p>
            ))}

            {!isLoadingList &&
              list.map((source) => {
                const isOnAir = radioStation?.id === source.id;
                const meta =
                  source.kind === 'track'
                    ? t('stages.yourMusic')
                    : `${getCountryFlag(source.countrycode || '')} ${describe(source.tags, source.bitrate)}`.trim();
                return (
                  <div
                    key={source.id}
                    className={cn(
                      'flex items-center rounded-lg transition-colors',
                      isOnAir ? 'bg-white/15' : 'hover:bg-white/5',
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => void putOnAir(source, list)}
                      aria-pressed={isOnAir}
                      className="flex min-w-0 flex-1 items-center gap-2.5 p-2 text-left"
                    >
                      <SourceArt src={source.favicon} kind={source.kind} className="w-9 h-9" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-white truncate">{source.name}</p>
                        <p className="truncate text-[11px] text-white/60">{meta}</p>
                      </div>
                      {isOnAir && <Radio className="mr-1 h-4 w-4 shrink-0" />}
                    </button>

                    {tab === 'music' && (
                      <button
                        type="button"
                        onClick={() => void handleDelete(source as MusicClip)}
                        className="flex h-11 w-10 shrink-0 items-center justify-center text-white/60 hover:text-white"
                        aria-label={_copy("copy.264fa40661cb", { defaultValue: "Delete {{value1}}", value1: source.name })}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                );
              })}
          </div>
        </div>
      )}
    </HostToolFold>
  );
}
