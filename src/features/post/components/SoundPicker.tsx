import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { useTranslation as _useCopy } from 'react-i18next';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
import { spanText } from '@/lib/short-span';
/**
 * Sound Picker
 * =============
 * Bottom sheet to put a song on a post. One list and one search over three
 * libraries, shown Riftn first, then Audius, then the free library:
 *  - Audius: free songs from independent artists (Audius Open Music License)
 *  - Riftn: audio posts people uploaded here
 *  - Free library: public domain / CC0 / CC BY music on Wikimedia Commons
 * Pick a song, then pick the part of it the post plays.
 */

import { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from "lucide-react";
import Check from "@/components/ui/cut-icons/check";
import Music from "@/components/ui/cut-icons/music";
import Back from "@/components/ui/cut-icons/back";
import Upload from "@/components/ui/cut-icons/upload";

import Search from "@/components/ui/cut-icons/search";
import Play from "@/components/ui/cut-icons/play";
import Pause from "@/components/ui/cut-icons/pause";

import { useInfiniteQuery } from '@tanstack/react-query';
import { searchNFTs, getMediaUrl, DEHUB_CDN_BASE } from '@/lib/api/dehub';
import type { DeHubNFT } from '@/lib/api/dehub';
import { DEHUB_API_BASE } from '@/lib/api/dehub/core';
import { buildAvatarUrl, buildImageUrl } from '@/lib/media-url';
import { outsideImage } from '@/lib/outside-image';
import { PartRange, PART_MIN, fitPart } from './PartRange';
import { bindSoundWindow, clock, soundWindow, suggestedSoundStart, withSoundWindow, SOUND_SOURCE_NAMES } from '@/lib/sound-window';
import { AppState } from '@/components/app/AppState';
import { LoadFailed } from '@/components/app/LoadFailed';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { walletScopedClient } from '@/lib/supabase-wallet-client';
import { toast } from 'sonner';
import type { AttachedSound } from '../hooks/usePostSound';

export type Library = 'audius' | 'riftn' | 'commons';

/** One song in the list, from any library. */
export interface SoundCandidate {
  key: string;
  library: Library;
  /** Plain stream link, no part or credit yet. */
  url: string;
  title: string;
  creator: string;
  artwork?: string;
  tokenId: string;
  duration?: number;
  pageUrl?: string;
  license?: string;
  licenseUrl?: string;
}

interface OutsideTrack {
  id: string; source: 'audius' | 'commons'; title: string; artist: string; artwork?: string;
  duration: number; streamUrl: string; pageUrl: string; license: string; licenseUrl?: string;
}

interface SoundPickerProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (sound: AttachedSound) => void;
  profileSongUploadWallet?: string;
  currentSound?: AttachedSound | null;
  aboveMomentEditor?: boolean;
  /** Length of the attached video, in seconds: the part matches it. */
  clipSeconds?: number;
  /**
   * Profile song: pick any part with a start and an end handle (5 to 60 s)
   * instead of a set length.
   */
  freePart?: boolean;
  /** Open straight on the part step for this song (state gallery). */
  initialPicked?: SoundCandidate;
  /** @deprecated The list shows every library at once; kept so callers compile. */
  initialLibrary?: Library;
}

const LENGTHS = [15, 30, 60] as const;
const PAGE = 20;
const SONG_BUCKET = 'soundboard-sounds';
const SONG_MAX_MB = 15;
const SONG_FORMATS = {
  mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', aac: 'audio/aac',
  ogg: 'audio/ogg', flac: 'audio/flac', webm: 'audio/webm',
};
type SongExtension = keyof typeof SONG_FORMATS;
type PickedSound = SoundCandidate & { upload?: { file: File; extension: SongExtension } };

function readLocalSongDuration(url: string, signal: AbortSignal): Promise<number> {
  const audio = new Audio();
  return new Promise((resolve, reject) => {
    const finish = (duration?: number) => {
      clearTimeout(timeout);
      signal.removeEventListener('abort', onError);
      audio.onloadedmetadata = audio.onerror = null;
      audio.removeAttribute('src');
      audio.load();
      if (duration && Number.isFinite(duration) && duration > 0) resolve(duration);
      else reject(new Error('Could not read audio metadata'));
    };
    const onError = () => finish();
    const timeout = setTimeout(onError, 15000);
    signal.addEventListener('abort', onError, { once: true });
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => finish(audio.duration);
    audio.onerror = onError;
    audio.src = url;
  });
}

async function fetchOutside(source: 'audius' | 'commons', q: string, offset: number) {
  const params = new URLSearchParams({ source, offset: String(offset) });
  if (q) params.set('q', q);
  const res = await fetch(`${DEHUB_API_BASE}/api/sounds?${params}`);
  if (!res.ok) throw new Error(`sounds ${res.status}`);
  const body = await res.json() as { tracks?: OutsideTrack[]; nextOffset?: number };
  return {
    items: (body.tracks ?? []).map((t): SoundCandidate => ({
      key: t.id, library: t.source, url: t.streamUrl, title: t.title, creator: t.artist,
      artwork: t.artwork, tokenId: '0', duration: t.duration, pageUrl: t.pageUrl,
      license: t.license, licenseUrl: t.licenseUrl,
    })),
    next: body.nextOffset,
  };
}

/** A music video longer than this is a show or a set, not a song. */
const MUSIC_VIDEO_MAX_SECONDS = 15 * 60;

/** Songs on Riftn. `musicVideos` adds the ones posted as videos, open to everyone. */
export async function fetchRiftn(q: string, page: number, musicVideos = false) {
  const searchParams = { page, unit: PAGE, sortMode: 'popular' as const, status: 'all' as const, ...(q ? { search: q } : {}) };
  type Row = DeHubNFT & Record<string, unknown> & { audioUrl?: string; audioDuration?: number; media_url?: string; token_id?: string | number; minterDisplayName?: string; mintername?: string };
  const empty = { data: [] as DeHubNFT[], has_more: false };
  const [audioRes, feedAudioRes, videoRes] = await Promise.all([
    searchNFTs({ ...searchParams, postType: 'audio' }).catch(() => empty),
    searchNFTs({ ...searchParams, postType: 'feed-audio' }).catch(() => empty),
    musicVideos ? searchNFTs({ ...searchParams, postType: 'video', category: 'music' }).catch(() => empty) : empty,
  ]);
  const videos = new Set(videoRes.data);
  const seen = new Set<string>();
  const items = ([...audioRes.data, ...feedAudioRes.data, ...videoRes.data] as Row[]).flatMap((nft): SoundCandidate[] => {
    const tokenId = String(nft.tokenId || nft.id || nft.token_id);
    if (seen.has(tokenId)) return [];
    seen.add(tokenId);
    const isVideo = videos.has(nft);
    if (isVideo && (nft.streamInfo?.isPayPerView || nft.streamInfo?.isLockContent || Number(nft.videoDuration || nft.duration || 0) > MUSIC_VIDEO_MAX_SECONDS)) return [];
    const raw = nft.audioUrl || nft.videoUrl || nft.media_url;
    return [{
      key: `riftn:${tokenId}`, library: 'riftn', tokenId,
      url: isVideo ? `${DEHUB_CDN_BASE}videos/${tokenId}.mp4` : getMediaUrl(raw) ?? `${DEHUB_CDN_BASE}feed-audio/${tokenId}-audio.mp3`,
      title: nft.name?.trim() || nft.title?.trim() || nft.description?.split('\n')[0]?.trim() || 'Untitled',
      creator: nft.minterUsername || nft.minterDisplayName || nft.mintername || 'Unknown',
      // The song's own cover photo when the post has one, else the uploader's photo.
      artwork: (nft.imageUrl ? buildImageUrl(tokenId, nft.imageUrl, 160) : '') || buildAvatarUrl(nft.minter || nft.creator?.id || '', nft.minterAvatarUrl),
      duration: nft.audioDuration || nft.videoDuration || nft.duration,
    }];
  });
  return { items, next: audioRes.has_more || feedAudioRes.has_more || videoRes.has_more ? page + 1 : undefined };
}

/** Where each library's next page starts; a library with nothing left is absent. */
type Cursor = { riftn?: number; audius?: number; commons?: number };

/** The order the one list is shown in. */
const LIBRARY_ORDER: Library[] = ['riftn', 'audius', 'commons'];

/** One page of every library that still has songs, for the single list. */
async function fetchAll(q: string, cursor: Cursor) {
  const none = { items: [] as SoundCandidate[], next: undefined as number | undefined };
  const jobs = [
    cursor.riftn === undefined ? null : fetchRiftn(q, cursor.riftn),
    cursor.audius === undefined ? null : fetchOutside('audius', q, cursor.audius),
    cursor.commons === undefined ? null : fetchOutside('commons', q, cursor.commons),
  ];
  const settled = await Promise.allSettled(jobs.map(job => job ?? Promise.resolve(none)));
  // One library being down should not empty the list; all of them down is an error.
  if (settled.every((result, i) => jobs[i] === null || result.status === 'rejected')) throw new Error('sounds unavailable');
  const page = (i: number) => {
    const result = settled[i];
    return result && result.status === 'fulfilled' ? result.value : none;
  };
  const riftn = page(0);
  const audius = page(1);
  const commons = page(2);
  const next: Cursor = { riftn: riftn.next, audius: audius.next, commons: commons.next };
  return {
    items: [...riftn.items, ...audius.items, ...commons.items],
    next: LIBRARY_ORDER.some(library => next[library] !== undefined) ? next : undefined,
  };
}

/** Stable bar heights per song, so the same song always draws the same wave. */
export function waveFor(seed: string, count: number): number[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return Array.from({ length: count }, (_, i) => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) + i;
    return 0.25 + 0.75 * (((h >>> 0) % 1000) / 1000) * (Math.abs(Math.sin(i * 0.45)) * 0.5 + 0.5);
  });
}

export function SoundPicker({ isOpen, onClose, onSelect, currentSound, clipSeconds, initialPicked, aboveMomentEditor = false, profileSongUploadWallet, freePart = false }: SoundPickerProps) {
  const { t: _copy } = _useCopy();
  const { t } = useTranslation();
  const [search, setSearch] = useSurfaceDraft("features/post/components/SoundPicker.tsx:search", '');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [playingKey, setPlayingKey] = useState<string | null>(null);
  const [picked, setPicked] = useState<PickedSound | null>(initialPicked ?? null);
  const [start, setStart] = useState(initialPicked ? 42 : 0);
  const [length, setLength] = useState<number>(30);
  /** Where a free part ends (profile song); fitted to the song when drawn. */
  const [freeEnd, setFreeEnd] = useState(initialPicked ? 59 : 30);
  const audioRef = useRef<HTMLAudioElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const pendingUpload = useRef<AbortController | null>(null);
  const [readingFile, setReadingFile] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [draggingFile, setDraggingFile] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 400);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => { bindSoundWindow(audioRef.current); });

  const { data, fetchNextPage, hasNextPage, isFetchingNextPage, isLoading, isLoadingError, refetch } = useInfiniteQuery({
    queryKey: ['sound-picker', 'all', debouncedSearch],
    queryFn: ({ pageParam }) => fetchAll(debouncedSearch, pageParam),
    getNextPageParam: (lastPage) => lastPage.next,
    initialPageParam: { riftn: 0, audius: 0, commons: 0 } as Cursor,
    enabled: isOpen,
    staleTime: 5 * 60 * 1000,
  });

  const tracks = useMemo(() => {
    const seen = new Set<string>();
    // Riftn first, then Audius, then the free library, however the pages arrived.
    return (data?.pages.flatMap(p => p.items) ?? [])
      .filter(item => !seen.has(item.key) && !!seen.add(item.key))
      .sort((a, b) => LIBRARY_ORDER.indexOf(a.library) - LIBRARY_ORDER.indexOf(b.library));
  }, [data]);

  const stopPreview = useCallback(() => {
    audioRef.current?.pause();
    setPlayingKey(null);
  }, []);

  const playPreview = useCallback((key: string, url: string) => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playingKey === key && !audio.paused) { stopPreview(); return; }
    if (audio.getAttribute('src') !== url) audio.src = url;
    else if (soundWindow(url)) audio.currentTime = soundWindow(url)!.start;
    audio.play().catch(() => setPlayingKey(current => current === key ? null : current));
    setPlayingKey(key);
  }, [playingKey, stopPreview]);

  useEffect(() => {
    if (!isOpen) { stopPreview(); setPicked(null); }
  }, [isOpen, stopPreview]);

  useEffect(() => () => { pendingUpload.current?.abort(); }, []);

  const localPreviewUrl = picked?.upload ? picked.url : undefined;
  useEffect(() => () => {
    if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
  }, [localPreviewUrl]);

  // The part's length: the video's, or a chosen length for photos.
  const fixedLength = clipSeconds && clipSeconds > 0 ? Math.max(3, Math.round(clipSeconds)) : undefined;
  const duration = picked?.duration && picked.duration > 0 ? picked.duration : undefined;
  // Profile song: any part from 5 to 60 s, picked with two handles.
  const freeRange = freePart && !fixedLength && !!duration && duration >= PART_MIN + 0.5;
  const free = freeRange ? fitPart(start, freeEnd, duration!) : null;
  const partLength = free ? free.end - free.start : Math.min(fixedLength ?? length, duration ?? Infinity);
  const wholeSong = free ? false : !duration || duration <= partLength + 0.5;
  const maxStart = duration && !wholeSong ? Math.max(0, duration - partLength) : 0;
  const partStart = free ? free.start : start;
  const end = free ? free.end : wholeSong ? undefined : start + partLength;

  const pick = useCallback((track: PickedSound) => {
    stopPreview();
    setPicked(track);
    const same = currentSound && currentSound.title === track.title && currentSound.url.split('#')[0] === track.url;
    const kept = same ? soundWindow(currentSound!.url) : null;
    const resumed = same
      ? kept?.start ?? 0
      // A new song opens on its likely chorus rather than the intro.
      : suggestedSoundStart(track.duration, fixedLength ?? length);
    setStart(resumed);
    setFreeEnd(kept?.end ?? resumed + 30);
  }, [currentSound, stopPreview, fixedLength, length]);

  const pickFile = async (file?: File) => {
    if (!file || !profileSongUploadWallet || pendingUpload.current) return;
    const extension = file.name.split('.').pop()?.toLowerCase() as SongExtension | undefined;
    if (!extension || !Object.prototype.hasOwnProperty.call(SONG_FORMATS, extension) || !file.size) {
      toast.error(t('profileSong.invalidAudio', 'Choose a playable audio file.'));
      return;
    }
    if (file.size > SONG_MAX_MB * 1024 * 1024) {
      toast.error(t('profileSong.audioTooLarge', { defaultValue: 'Choose an audio file under {{max}} MB.', max: SONG_MAX_MB }));
      return;
    }
    const request = new AbortController();
    const url = URL.createObjectURL(file);
    pendingUpload.current = request;
    setReadingFile(true);
    let retainPreview = false;
    try {
      const duration = await readLocalSongDuration(url, request.signal);
      if (request.signal.aborted) return;
      const id = crypto.randomUUID();
      pick({
        key: id, library: 'riftn', url, duration, creator: '', tokenId: '0',
        title: file.name.replace(/\.[^.]+$/, '').trim() || file.name,
        upload: { file, extension },
      });
      retainPreview = true;
    } catch {
      if (!request.signal.aborted) toast.error(t('profileSong.invalidAudio', 'Choose a playable audio file.'));
    } finally {
      if (!retainPreview) URL.revokeObjectURL(url);
      pendingUpload.current = null;
      if (!request.signal.aborted) setReadingFile(false);
    }
  };

  const partUrl = useCallback((track: SoundCandidate) => withSoundWindow(
    track.url,
    wholeSong && partStart <= 0 ? null : { start: partStart, end },
    track.library === 'riftn' ? null : { source: track.library, page: track.pageUrl, license: track.license, licenseUrl: track.licenseUrl },
  ), [wholeSong, partStart, end]);

  const confirm = async () => {
    if (!picked || pendingUpload.current) return;
    stopPreview();
    let track = picked;
    if (picked.upload && profileSongUploadWallet) {
      const request = new AbortController();
      pendingUpload.current = request;
      setUploading(true);
      try {
        const { file, extension } = picked.upload;
        const path = `${profileSongUploadWallet.toLowerCase()}/profile-songs/${crypto.randomUUID()}.${extension}`;
        const storage = walletScopedClient(profileSongUploadWallet).storage.from(SONG_BUCKET);
        const { error } = await storage.upload(path, file, { contentType: SONG_FORMATS[extension], upsert: false });
        if (error) throw error;
        if (request.signal.aborted) return;
        track = { ...picked, url: storage.getPublicUrl(path).data.publicUrl };
      } catch {
        if (!request.signal.aborted) toast.error(t('profileSong.uploadFailed', 'Could not upload this song. Try again.'));
        return;
      } finally {
        pendingUpload.current = null;
        if (!request.signal.aborted) setUploading(false);
      }
    }
    onSelect({
      url: partUrl(track),
      title: track.title,
      creator: track.creator,
      creatorAvatar: track.artwork,
      tokenId: track.tokenId,
      duration: track.duration,
      source: track.library,
    });
    setPicked(null);
    onClose();
  };

  // Moving the part restarts the preview at its new start.
  useEffect(() => {
    if (!picked || playingKey !== `part:${picked.key}`) return;
    const audio = audioRef.current;
    if (!audio) return;
    const timer = setTimeout(() => {
      audio.src = partUrl(picked);
      audio.play().catch(() => setPlayingKey(null));
    }, 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partStart, partLength]);

  const bars = useMemo(() => waveFor(picked?.key ?? '', 56), [picked?.key]);

  const credit = picked && picked.library !== 'riftn'
    ? [picked.license, SOUND_SOURCE_NAMES[picked.library]].filter(Boolean).join(' · ')
    : '';

  return (
    <Drawer open={isOpen} onOpenChange={(open) => { if (!open && !uploading) onClose(); }}>
      <DrawerContent
        column
        glass
        overlayClassName={aboveMomentEditor ? 'z-[2147482101]' : undefined}
        className={cn('border-t border-white/10 max-h-[90dvh]', aboveMomentEditor && 'z-[2147482102]')}>
        <DrawerHeader className="pb-3">
          <DrawerTitle className="text-white flex items-center gap-2">
            {picked ? (
              <button
                type="button"
                disabled={uploading}
                onClick={() => { stopPreview(); setPicked(null); }}
                className="-ml-1.5 grid h-8 w-8 place-items-center rounded-lg [@media(hover:hover)]:hover:bg-white/10"
                aria-label={t('common.back')}
              >
                <Back className="h-5 w-5" />
              </button>
            ) : <Music className="w-5 h-5" />}
            {picked ? _copy("copy.55b1ec6f0360", { defaultValue: "Pick the part" }) : _copy("copy.76d311c4cef6", { defaultValue: "Add sound" })}
          </DrawerTitle>
        </DrawerHeader>

        {picked ? (
          <div className="flex flex-col gap-4 px-4 pt-4 pb-6">
            <div className="flex items-center gap-3">
              <SoundArt src={picked.artwork} className="h-14 w-14 rounded-xl" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-base font-semibold text-white">{picked.title}</div>
                <div className="truncate text-sm text-white/60">{picked.creator}</div>
                {credit && (
                  picked.pageUrl ? (
                    <a href={picked.pageUrl} target="_blank" rel="noopener noreferrer" className="block truncate text-[11px] text-white/45 underline-offset-2 hover:underline">© {picked.creator} · {credit}</a>
                  ) : <div className="truncate text-[11px] text-white/45">© {picked.creator} · {credit}</div>
                )}
              </div>
              <button
                type="button"
                onClick={() => playPreview(`part:${picked.key}`, partUrl(picked))}
                className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white text-black"
                aria-label={playingKey === `part:${picked.key}` ? t('audioPost.pause') : t('audioPost.play')}
              >
                {playingKey === `part:${picked.key}` ? <Pause className="h-5 w-5 fill-current" /> : <Play className="h-5 w-5 translate-x-px fill-current" />}
              </button>
            </div>

            {free ? (
              <div className="rounded-2xl bg-white/[0.06] px-3 pt-4 pb-3">
                <PartRange
                  seed={picked.key}
                  duration={duration!}
                  start={free.start}
                  end={free.end}
                  onChange={(s, e) => { setStart(s); setFreeEnd(e); }}
                />
              </div>
            ) : (
            <>
            {/* The song as a wave; the lit stretch is the part the post plays. */}
            <div className="rounded-2xl bg-white/[0.06] px-3 pt-4 pb-3">
              <div className="relative">
                <div className="flex h-14 items-center gap-[2px] text-white" aria-hidden="true">
                  {bars.map((h, i) => {
                    const at = duration ? ((i + 0.5) / bars.length) * duration : 0;
                    const lit = wholeSong || (at >= start && at <= start + partLength);
                    return (
                      <i
                        key={i}
                        className={cn('block flex-1 rounded-full bg-current transition-opacity', lit ? 'opacity-100' : 'opacity-25')}
                        style={{ height: `${Math.round(h * 100)}%` }}
                      />
                    );
                  })}
                </div>
                {!wholeSong && (
                  <input
                    type="range"
                    min={0}
                    max={maxStart}
                    step={0.5}
                    value={Math.min(start, maxStart)}
                    onChange={(e) => setStart(Number(e.target.value))}
                    aria-label={_copy("copy.284b838e96e5", { defaultValue: "Where the part starts" })}
                    className="dh-sound-range absolute inset-0 h-full w-full cursor-grab opacity-0"
                  />
                )}
              </div>
              <div className="mt-2 flex items-center justify-between text-xs tabular-nums text-white/60">
                <span>{clock(wholeSong ? 0 : start)} – {clock(wholeSong ? (duration ?? 0) : start + partLength)}</span>
                <span>{wholeSong ? _copy("copy.46b0e30a32b0", { defaultValue: "Whole song" }) : _copy("copy.3a84120779c5", { defaultValue: "Slide to pick the part" })}</span>
              </div>
            </div>

            {fixedLength ? (
              <p className="text-xs text-white/50">{_copy("copy.1cb1b494ee3b", { defaultValue: "The part matches your video ({{value1}}).", value1: clock(fixedLength) })}</p>
            ) : (
              <div className="flex gap-2">
                {LENGTHS.map(seconds => (
                  <button
                    aria-pressed={length === seconds}
                    key={seconds}
                    type="button"
                    onClick={() => { setLength(seconds); if (duration) setStart(s => Math.min(s, Math.max(0, duration - seconds))); }}
                    className={cn(
                      'h-9 flex-1 rounded-lg text-sm font-medium transition-colors',
                      length === seconds ? 'bg-white/25 text-white ring-1 ring-inset ring-white/60' : 'bg-white/[0.06] text-white/60 hover:bg-white/10',
                    )}
                  >
                    {spanText({ second: seconds })}
                  </button>
                ))}
              </div>
            )}
            </>
            )}

            <button
              type="button"
              onClick={confirm}
              disabled={uploading}
              aria-busy={uploading || undefined}
              className="h-12 w-full rounded-[10px] bg-white text-sm font-semibold text-black transition-opacity hover:opacity-90"
            >
              {uploading ? t('profileSong.uploading', 'Uploading song…') : _copy("copy.0418db35eb35", { defaultValue: "Use this sound" })}
            </button>
          </div>
        ) : (
          <>
            {profileSongUploadWallet && (
              <div
                className="px-4 pt-3"
                onDragOver={(event) => {
                  if (!event.dataTransfer.types.includes('Files')) return;
                  event.preventDefault();
                  event.dataTransfer.dropEffect = readingFile ? 'none' : 'copy';
                  setDraggingFile(!readingFile);
                }}
                onDragLeave={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDraggingFile(false);
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  setDraggingFile(false);
                  void pickFile(event.dataTransfer.files[0]);
                }}
              >
                <input
                  ref={fileInput}
                  type="file"
                  accept={Object.keys(SONG_FORMATS).map((extension) => `.${extension}`).join(',')}
                  hidden
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    event.currentTarget.value = '';
                    void pickFile(file);
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  loading={readingFile}
                  className={cn('w-full border-dashed', draggingFile && 'ring-1 ring-ring')}
                  onClick={() => fileInput.current?.click()}
                >
                  {!readingFile && <Upload aria-hidden />}
                  {t('profileSong.uploadOrDrop', 'Upload or drop an audio file')}
                </Button>
              </div>
            )}
            {/* Search */}
            <div className="px-4 py-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={_copy("copy.db66c92fd9e0", { defaultValue: "Search sounds..." })}
                  className="pl-10 bg-white/5 border-white/10 text-white placeholder:text-white/30"
                />
              </div>
            </div>

            {/* Track list */}
            <div className="flex-1 overflow-y-auto max-h-[50vh] pb-4">
              {isLoading ? (
                <PageRowsLoading rows={7} noTail picture="h-11 w-11" className="gap-5 px-4 py-2.5" />
              ) : isLoadingError ? (
                <LoadFailed icon="audio" size="drawer" onRetry={refetch} />
              ) : tracks.length === 0 ? (
                <AppState
                  icon={debouncedSearch ? 'search' : 'audio'}
                  title={debouncedSearch ? _copy("copy.950e8e5b8f0e", { defaultValue: "No sounds found" }) : _copy("copy.4a8e3a5bada7", { defaultValue: "No audio tracks available" })}
                  kind={debouncedSearch ? 'search-empty' : 'empty'}
                  size="compact"
                />
              ) : (
                <>
                  {tracks.map((track) => {
                    const isSelected = !!currentSound && currentSound.url.split('#')[0] === track.url;
                    const isPlaying = playingKey === track.key;
                    return (
                      <div
                        key={track.key}
                        role="button"
                        tabIndex={0}
                        onClick={() => { if (!pendingUpload.current) pick(track); }}
                        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!pendingUpload.current) pick(track); } }}
                        className={cn('w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-white/5 transition-colors cursor-pointer', isSelected && 'bg-white/10')}
                      >
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); playPreview(track.key, track.url); }}
                          aria-label={isPlaying ? t('audioPost.pause') : t('audioPost.play')}
                          className="relative flex-shrink-0 w-11 h-11 overflow-hidden rounded-lg bg-white/10"
                        >
                          <SoundArt bare src={track.artwork} className="absolute inset-0 h-full w-full" />
                          <span data-keep-dark="" className={cn('absolute inset-0 grid place-items-center bg-black/35 text-white', track.artwork ? '' : 'bg-transparent')}>
                            {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 ml-0.5 fill-current" />}
                          </span>
                        </button>
                        <div className="flex-1 min-w-0">
                          <div className="text-sm text-white font-medium truncate">{track.title}</div>
                          <div className="text-xs text-white/50 truncate">
                            {track.creator}
                            {track.duration ? <span className="text-white/30"> · {clock(track.duration)}</span> : null}
                            {track.license && track.library === 'commons' ? <span className="text-white/30"> · {track.license}</span> : null}
                          </div>
                        </div>
                        {isSelected && <Check className="w-5 h-5 text-white flex-shrink-0" />}
                      </div>
                    );
                  })}

                  {hasNextPage && (
                    <button
                      type="button"
                      onClick={() => fetchNextPage()}
                      disabled={isFetchingNextPage}
                      className="w-full py-3 text-sm text-white/50 hover:text-white/70 transition-colors"
                    >
                      {isFetchingNextPage ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : t('common.loadMore')}
                    </button>
                  )}
                </>
              )}
            </div>
          </>
        )}

        {/* Hidden audio for previewing */}
        <audio
          ref={audioRef}
          onEnded={() => setPlayingKey(null)}
          onError={() => setPlayingKey(null)}
          preload="none"
        />
      </DrawerContent>
    </Drawer>
  );
}

/** `bare` leaves the note icon out: a list row draws its play button in that spot. */
function SoundArt({ src, className, bare }: { src?: string; className?: string; bare?: boolean }) {
  const [failed, setFailed] = useState(false);
  const url = src && !failed ? outsideImage(src) : undefined;
  return url ? (
    <img src={url} alt="" loading="lazy" onError={() => setFailed(true)} className={cn('object-cover', className)} />
  ) : (
    <span className={cn('grid place-items-center bg-white/10 text-white/60', className)}>
      {bare ? null : <Music className="h-5 w-5" />}
    </span>
  );
}
