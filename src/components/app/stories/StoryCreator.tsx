/**
 * Making a moment: record or pick, add to it, share.
 *
 * 1. Camera opens straight away. Tap the shutter for a photo, hold it to
 *    film (up to 60 s), or pick a photo or video from the device.
 * 2. Add words, a drawing, a song or an @mention; trim and mute a video; pick
 *    who sees it (Everyone or Followers).
 * 3. Share closes this at once. Your own tile on the shelf fills as it
 *    uploads, and the moment is up for 24 hours.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { formatCount } from '@/lib/format-count';
import { PhotoStudio, type StudioResult } from '@/features/post/components/PhotoStudio';
import { AtSign, Crop, EyeOff, Sticker, Wand2, Timer, Pencil, RefreshCw, RotateCw, Type, Undo2, Users, Globe2, Volume2, VolumeX, Scissors, Star, Loader2, MessageCircle, MessageCircleOff } from 'lucide-react';
import Back from '@/components/ui/cut-icons/back';
import Close from '@/components/ui/cut-icons/close';
import Images from '@/components/ui/cut-icons/images';
import Music from '@/components/ui/cut-icons/music';
import Check from '@/components/ui/cut-icons/check';
import { SoundPicker } from '@/features/post/components/SoundPicker';
import type { AttachedSound } from '@/features/post/hooks/usePostSound';
import { bindSoundWindow, soundWindow } from '@/lib/sound-window';
import { searchUsersForDM } from '@/lib/api/dehub/dm';
import type { DeHubUser } from '@/lib/api/dehub';
import { getCloseFriends, getStoryShelf, setCloseFriends, STORY_LIFETIMES, type StoryAudience, type StoryLifetime, type StorySong } from '@/lib/api/dehub/stories';
import { getMediaUrl } from '@/lib/api/dehub/core';
import { useRefreshStoryShelf } from '@/hooks/use-story-shelf';
import { useQuery } from '@tanstack/react-query';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import type { StoryRemixSource } from '@/store/storiesStore';
import { backdropCss, composeOverlay, composePhoto, grabFrame, mentionBoxes, OUT_H, OUT_W, PHOTO_BACKDROPS, PHOTO_LOOKS, TEXT_COLORS, type PhotoBackdrop, type PhotoLook, type TextLayer } from './story-compose';
import { CAPTION_FONTS, captionFonts, captionFontStyle, type CaptionFont } from "./caption-fonts";
import { shareMoment } from './story-upload';
import { loadPostMoment, PostMomentError, type PostMomentDetails } from './post-moment';
import { SharedMomentCard, clampMomentRatio, sharedCardWidth } from './SharedMomentCard';
import { cn } from '@/lib/utils';
import { drawFilterOverlay, hasOverlay, loadFrameImage, lookCss, takePendingFilter, type MadeFilter } from '@/lib/made-filters';
import { emptyDraft, FilterMaker, FilterOverlay, FilterRow, FilterShareChip, type MakerDraft } from './MomentFilters';
import '@/styles/stories.css';
import { lockBodyScroll } from '@/lib/body-scroll-lock';
import { personName, personHandle } from '@/lib/person-name';

const MAX_VIDEO_S = 60;
const AUDIENCE_KEY = 'riftn.stories.audience';
/** The saved Close friends list (people picked once, reused for "Only selected people"). */
const CLOSE_FRIENDS_KEY = 'riftn.stories.closeFriends';
function readCloseFriends(): DeHubUser[] {
  try {
    const list = JSON.parse(localStorage.getItem(CLOSE_FRIENDS_KEY) || '[]');
    return Array.isArray(list) ? list.filter((u: DeHubUser) => u && typeof u.address === 'string').slice(0, 50) : [];
  } catch { return []; }
}

/** `blob` is missing only for a video shared from a post: the server cuts it from the post's file. */
type Media = { kind: 'photo' | 'video'; url: string; blob?: Blob; duration?: number; postTokenId?: number; details?: PostMomentDetails };
type Tool = null | 'text' | 'draw' | 'mention' | 'trim' | 'timer' | 'lifetime' | 'audience' | 'sticker' | 'effects' | 'maker';

/** Stickers are big glyph layers: emoji keep their own colours, the shapes take the text colour. */
const STICKER_EMOJI = ['🔥', '😂', '😍', '🥳', '👀', '💯', '🎉', '❤️', '✨', '👏', '🙌', '😎', '🤯', '🫶', '🙏', '💀', '🚀', '⚡', '🌙', '☀️'];
const STICKER_SHAPES = ['→', '←', '↑', '↓', '↗', '↘', '➜', '○', '✓', '✗', '★', '♥', '!', '?'];

const uid = () => Math.random().toString(36).slice(2, 9);

export function StoryCreator({ onClose, remixSource, postTokenId, postImageIndex, photo, seconds, page = false }: { onClose: () => void; /** Laid out in place on the create post page instead of over everything. */ page?: boolean; remixSource?: StoryRemixSource; postTokenId?: number; postImageIndex?: number; /** A picture or video made in the app: the editor starts with it. */ photo?: File; /** How long that video runs. */ seconds?: number }) {
  const { t } = useTranslation();
  const refreshShelf = useRefreshStoryShelf();
  const { data: storyCapabilities } = useQuery({
    queryKey: ['story-posting-capabilities'],
    queryFn: async () => getStoryShelf('', false).then(({ supportsCustomAudience, supportsCustomLifetime, supportsPhotoDuration }) => ({ supportsCustomAudience, supportsCustomLifetime, supportsPhotoDuration })),
    staleTime: 60_000,
    retry: false,
  });
  const [media, setMedia] = useState<Media | null>(() => (photo ? { kind: photo.type.startsWith('video/') ? 'video' : 'photo', blob: photo, url: URL.createObjectURL(photo), duration: seconds } : null));
  const remixLabel = remixSource
    ? t('stories.remixing', { name: remixSource.name, defaultValue: "Remixing {{name}}'s story" })
    : undefined;
  // Shared from a post: Back asks before throwing the moment away, and there is no X.
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  // "Share to Moment": start in the editor with the post already in it.
  useEffect(() => {
    if (postTokenId == null) return;
    let alive = true;
    loadPostMoment(postTokenId, postImageIndex)
      .then(m => { if (alive) setMedia(m); else if (m.blob) URL.revokeObjectURL(m.url); })
      .catch(err => {
        if (!alive) return;
        const reason = err instanceof PostMomentError ? err.reason : 'load';
        toast.error(reason === 'gated'
          ? t('stories.postNotPublic', { defaultValue: 'Only public posts can be shared to a Story.' })
          : reason === 'kind'
            ? t('stories.postNotMedia', { defaultValue: 'Only photo and video posts can be shared to a Story.' })
            : t('stories.couldNotPrepare', { defaultValue: "Couldn't get your story ready. Try again." }));
        onClose();
      });
    return () => { alive = false; };
  }, [postTokenId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (page) return;
    const unlockScroll = lockBodyScroll('story-creator');
    return () => { unlockScroll(); };
  }, [page]);

  const body = (
    <div data-stories data-story-creator data-sc-page={page ? (media ? 'edit' : 'pick') : undefined} data-keep-dark={page ? undefined : ''} role={page ? 'group' : 'dialog'} aria-modal={page ? undefined : true} aria-label={remixLabel ?? (postTokenId != null ? t('stories.shareToMoment', { defaultValue: 'Share to Story' }) : t('stories.newMoment', { defaultValue: 'New story' }))}>
      {media ? (
        <Editor
          media={media}
          remixSourceId={remixSource?.id}
          remixLabel={remixLabel}
          customLifetime={!!storyCapabilities?.supportsCustomLifetime} customAudience={!!storyCapabilities?.supportsCustomAudience} customPhotoDuration={!!storyCapabilities?.supportsPhotoDuration}
          onBack={() => {
            if (media.postTokenId != null || photo) { setConfirmDiscard(true); return; }
            if (media.blob) URL.revokeObjectURL(media.url);
            setMedia(null);
          }}
          onClose={onClose}
          page={page}
          showClose={!page && media.postTokenId == null && !photo}
          onShared={() => refreshShelf()}
        />
      ) : postTokenId != null ? (
        <div data-sc-stage data-sc-post-loading className="grid place-items-center">
          <span role="status" className="w-8 h-8 rounded-full border-2 border-white/25 border-t-white animate-spin" aria-label={t('common.loading', { defaultValue: 'Loading' })} />
          <div data-sc-top>
            <button type="button" data-sc-btn data-sc-close onClick={onClose} aria-label={t('common.close', { defaultValue: 'Close' })}><Close className="w-5 h-5" /></button>
          </div>
        </div>
      ) : (
        <Capture onPicked={setMedia} onClose={onClose} remixLabel={remixLabel} page={page} />
      )}
      <AlertDialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
        <AlertDialogContent className="z-[2147482300]" overlayClassName="z-[2147482200]" data-moment-discard>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('composerKit.discardMoment', { defaultValue: 'Discard this story?' })}</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('profile.ownerQueue.keepEditing', { defaultValue: 'Keep editing' })}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 text-white hover:bg-red-700"
              onClick={() => {
                setConfirmDiscard(false);
                if (media?.blob) URL.revokeObjectURL(media.url);
                onClose();
              }}
            >
              {t('painting.discard', { defaultValue: 'Discard' })}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
  return page ? body : createPortal(body, document.body);
}

// ── Step 1: record or pick ──────────────────────────────────────────

// Windows file pickers can return a blank or generic MIME type for local media.
const pickerTypes = new Map([
  ['jpg', 'image/jpeg'], ['jpeg', 'image/jpeg'], ['png', 'image/png'],
  ['webp', 'image/webp'], ['gif', 'image/gif'], ['avif', 'image/avif'],
  ['mp4', 'video/mp4'], ['m4v', 'video/mp4'], ['mov', 'video/quicktime'], ['webm', 'video/webm'],
]);
const pickerAccept = ['image/*', 'video/*', ...Array.from(pickerTypes.keys(), ext => `.${ext}`)].join(',');

function Capture({ onPicked, onClose, remixLabel, page = false }: { onPicked: (m: Media) => void; onClose: () => void; remixLabel?: string; page?: boolean }) {
  const { t } = useTranslation();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const holdRef = useRef<number | null>(null);
  const startedRef = useRef(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const [facing, setFacing] = useState<'user' | 'environment'>('user');
  const [camera, setCamera] = useState<'starting' | 'on' | 'off'>('starting');
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    let alive = true;
    setCamera('starting');
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: facing, width: { ideal: 1080 }, height: { ideal: 1920 } }, audio: true })
      .catch(() => navigator.mediaDevices.getUserMedia({ video: { facingMode: facing } }))
      .then(stream => {
        if (!alive) { stream.getTracks().forEach(tr => tr.stop()); return; }
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
        setCamera('on');
      })
      .catch(() => alive && setCamera('off'));
    return () => {
      alive = false;
      streamRef.current?.getTracks().forEach(tr => tr.stop());
      streamRef.current = null;
    };
  }, [facing]);

  useEffect(() => {
    if (!recording) return;
    const id = window.setInterval(() => {
      const s = (performance.now() - startedRef.current) / 1000;
      setElapsed(s);
      if (s >= MAX_VIDEO_S) stopRecording();
    }, 100);
    return () => window.clearInterval(id);
  }, [recording]);

  const takePhoto = async () => {
    const v = videoRef.current;
    if (!v || camera !== 'on') return;
    const blob = await grabFrame(v, facing === 'user');
    onPicked({ kind: 'photo', blob, url: URL.createObjectURL(blob) });
  };

  const startRecording = () => {
    const stream = streamRef.current;
    if (!stream || typeof MediaRecorder === 'undefined') return;
    const type = ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9,opus', 'video/webm'].find(m => MediaRecorder.isTypeSupported?.(m));
    const rec = new MediaRecorder(stream, type ? { mimeType: type, videoBitsPerSecond: 4_000_000 } : undefined);
    chunksRef.current = [];
    rec.ondataavailable = e => e.data.size && chunksRef.current.push(e.data);
    rec.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'video/webm' });
      const duration = (performance.now() - startedRef.current) / 1000;
      if (blob.size > 0) onPicked({ kind: 'video', blob, url: URL.createObjectURL(blob), duration: Math.min(MAX_VIDEO_S, duration) });
    };
    recRef.current = rec;
    startedRef.current = performance.now();
    rec.start(250);
    setRecording(true);
  };

  const stopRecording = () => {
    if (recRef.current && recRef.current.state !== 'inactive') recRef.current.stop();
    recRef.current = null;
    setRecording(false);
  };

  // Tap = photo, hold = video.
  const onShutterDown = () => {
    holdRef.current = window.setTimeout(() => { holdRef.current = null; startRecording(); }, 260);
  };
  const onShutterUp = () => {
    if (holdRef.current) {
      window.clearTimeout(holdRef.current);
      holdRef.current = null;
      void takePhoto();
    } else if (recording) {
      stopRecording();
    }
  };

  const onFile = (picked?: File | null) => {
    if (!picked) return;
    let file = picked;
    if (!picked.type || picked.type === 'application/octet-stream') {
      const extension = picked.name.match(/\.([^.]+)$/)?.[1].toLowerCase();
      const type = extension && pickerTypes.get(extension);
      if (type) file = new File([picked], picked.name, { type, lastModified: picked.lastModified });
    }
    if (file.type.startsWith('image/')) {
      onPicked({ kind: 'photo', blob: file, url: URL.createObjectURL(file) });
    } else if (file.type.startsWith('video/')) {
      const url = URL.createObjectURL(file);
      const probe = document.createElement('video');
      probe.preload = 'metadata';
      probe.onloadedmetadata = () => onPicked({ kind: 'video', blob: file, url, duration: probe.duration || undefined });
      probe.onerror = () => onPicked({ kind: 'video', blob: file, url });
      probe.src = url;
    } else {
      toast.error(t('stories.pickPhotoOrVideo', { defaultValue: 'Pick a photo or a video.' }));
    }
  };

  return (
    <>
      <div data-sc-stage>
        {camera !== 'off' ? (
          <video ref={videoRef} autoPlay playsInline muted style={{ transform: facing === 'user' ? 'scaleX(-1)' : undefined }} />
        ) : (
          <div className="absolute inset-0 grid place-items-center p-8 text-center">
            <div>
              <p className="text-[17px] font-semibold mb-2">{t('stories.noCamera', { defaultValue: 'Camera is off' })}</p>
              <p className="text-[14px] text-white/70 mb-5">{t('stories.noCameraBody', { defaultValue: 'Pick a photo or video instead, or allow the camera in your browser.' })}</p>
              <button type="button" data-sc-chip data-st-dark-glass onClick={() => fileRef.current?.click()}>
                <Images className="w-4 h-4" />{t('stories.pick', { defaultValue: 'Pick from device' })}
              </button>
            </div>
          </div>
        )}
        {recording && (
          <div className="absolute left-1/2 -translate-x-1/2 top-[76px] z-[6] px-3 py-1 rounded-full bg-black/50 text-[13px] font-semibold tabular-nums">
            ● {Math.floor(elapsed)}s / {MAX_VIDEO_S}s
          </div>
        )}
      </div>
      <div data-sc-top>
        {!page && <button type="button" data-sc-btn data-sc-close onClick={onClose} aria-label={t('common.close', { defaultValue: 'Close' })}><Close className="w-5 h-5" /></button>}
        {remixLabel && <span data-sc-chip data-st-dark-glass className="min-w-0"><span className="truncate">{remixLabel}</span></span>}
        <span className="flex-1" />
        {camera === 'on' && (
          <button type="button" data-sc-btn data-st-dark-glass onClick={() => setFacing(f => (f === 'user' ? 'environment' : 'user'))} aria-label={t('stories.flip', { defaultValue: 'Flip camera' })}>
            <RefreshCw className="w-5 h-5" />
          </button>
        )}
      </div>
      <input ref={fileRef} type="file" accept={pickerAccept} className="hidden" onChange={e => onFile(e.target.files?.[0])} />
      {page ? (
        <button
          type="button"
          className="cp-drop cp-zone cp-story-pick"
          onClick={() => fileRef.current?.click()}
          onDragOver={e => e.preventDefault()}
          onDrop={e => { e.preventDefault(); onFile(e.dataTransfer.files?.[0]); }}
        >
          <Images />
          <b>{t('createPage.empty.story', { defaultValue: 'Drop a photo or video here' })}</b>
          <span>{t('createPage.empty.storyHint', { defaultValue: 'Or take one with the camera. Stories stay up for 24 hours' })}</span>
          <span className="cp-btn" data-solid="" data-contrast-solid="">{t('createPage.choose', { defaultValue: 'Choose from this computer' })}</span>
        </button>
      ) : (
        <div data-sc-bottom style={{ justifyContent: 'flex-start' }}>
          <button type="button" data-sc-btn data-st-dark-glass onClick={() => fileRef.current?.click()} aria-label={t('stories.pick', { defaultValue: 'Pick from device' })}>
            <Images className="w-5 h-5" />
          </button>
        </div>
      )}
      {camera === 'on' && !recording && (
        <span data-sc-hint>{t('stories.shutterHint', { defaultValue: 'Tap for photo, hold for video' })}</span>
      )}
      {camera === 'on' && (
        <button
          type="button"
          data-sc-shutter
          data-recording={recording ? 'true' : 'false'}
          aria-label={t('stories.shutter', { defaultValue: 'Take a photo, or hold to film' })}
          onPointerDown={onShutterDown}
          onPointerUp={onShutterUp}
          onPointerLeave={() => recording && stopRecording()}
          onContextMenu={e => e.preventDefault()}
        />
      )}
    </>
  );
}

// ── Step 2: add to it, then share ───────────────────────────────────

function useStageBox(ref: React.RefObject<HTMLDivElement>) {
  const [box, setBox] = useState({ w: 360, h: 640 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      const r = el.getBoundingClientRect();
      const w = Math.min(r.width, (r.height * 9) / 16);
      setBox({ w, h: (w * 16) / 9 });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return box;
}

function Editor({ media, onBack, onClose, showClose = true, page = false, onShared, remixSourceId, remixLabel, customLifetime, customAudience, customPhotoDuration }: {
  media: Media;
  onBack: () => void;
  onClose: () => void;
  /** Off for a moment shared from a post: Back is the only way out there. */
  showClose?: boolean;
  /** On the create post page the audience and Share stay in view beside the tools. */
  page?: boolean;
  onShared: () => void;
  remixSourceId?: string;
  remixLabel?: string;
  customLifetime: boolean;
  customAudience: boolean;
  customPhotoDuration: boolean;
}) {
  const { t } = useTranslation();
  const [cropping, setCropping] = useState(false);
  const original = useMemo(() => {
    const { blob } = media;
    if (media.kind !== 'photo' || media.postTokenId != null || !blob || blob.type === 'image/gif') return null;
    return blob instanceof File ? blob : new File([blob], 'camera.jpg', { type: blob.type });
  }, [media]);
  const [edit, setEdit] = useState<{ url: string; edits: StudioResult['edits'] }>();
  useEffect(() => () => {
    if (edit) URL.revokeObjectURL(edit.url);
  }, [edit]);
  const areaRef = useRef<HTMLDivElement>(null);
  const box = useStageBox(areaRef);
  // A shared post shows as a card. One tap on it makes it fill the Moment; another shrinks it back.
  const postKind = media.details?.kind ?? (media.kind === 'video' ? 'video' : 'photo');
  const [postFill, setPostFill] = useState(false);
  const [mediaRatio, setMediaRatio] = useState<number | undefined>();
  const cardRatio = clampMomentRatio(mediaRatio, postKind);
  const sharedPhoto = !!media.details && media.kind === 'photo' && postKind !== 'text' && !postFill;
  const cardWidth = sharedCardWidth(box.w, box.h, cardRatio);
  const canvasWidth = sharedPhoto ? cardWidth : box.w;
  const canvasHeight = sharedPhoto ? cardWidth / cardRatio : box.h;
  const outputHeight = sharedPhoto ? Math.round(OUT_W / cardRatio) : OUT_H;

  const imgRef = useRef<HTMLImageElement>(null);
  const drawRef = useRef<HTMLCanvasElement>(null);
  const strokesRef = useRef<number>(0);
  const [drew, setDrew] = useState(false);
  const [layers, setLayers] = useState<TextLayer[]>([]);
  const hiddenCount = layers.filter(l => l.hidden && l.text.trim()).length;
  const [tool, setTool] = useState<Tool>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [penColor, setPenColor] = useState(TEXT_COLORS[0]);
  const [song, setSong] = useState<AttachedSound | null>(null);
  const [soundOpen, setSoundOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [photoSeconds, setPhotoSeconds] = useState(5);
  const [look, setLook] = useState<PhotoLook>('none');
  // A filter someone made (or the one being made right now, which wins while the maker is open).
  const [madeFilter, setMadeFilter] = useState<MadeFilter | null>(() => takePendingFilter());
  const [draft, setDraft] = useState<MakerDraft>(emptyDraft);
  const activeFilter = tool === 'maker' ? draft : madeFilter;
  const filterLook = activeFilter ? lookCss(activeFilter.look) : undefined;
  const [backdrop, setBackdrop] = useState<PhotoBackdrop>('blur');
  const [trim, setTrim] = useState<[number, number]>([0, Math.min(MAX_VIDEO_S, media.duration || MAX_VIDEO_S)]);
  const [audience, setAudience] = useState<StoryAudience>(() => {
    try { return localStorage.getItem(AUDIENCE_KEY) === 'followers' ? 'followers' : 'everyone'; } catch { return 'everyone'; }
  });
  const [audiencePeople, setAudiencePeople] = useState<DeHubUser[]>([]);
  // Replies are on for every new moment; the top-right switch turns them off for this one.
  const [allowReplies, setAllowReplies] = useState(true);
  const restrictPeople = audience === 'selected' || audience === 'except';
  const audienceLabels = {
    everyone: t('stories.everyone', { defaultValue: 'Everyone' }),
    followers: t('stories.followersOnly', { defaultValue: 'Followers' }),
    selected: t('stories.selectedPeople', { defaultValue: 'Only selected people' }),
    except: t('stories.hideFromPeople', { defaultValue: 'Hide from selected people' }),
    close_friends: t('stories.closeFriends', { defaultValue: 'Close friends' }),
  };
  // Your Close Friends list, kept on your account. Loaded when the privacy
  // panel opens; a list saved only in this browser before is moved up once.
  const [closeFriends, setCloseFriendsList] = useState<DeHubUser[] | null>(null);
  const closeFriendsSave = useRef<number | null>(null);
  const isCloseFriends = audience === 'close_friends';
  useEffect(() => {
    if (!customAudience || closeFriends !== null || (!page && tool !== 'audience' && !isCloseFriends)) return;
    let alive = true;
    getCloseFriends().then(async ({ friends }) => {
      let list: DeHubUser[] = friends.map(f => ({ address: f.address, username: f.username ?? undefined, displayName: f.displayName ?? undefined } as DeHubUser));
      const local = readCloseFriends();
      if (!list.length && local.length) {
        const saved = await setCloseFriends(local.map(u => u.address!)).catch(() => null);
        list = saved ? saved.friends.map(f => ({ address: f.address, username: f.username ?? undefined, displayName: f.displayName ?? undefined } as DeHubUser)) : local;
      }
      if (alive) setCloseFriendsList(list);
    }).catch(() => { if (alive) setCloseFriendsList([]); });
    return () => { alive = false; };
  }, [customAudience, closeFriends, tool, isCloseFriends, page]);
  const changeCloseFriends = (next: DeHubUser[]) => {
    setCloseFriendsList(next);
    if (closeFriendsSave.current) window.clearTimeout(closeFriendsSave.current);
    closeFriendsSave.current = window.setTimeout(() => {
      setCloseFriends(next.map(u => u.address!).filter(Boolean)).catch(() => {
        toast.error(t('common.somethingWentWrong', { defaultValue: 'Something went wrong' }));
      });
    }, 500);
  };
  const audienceBlocked = (restrictPeople && !audiencePeople.length) || (isCloseFriends && !closeFriends?.length);
  const [lifetime, setLifetime] = useState<StoryLifetime>(24);
  const lifetimeLabel = t('stories.lifetime', { defaultValue: 'Story duration' });
  const [busy, setBusy] = useState(false);
  const historyRef = useRef<ImageData[]>([]);

  const editingLayer = layers.find(l => l.id === editing) ?? null;

  // ── Drawing ───────────────────────────────────────────────────────
  useEffect(() => {
    const c = drawRef.current;
    if (!c) return;
    c.width = OUT_W;
    c.height = outputHeight;
  }, [outputHeight]);

  const drawing = useRef<{ x: number; y: number } | null>(null);
  const toCanvas = (e: React.PointerEvent) => {
    const r = drawRef.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * OUT_W, y: ((e.clientY - r.top) / r.height) * outputHeight };
  };
  const onDrawDown = (e: React.PointerEvent) => {
    if (tool !== 'draw') return;
    const ctx = drawRef.current!.getContext('2d')!;
    historyRef.current.push(ctx.getImageData(0, 0, OUT_W, outputHeight));
    if (historyRef.current.length > 20) historyRef.current.shift();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    drawing.current = toCanvas(e);
  };
  const onDrawMove = (e: React.PointerEvent) => {
    if (tool !== 'draw' || !drawing.current) return;
    const ctx = drawRef.current!.getContext('2d')!;
    const p = toCanvas(e);
    ctx.strokeStyle = penColor;
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(drawing.current.x, drawing.current.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    drawing.current = p;
    strokesRef.current += 1;
    if (!drew) setDrew(true);
  };
  const onDrawUp = () => { drawing.current = null; };
  const undoDraw = () => {
    const prev = historyRef.current.pop();
    if (prev) drawRef.current!.getContext('2d')!.putImageData(prev, 0, 0);
    if (!historyRef.current.length) setDrew(false);
  };

  // ── Words ─────────────────────────────────────────────────────────
  const addText = () => {
    const layer: TextLayer = { id: uid(), kind: 'text', text: '', x: 0.5, y: 0.42, size: 0.075, color: TEXT_COLORS[0], box: false };
    setLayers(l => [...l, layer]);
    setEditing(layer.id);
    setTool('text');
  };
  const addSticker = (glyph: string) => {
    const layer: TextLayer = { id: uid(), kind: 'text', text: glyph, x: 0.5, y: 0.45, size: 0.16, color: TEXT_COLORS[0], box: false };
    setLayers(l => [...l, layer]);
    setTool(null);
  };
  const patch = (id: string, p: Partial<TextLayer>) => setLayers(l => l.map(x => (x.id === id ? { ...x, ...p } : x)));
  const finishText = () => {
    setLayers(l => l.filter(x => x.text.trim()));
    setEditing(null);
    setTool(null);
  };

  const dragRef = useRef<{ id: string; dx: number; dy: number; moved: boolean; off: boolean } | null>(null);
  // The layer being carried past the edge of the picture: it fades, and hides on release.
  const [leavingId, setLeavingId] = useState<string | null>(null);
  const onLayerDown = (e: React.PointerEvent, layer: TextLayer) => {
    if (tool === 'draw') return;
    e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const stage = areaRef.current!.querySelector('[data-sc-canvas]')!.getBoundingClientRect();
    dragRef.current = { id: layer.id, dx: e.clientX - (stage.left + layer.x * stage.width), dy: e.clientY - (stage.top + layer.y * stage.height), moved: false, off: false };
  };
  const onLayerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const stage = areaRef.current!.querySelector('[data-sc-canvas]')!.getBoundingClientRect();
    const rawX = (e.clientX - d.dx - stage.left) / stage.width;
    const rawY = (e.clientY - d.dy - stage.top) / stage.height;
    const x = Math.min(0.95, Math.max(0.05, rawX));
    const y = Math.min(0.95, Math.max(0.05, rawY));
    d.moved = true;
    const off = rawX < 0 || rawX > 1 || rawY < 0 || rawY > 1;
    if (off !== d.off) { d.off = off; setLeavingId(off ? d.id : null); }
    patch(d.id, { x, y });
  };
  const onLayerUp = (layer: TextLayer) => {
    const d = dragRef.current;
    dragRef.current = null;
    setLeavingId(null);
    // Let go past the edge: the layer hides and the Hidden pill brings it back.
    if (d?.moved && d.off) {
      patch(layer.id, { hidden: true });
      return;
    }
    if (d && !d.moved && layer.kind === 'text') {
      setEditing(layer.id);
      setTool('text');
    }
  };

  // ── Mentions ──────────────────────────────────────────────────────
  const [query, setQuery] = useState('');
  const [people, setPeople] = useState<DeHubUser[]>([]);
  useEffect(() => {
    if (!page && tool !== 'mention' && tool !== 'audience') return;
    const q = query.trim().replace(/^@/, '');
    if (q.length < 2) { setPeople([]); return; }
    const id = window.setTimeout(() => {
      searchUsersForDM(q, 0, 8).then(r => setPeople(r.items)).catch(() => setPeople([]));
    }, 220);
    return () => window.clearTimeout(id);
  }, [query, tool]);
  const addMention = (u: DeHubUser) => {
    if (!u.address) return;
    const name = personName(u);
    setLayers(l => [...l, { id: uid(), kind: 'mention', text: `@${name}`, x: 0.5, y: 0.6, size: 0.06, color: '#ffffff', box: true, address: u.address!.toLowerCase() }]);
    setQuery('');
    setPeople([]);
    setTool(null);
  };

  // ── Song ──────────────────────────────────────────────────────────
  const songAudio = useRef<HTMLAudioElement | null>(null);
  const selectSong = (next: AttachedSound | null) => {
    songAudio.current?.pause();
    setSong(next);
    if (!next) return;
    // Keep playback inside the selection tap for iOS Safari.
    const audio = songAudio.current ?? new Audio();
    songAudio.current = audio;
    bindSoundWindow(audio);
    audio.src = next.url;
    audio.loop = true;
    void audio.play().catch(() => {});
  };
  useEffect(() => () => songAudio.current?.pause(), []);

  // ── Video preview loop inside the trim ───────────────────────────
  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const loop = () => {
      if (v.currentTime >= trim[1] || v.currentTime < trim[0] - 0.2) v.currentTime = trim[0];
    };
    v.addEventListener('timeupdate', loop);
    return () => v.removeEventListener('timeupdate', loop);
  }, [trim]);

  // ── Share ─────────────────────────────────────────────────────────
  const share = useCallback(async () => {
    if (busy || audienceBlocked) return;
    setBusy(true);
    try {
      try { if (!restrictPeople) localStorage.setItem(AUDIENCE_KEY, audience); } catch { /* private mode */ }
      const written = layers.filter(l => l.text.trim());
      const visible = written.filter(l => !l.hidden);
      const mentions = mentionBoxes(written, outputHeight);
      let songField: StorySong | null = null;
      if (song) {
        const raw = song.url.split('#')[0];
        const audioUrl = /^https:\/\//.test(raw) ? raw : getMediaUrl(raw);
        if (audioUrl && /^https:\/\//.test(audioUrl)) {
          songField = {
            title: song.title,
            artist: song.creator,
            audioUrl,
            artworkUrl: song.creatorAvatar && /^https:\/\//.test(song.creatorAvatar) ? song.creatorAvatar : undefined,
            startMs: Math.round((soundWindow(song.url)?.start ?? 0) * 1000),
            source: song.source,
          };
        }
      }
      // A filter someone made: its look goes into the photo; its wash, vignette and frame go on top (on a video, on its layer).
      const frame = madeFilter?.frameUrl ? await loadFrameImage(madeFilter.frameUrl) : null;
      const filterPaint = madeFilter && hasOverlay(madeFilter)
        ? (ctx: CanvasRenderingContext2D, w: number, h: number) => drawFilterOverlay(ctx, madeFilter, frame, w, h)
        : undefined;
      const fields = { filterId: madeFilter?.id, audience, allowReplies, audienceAddresses: restrictPeople ? audiencePeople.map(user => user.address!) : undefined, expiresInHours: customLifetime ? lifetime : undefined, mentions, song: songField, muted: media.kind === 'video' ? muted : false, remixSourceId, postTokenId: media.postTokenId, postFill: media.postTokenId != null ? postFill : undefined };
      if (media.kind === 'photo') {
        const img = imgRef.current!;
        if (!img.complete) await new Promise(r => { img.onload = r; });
        const blob = await composePhoto(img, drew ? drawRef.current : null, visible, look, backdrop, outputHeight, madeFilter ? { css: lookCss(madeFilter.look) ?? 'none', paint: filterPaint } : undefined, !!edit);
        shareMoment({ kind: 'photo', file: blob, preview: URL.createObjectURL(blob), fields: { ...fields, photoDurationSeconds: customPhotoDuration ? photoSeconds : undefined } }, onShared);
      } else {
        const overlay = await composeOverlay(drawRef.current, drew, visible, filterPaint ? { paint: filterPaint } : undefined);
        shareMoment({
          kind: 'video',
          file: media.blob ?? null,
          overlay,
          preview: '',
          fields: { ...fields, trimStart: trim[0], trimEnd: trim[1] },
        }, onShared);
      }
      songAudio.current?.pause();
      onClose();
    } catch {
      toast.error(t('stories.couldNotPrepare', { defaultValue: "Couldn't get your story ready. Try again." }));
      setBusy(false);
    }
  }, [busy, audience, allowReplies, audiencePeople, restrictPeople, audienceBlocked, customLifetime, lifetime, layers, song, media, edit, muted, drew, trim, photoSeconds, customPhotoDuration, remixSourceId, onShared, onClose, look, backdrop, outputHeight, postFill, madeFilter, t]);

  const isVideo = media.kind === 'video';
  const duration = media.duration || MAX_VIDEO_S;
  const fontPx = (l: TextLayer) => l.size * canvasWidth;
  const preview = isVideo ? (
    <video ref={videoRef} src={media.url} autoPlay loop playsInline muted={muted || !!song} className="absolute inset-0 w-full h-full object-cover"
      onLoadedMetadata={e => { const v = e.currentTarget; if (v.videoWidth && v.videoHeight) setMediaRatio(v.videoWidth / v.videoHeight); }} />
  ) : (
    <PhotoPreview imgRef={imgRef} url={edit?.url ?? media.url} look={look} lookOverride={activeFilter ? filterLook ?? 'none' : undefined} backdrop={backdrop} contain={sharedPhoto || !!edit} onRatio={setMediaRatio} />
  );
  const card = (children?: React.ReactNode) => (
    <SharedMomentCard details={media.details} kind={postKind} ratio={cardRatio} fill={postFill}>{children}</SharedMomentCard>
  );
  const onPostTap = (e: React.MouseEvent) => {
    if (!media.details || tool) return;
    const target = e.target as Element;
    if (target.closest('[data-sc-text], [data-sc-hidden-pill], [data-sv-song], button')) return;
    if (!postFill && !target.closest('[data-sm-card]')) return;
    setPostFill(fill => !fill);
  };

  return (
    <>
      <div ref={areaRef} data-sc-stage style={{ background: 'transparent', display: 'grid', placeItems: 'center' }}>
        <ConditionalCardStage on={sharedPhoto} width={box.w} height={box.h} wrap={card} onClick={onPostTap}>
        <div
          data-sc-canvas
          className={cn('overflow-hidden bg-black', sharedPhoto ? 'absolute inset-0' : 'relative rounded-[20px]')}
          style={{ width: canvasWidth, height: canvasHeight, containerType: 'size' }}
          onPointerMove={onLayerMove}
          onClick={sharedPhoto ? undefined : onPostTap}
        >
          {!media.details || sharedPhoto ? preview
            : postKind === 'text' ? <>{preview}{card()}</>
            : card(preview)}
          <FilterOverlay filter={activeFilter} />
          <canvas
            ref={drawRef}
            data-sc-draw
            className="absolute inset-0 w-full h-full"
            style={{ pointerEvents: tool === 'draw' ? 'auto' : 'none', touchAction: 'none' }}
            onPointerDown={onDrawDown}
            onPointerMove={onDrawMove}
            onPointerUp={onDrawUp}
            onPointerCancel={onDrawUp}
          />
          {layers.filter(l => !l.hidden).map(l => (
            <div
              key={l.id}
              data-sc-text
              style={{
                opacity: leavingId === l.id ? 0.35 : undefined,
                left: `${l.x * 100}%`,
                top: `${l.y * 100}%`,
                transform: `translate(-50%, -50%) rotate(${l.rotation ?? 0}deg)`,
                ...captionFontStyle(l.font),
                fontSize: fontPx(l),
                color: l.box && l.color.toLowerCase() !== '#ffffff' ? l.color : l.box ? '#fff' : l.color,
                textShadow: l.box ? undefined : '0 2px 14px rgba(0,0,0,.45)',
                outline: editing === l.id ? '1px dashed rgba(255,255,255,.6)' : undefined,
              }}
              onPointerDown={e => onLayerDown(e, l)}
              onPointerUp={() => onLayerUp(l)}
              onPointerCancel={() => { dragRef.current = null; setLeavingId(null); }}
            >
              <span style={{ background: l.box ? (l.color.toLowerCase() === '#ffffff' ? 'rgba(0,0,0,.45)' : 'rgba(255,255,255,.92)') : undefined }}>
                {l.text || ' '}
              </span>
            </div>
          ))}
          {hiddenCount > 0 && tool !== 'text' && (
            <button type="button" data-sc-hidden-pill data-st-dark-glass
              className="absolute bottom-3 left-1/2 z-10 inline-flex h-8 -translate-x-1/2 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-white"
              onPointerDown={e => e.stopPropagation()}
              onClick={() => setLayers(ls => ls.map(l => (l.hidden ? { ...l, hidden: false } : l)))}
              aria-label={t('stories.showHidden', { defaultValue: 'Show hidden ({{count}})', count: hiddenCount })}>
              <EyeOff className="h-3.5 w-3.5" aria-hidden />
              {t('stories.hiddenCount', { defaultValue: 'Hidden ({{count}})', count: hiddenCount })}
            </button>
          )}
          {song && (
            <div data-sv-song data-st-dark-glass style={{ top: 72 }}>
              <Music className="w-4 h-4" />
              <span>{song.title}{song.creator ? ` · ${song.creator}` : ''}</span>
              <button type="button" className="ml-1 opacity-80" onClick={() => selectSong(null)} aria-label={t('stories.removeSong', { defaultValue: 'Remove song' })}><Close className="w-3.5 h-3.5" /></button>
            </div>
          )}
        </div>
        </ConditionalCardStage>
      </div>

      <div data-sc-top>
        <button type="button" data-sc-btn data-st-dark-glass onClick={onBack} aria-label={t('common.back', { defaultValue: 'Back' })}><Back className="w-5 h-5" /></button>
        {showClose && <button type="button" data-sc-btn data-sc-close onClick={() => { URL.revokeObjectURL(media.url); onClose(); }} aria-label={t('common.close', { defaultValue: 'Close' })}><Close className="w-5 h-5" /></button>}
        {remixLabel && <span data-sc-chip data-st-dark-glass className="min-w-0"><span className="truncate">{remixLabel}</span></span>}
        <span className="flex-1" />
        {original && (
          <button type="button" data-sc-btn data-st-dark-glass onClick={() => { setTool(null); setCropping(true); }}
            aria-label={t('copy.studio.crop', { defaultValue: 'Crop' })}><Crop className="w-5 h-5" /></button>
        )}
      </div>

      {cropping && original && (
        <PhotoStudio
          zIndex={2147482150}
          photos={[{ original, edits: edit?.edits }]}
          startIndex={0}
          startTab="crop"
          onClose={() => setCropping(false)}
          onDone={([result]) => {
            if (result) {
              setEdit({ url: URL.createObjectURL(result.file), edits: result.edits });
            }
            setCropping(false);
          }}
        />
      )}
      <div data-sc-tools>
        <button type="button" data-sc-btn data-st-dark-glass role="switch" aria-checked={allowReplies}
          onClick={() => {
            const next = !allowReplies;
            setAllowReplies(next);
            toast(next ? t('stories.repliesOn', { defaultValue: 'Replies are on' }) : t('stories.repliesOff', { defaultValue: 'Replies are off' }));
          }}
          aria-label={t('stories.replies', { defaultValue: 'Replies' })}>
          {allowReplies ? <MessageCircle className="w-5 h-5" /> : <MessageCircleOff className="w-5 h-5" />}
        </button>
        {!isVideo && customPhotoDuration && (
          <button type="button" data-sc-btn data-st-dark-glass data-on={tool === 'timer' ? 'true' : 'false'}
            onClick={() => setTool(tl => tl === 'timer' ? null : 'timer')}
            aria-label={t('liveStudio.fields.duration', { defaultValue: 'Seconds on screen' })}>
            <Timer className="w-5 h-5" />
          </button>
        )}
        <button type="button" data-sc-btn data-st-dark-glass data-on={tool === 'text' ? 'true' : 'false'} onClick={addText} aria-label={t('stories.text', { defaultValue: 'Text' })}><Type className="w-5 h-5" /></button>
        <button type="button" data-sc-btn data-st-dark-glass data-on={tool === 'effects' || tool === 'maker' || look !== 'none' || !!madeFilter ? 'true' : 'false'} onClick={() => setTool(tl => (tl === 'effects' || tl === 'maker' ? null : 'effects'))} aria-label={t('stories.effects', { defaultValue: 'Effects' })}><Wand2 className="w-5 h-5" /></button>
        <button type="button" data-sc-btn data-st-dark-glass data-on={tool === 'sticker' ? 'true' : 'false'} onClick={() => setTool(tl => (tl === 'sticker' ? null : 'sticker'))} aria-label={t('stories.stickers', { defaultValue: 'Stickers' })}><Sticker className="w-5 h-5" /></button>
        <button type="button" data-sc-btn data-st-dark-glass data-on={tool === 'draw' ? 'true' : 'false'} onClick={() => setTool(tl => (tl === 'draw' ? null : 'draw'))} aria-label={t('stories.draw', { defaultValue: 'Draw' })}><Pencil className="w-5 h-5" /></button>
        <button type="button" data-sc-btn data-st-dark-glass data-on={song ? 'true' : 'false'} onClick={() => setSoundOpen(true)} aria-label={t('stories.song', { defaultValue: 'Song' })}><Music className="w-5 h-5" /></button>
        <button type="button" data-sc-btn data-st-dark-glass data-on={tool === 'mention' ? 'true' : 'false'} onClick={() => setTool(tl => (tl === 'mention' ? null : 'mention'))} aria-label={t('stories.mention', { defaultValue: 'Mention someone' })}><AtSign className="w-5 h-5" /></button>
        {isVideo && (
          <>
            <button type="button" data-sc-btn data-st-dark-glass data-on={tool === 'trim' ? 'true' : 'false'} onClick={() => setTool(tl => (tl === 'trim' ? null : 'trim'))} aria-label={t('stories.trim', { defaultValue: 'Trim' })}><Scissors className="w-5 h-5" /></button>
            <button type="button" data-sc-btn data-st-dark-glass data-on={muted ? 'true' : 'false'} onClick={() => setMuted(m => !m)} aria-label={muted ? t('stories.unmute', { defaultValue: 'Sound on' }) : t('stories.mute', { defaultValue: 'Mute' })}>
              {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
            </button>
          </>
        )}
      </div>

      {(page || !tool) && (
        <div data-sc-bottom data-sc-send={page ? '' : undefined}>
          {!page && <button
            type="button"
            data-sc-chip
            data-st-dark-glass
            onClick={() => { setQuery(''); setPeople([]); setTool('audience'); }}
          >
            {audience === 'everyone' ? <Globe2 className="w-4 h-4" /> : isCloseFriends ? <Star className="w-4 h-4 text-green-400" fill="currentColor" /> : <Users className="w-4 h-4" />}
            {audienceLabels[audience]}
          </button>}
          {customLifetime ? (
            <button type="button" data-sc-chip data-st-dark-glass onClick={() => setTool('lifetime')} aria-label={`${lifetimeLabel}, ${lifetime}h`}>
              {lifetime}h
            </button>
          ) : <span data-sc-chip data-st-dark-glass>24h</span>}
          <button type="button" data-sc-share onClick={share} disabled={busy || audienceBlocked}>
            {t('stories.share', { defaultValue: 'Share' })}
          </button>
        </div>
      )}

      {(page || tool === 'audience') && (
        <div data-sc-panel data-sc-text-panel data-sc-audience className="max-h-[70dvh] overflow-y-auto">
          <div className="mb-2 flex items-center justify-between">
            <strong>{page ? t('createPage.story.who', { defaultValue: 'Who sees it' }) : t('settings.privacy', { defaultValue: 'Privacy' })}</strong>
            {!page && (
              <button type="button" data-sc-chip data-st-dark-glass onClick={() => { setQuery(''); setTool(null); }}>
                {t('common.done', { defaultValue: 'Done' })}
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(audienceLabels) as StoryAudience[]).filter(mode => customAudience || mode === 'everyone' || mode === 'followers').map(mode => (
              <button key={mode} type="button" data-sc-chip data-st-dark-glass aria-pressed={audience === mode}
                data-sc-close-friends={mode === 'close_friends' ? '' : undefined}
                onClick={() => { if (audience !== mode) setAudiencePeople([]); setAudience(mode); setQuery(''); setPeople([]); }}>
                {audience === mode ? <Check className="size-4" /> : mode === 'close_friends' ? <Star className="size-4 text-green-400" fill="currentColor" /> : null}
                {audienceLabels[mode]}{mode === 'close_friends' && closeFriends?.length ? ` (${formatCount(closeFriends.length)})` : ''}
              </button>
            ))}
          </div>
          {isCloseFriends && (
            <>
              <input value={tool === 'mention' ? '' : query} onFocus={() => { if (tool === 'mention') { setQuery(''); setTool(null); } }} onChange={e => setQuery(e.target.value)} placeholder={t('common.search', { defaultValue: 'Search' })}
                aria-label={t('common.search', { defaultValue: 'Search' })} className="my-2 w-full rounded-full bg-white/10 px-4 py-2" />
              {closeFriends === null && <Loader2 className="my-2 size-5 animate-spin opacity-70" />}
              <div className="flex flex-wrap gap-2">
                {(closeFriends ?? []).map(user => (
                  <button key={user.address} type="button" data-sc-chip data-st-dark-glass
                    onClick={() => changeCloseFriends((closeFriends ?? []).filter(item => item.address !== user.address))}>{personHandle(user, personName(user))} ×</button>
                ))}
              </div>
              {tool !== 'mention' && people.filter(user => user.address && user.username && !(closeFriends ?? []).some(item => item.address?.toLowerCase() === user.address!.toLowerCase())).map(user => (
                <button type="button" key={user.address} className="block py-2" disabled={(closeFriends?.length ?? 0) >= 500}
                  onClick={() => { changeCloseFriends([...(closeFriends ?? []), user]); setQuery(''); setPeople([]); }}>
                  {user.displayName} @{user.username}
                </button>
              ))}
            </>
          )}
          {restrictPeople && (
            <>
              <input value={tool === 'mention' ? '' : query} onFocus={() => { if (tool === 'mention') { setQuery(''); setTool(null); } }} onChange={e => setQuery(e.target.value)} placeholder={t('common.search', { defaultValue: 'Search' })}
                aria-label={t('common.search', { defaultValue: 'Search' })} className="my-2 w-full rounded-full bg-white/10 px-4 py-2" />
              {audiencePeople.map(user => (
                <button key={user.address} type="button" data-sc-chip data-st-dark-glass
                  onClick={() => setAudiencePeople(current => current.filter(item => item.address !== user.address))}>@{user.username} ×</button>
              ))}
              {tool !== 'mention' && people.filter(user => user.address && user.username && !audiencePeople.some(item => item.address === user.address)).map(user => (
                <button type="button" key={user.address} className="block py-2" disabled={audiencePeople.length >= 50}
                  onClick={() => { setAudiencePeople(current => [...current, user]); setQuery(''); setPeople([]); }}>
                  {user.displayName} @{user.username}
                </button>
              ))}
            </>
          )}
        </div>
      )}

      {tool === 'lifetime' && (
        <div data-sc-panel data-sc-text-panel>
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="text-sm font-semibold">{lifetimeLabel}</p>
            <button type="button" data-sc-btn data-st-dark-glass onClick={() => setTool(null)} aria-label={t('common.close', { defaultValue: 'Close' })}><Close className="size-[18px]" /></button>
          </div>
          <div className="flex gap-2">
            {STORY_LIFETIMES.map(hours => (
              <button key={hours} type="button" data-sc-chip data-st-dark-glass aria-pressed={hours === lifetime}
                data-on={hours === lifetime ? 'true' : 'false'}
                onClick={() => { setLifetime(hours); setTool(null); }}>
                {hours}h
              </button>
            ))}
          </div>
        </div>
      )}

      {tool === 'text' && editingLayer && (
        <div data-sc-panel data-sc-text-panel data-st-dark-glass onPointerDown={e => e.stopPropagation()}>
          <textarea
            autoFocus
            style={captionFontStyle(editingLayer.font)}
            value={editingLayer.text}
            maxLength={200}
            rows={2}
            onChange={e => patch(editingLayer.id, { text: e.target.value })}
            placeholder={t('stories.typeSomething', { defaultValue: 'Type something' })}
            className="w-full bg-transparent text-white text-[17px] outline-none resize-none mb-3 placeholder:text-white/80"
          />
          <div data-sc-swatches className="mb-3">
            {TEXT_COLORS.map(c => (
              <button key={c} type="button" style={{ background: c }} data-on={editingLayer.color === c ? 'true' : 'false'} onClick={() => patch(editingLayer.id, { color: c })} aria-label={c} />
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" data-sc-chip data-st-dark-glass data-on={editingLayer.box ? 'true' : 'false'} onClick={() => patch(editingLayer.id, { box: !editingLayer.box })}>
              {editingLayer.box ? t('stories.boxOn', { defaultValue: 'Box on' }) : t('stories.boxOff', { defaultValue: 'Box off' })}
            </button>
            <button type="button" data-sc-chip data-st-dark-glass
              aria-label={`${t('dmVideo.rotate', { defaultValue: 'Rotate' })} · ${editingLayer.rotation ?? 0}°`}
              onClick={() => patch(editingLayer.id, { rotation: ((editingLayer.rotation ?? 0) + 45) % 360 })}>
              <RotateCw className="w-4 h-4" />{editingLayer.rotation ?? 0}°
            </button>
            <select
              data-sc-caption-font
              aria-label={t('stories.captionFont', { defaultValue: 'Caption font' })}
              className="rounded-lg bg-zinc-800 px-2 py-1.5 text-sm text-white"
              value={editingLayer.font ?? 'classic'}
              onChange={event => patch(editingLayer.id, { font: event.target.value as CaptionFont })}
            >
              {captionFonts.map(id => (
                <option key={id} value={id} style={captionFontStyle(id)}>
                  {t(`stories.captionStyles.${id}`, { defaultValue: CAPTION_FONTS[id].label })}
                </option>
              ))}
            </select>
            <input type="range" min={0.045} max={0.14} step={0.005} value={editingLayer.size} onChange={e => patch(editingLayer.id, { size: Number(e.target.value) })} className="flex-1" aria-label={t('articles.textSize', { defaultValue: 'Text size' })} />
            <button type="button" data-sc-btn data-st-dark-glass onClick={finishText} aria-label={t('common.done', { defaultValue: 'Done' })}><Check className="w-5 h-5" /></button>
          </div>
        </div>
      )}

      {tool === 'draw' && (
        <div data-sc-bottom>
          <div data-sc-swatches className="flex-1">
            {TEXT_COLORS.map(c => (
              <button key={c} type="button" style={{ background: c }} data-on={penColor === c ? 'true' : 'false'} onClick={() => setPenColor(c)} aria-label={c} />
            ))}
          </div>
          <button type="button" data-sc-btn data-st-dark-glass onClick={undoDraw} aria-label={t('common.undo', { defaultValue: 'Undo' })}><Undo2 className="w-5 h-5" /></button>
          <button type="button" data-sc-btn data-st-dark-glass onClick={() => setTool(null)} aria-label={t('common.done', { defaultValue: 'Done' })}><Check className="w-5 h-5" /></button>
        </div>
      )}

      {tool === 'maker' && (
        <div data-sc-panel data-st-dark-glass data-sc-effects onPointerDown={e => e.stopPropagation()}>
          <FilterMaker
            draft={draft}
            onChange={setDraft}
            onCancel={() => setTool('effects')}
            onSaved={filter => { setMadeFilter(filter); setLook('none'); setDraft(emptyDraft()); setTool('effects'); }}
          />
        </div>
      )}

      {(tool === 'effects' || (page && !tool)) && (
        <div data-sc-panel data-st-dark-glass data-sc-effects onPointerDown={e => e.stopPropagation()}>
          <div className="flex items-center justify-between mb-2">
            <span className="text-white text-sm font-semibold">{t('stories.effects', { defaultValue: 'Effects' })}</span>
            <button type="button" data-sc-btn data-st-dark-glass onClick={() => setTool(null)} aria-label={t('common.done', { defaultValue: 'Done' })}><Check className="w-5 h-5" /></button>
          </div>
          <span className="block text-white/70 text-xs mb-1">{t('madeFilters.title', { defaultValue: 'Filters people made' })}</span>
          <FilterRow
            selected={madeFilter}
            videoOnly={isVideo}
            onSelect={filter => { setMadeFilter(filter); if (filter) setLook('none'); }}
            onMake={() => setTool('maker')}
          />
          {madeFilter && (
            <div className="flex items-center gap-2 pb-2 text-white/80 text-xs min-w-0">
              <span className="truncate">{madeFilter.author.username ? t('madeFilters.by', { name: `@${madeFilter.author.username}`, defaultValue: 'By {{name}}' }) : null}</span>
              <span className="flex-1" />
              <FilterShareChip filter={madeFilter} />
            </div>
          )}
          {!isVideo && <>
          <span className="block text-white/70 text-xs mb-1">{t('madeFilters.looks', { defaultValue: 'Looks' })}</span>
          <div className="flex gap-2 overflow-x-auto pb-2">
            {(Object.keys(PHOTO_LOOKS) as PhotoLook[]).map(key => (
              <button key={key} type="button" data-sc-chip data-st-dark-glass aria-pressed={!madeFilter && look === key} onClick={() => { setLook(key); setMadeFilter(null); }}>
                {!madeFilter && look === key && <Check className="size-4" />}{t(`stories.looks.${key}`, { defaultValue: key === 'none' ? 'Original' : key[0].toUpperCase() + key.slice(1) })}
              </button>
            ))}
          </div>
          <span className="block text-white/60 text-xs mb-1">{t('stories.backdrop', { defaultValue: 'Background (shows around wide photos)' })}</span>
          <div className="flex gap-2 overflow-x-auto">
            {(Object.keys(PHOTO_BACKDROPS) as PhotoBackdrop[]).map(key => (
              <button key={key} type="button" aria-pressed={backdrop === key} onClick={() => setBackdrop(key)}
                aria-label={t(`stories.backdrops.${key}`, { defaultValue: key })}
                className="size-10 shrink-0 rounded-full border-2"
                style={{ borderColor: backdrop === key ? '#fff' : 'rgba(255,255,255,.25)', background: backdropCss(key) ?? 'rgba(255,255,255,.15)' }}>
                {key === 'blur' && <span className="text-[10px] text-white">{t('stories.backdrops.blur', { defaultValue: 'Blur' })}</span>}
              </button>
            ))}
          </div>
          </>}
        </div>
      )}

      {tool === 'sticker' && (
        <div data-sc-panel data-st-dark-glass data-sc-stickers onPointerDown={e => e.stopPropagation()}>
          <div className="flex items-center justify-between mb-2">
            <span className="text-white text-sm font-semibold">{t('stories.stickers', { defaultValue: 'Stickers' })}</span>
            <button type="button" data-sc-btn data-st-dark-glass onClick={() => setTool(null)} aria-label={t('common.close', { defaultValue: 'Close' })}><Close className="size-[18px]" /></button>
          </div>
          <div className="grid grid-cols-7 gap-1 mb-2">
            {STICKER_EMOJI.map(g => (
              <button key={g} type="button" className="h-11 rounded-xl text-[26px] leading-none hover:bg-white/10" onClick={() => addSticker(g)} aria-label={g}>{g}</button>
            ))}
          </div>
          <span className="block text-white/60 text-xs mb-1">{t('stories.shapes', { defaultValue: 'Arrows and shapes. Tap one after adding it to change its colour, size or angle.' })}</span>
          <div className="grid grid-cols-7 gap-1">
            {STICKER_SHAPES.map(g => (
              <button key={g} type="button" className="h-11 rounded-xl text-[24px] leading-none font-bold text-white hover:bg-white/10" onClick={() => addSticker(g)} aria-label={g}>{g}</button>
            ))}
          </div>
        </div>
      )}

      {tool === 'mention' && (
        <div data-sc-panel data-st-dark-glass onPointerDown={e => e.stopPropagation()}>
          <input
            autoFocus
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={t('stories.searchPeople', { defaultValue: 'Search people' })}
            className="w-full h-11 rounded-full px-4 bg-white/10 text-white outline-none mb-2 placeholder:text-white/50"
          />
          {people.map(u => (
            <button key={u.address || u._id} type="button" className="w-full flex items-center gap-3 py-2 text-left" onClick={() => addMention(u)}>
              <span className="w-8 h-8 rounded-full bg-white/15 shrink-0" />
              <span className="min-w-0">
                <span className="block text-[14px] font-medium truncate">{u.displayName || u.username}</span>
                {u.username && <span className="block text-[12px] text-white/60 truncate">@{u.username}</span>}
              </span>
            </button>
          ))}
        </div>
      )}

      {tool === 'timer' && !isVideo && (
        <div data-sc-panel data-st-dark-glass onPointerDown={e => e.stopPropagation()}>
          <label className="block text-sm font-semibold">
            {t('liveStudio.fields.duration', { defaultValue: 'Seconds on screen' })} · {photoSeconds}s
            <input type="range" min={1} max={60} step={1} value={photoSeconds} className="my-3 w-full"
              onChange={e => setPhotoSeconds(e.target.valueAsNumber)} />
          </label>
          <button type="button" data-sc-chip data-st-dark-glass onClick={() => setTool(null)}>
            <Check className="w-4 h-4" />{t('common.done', { defaultValue: 'Done' })}
          </button>
        </div>
      )}

      {tool === 'trim' && isVideo && (
        <div data-sc-panel data-st-dark-glass onPointerDown={e => e.stopPropagation()}>
          <p className="text-[14px] font-semibold mb-1">{t('stories.trimTitle', { defaultValue: 'Keep up to 60 seconds' })}</p>
          <p className="text-[12px] text-white/60 mb-3 tabular-nums">{trim[0].toFixed(1)}s – {trim[1].toFixed(1)}s</p>
          <label className="block text-[12px] text-white/70 mb-1">{t('stories.start', { defaultValue: 'Start' })}</label>
          <input
            type="range" min={0} max={Math.max(0, duration - 0.5)} step={0.1} value={trim[0]} className="w-full mb-3"
            onChange={e => { const s = Number(e.target.value); setTrim(([, end]) => [s, Math.min(Math.max(end, s + 0.5), s + MAX_VIDEO_S, duration)]); }}
          />
          <label className="block text-[12px] text-white/70 mb-1">{t('stories.end', { defaultValue: 'End' })}</label>
          <input
            type="range" min={0.5} max={duration} step={0.1} value={trim[1]} className="w-full mb-3"
            onChange={e => { const end = Number(e.target.value); setTrim(([s]) => [Math.max(Math.min(s, end - 0.5), end - MAX_VIDEO_S, 0), end]); }}
          />
          <button type="button" data-sc-chip data-st-dark-glass onClick={() => setTool(null)}><Check className="w-4 h-4" />{t('common.done', { defaultValue: 'Done' })}</button>
        </div>
      )}

      {soundOpen && (
        <SoundPicker
          isOpen={soundOpen}
          onClose={() => setSoundOpen(false)}
          aboveMomentEditor
          onSelect={selectSong}
          currentSound={song}
          clipSeconds={isVideo ? Math.round(trim[1] - trim[0]) : photoSeconds}
        />
      )}
    </>
  );
}

/** A shared photo post: its card sits on the 9:16 stage and the editable picture is the card's media. */
function ConditionalCardStage({ on, width, height, wrap, onClick, children }: {
  on: boolean;
  width: number;
  height: number;
  wrap: (children: React.ReactNode) => React.ReactNode;
  onClick: (e: React.MouseEvent) => void;
  children: React.ReactNode;
}) {
  if (!on) return <>{children}</>;
  return (
    <div data-sc-card-stage className="relative" style={{ width, height, containerType: 'size' }} onClick={onClick}>
      {wrap(children)}
    </div>
  );
}

function PhotoPreview({ imgRef, url, look = 'none', lookOverride, backdrop = 'blur', contain = false, onRatio }: { imgRef: React.RefObject<HTMLImageElement>; url: string; look?: PhotoLook; lookOverride?: string; backdrop?: PhotoBackdrop; contain?: boolean; onRatio?: (ratio: number) => void }) {
  const [wide, setWide] = useState(false);
  const fill = backdropCss(backdrop);
  const letterbox = contain || wide;
  return (
    <>
      {letterbox && (fill
        ? <div className="absolute inset-0" style={{ background: fill }} />
        : <img src={url} alt="" className="absolute inset-0 w-full h-full object-cover" style={{ filter: 'blur(40px) brightness(0.6)', transform: 'scale(1.2)' }} />)}
      <img
        ref={imgRef}
        data-sc-media
        src={url}
        alt=""
        draggable={false}
        className="absolute inset-0 w-full h-full"
        style={{ objectFit: letterbox ? 'contain' : 'cover', filter: (lookOverride ?? PHOTO_LOOKS[look]) === 'none' ? undefined : lookOverride ?? PHOTO_LOOKS[look] }}
        onLoad={e => {
          const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
          setWide(w / h > 0.75);
          if (w && h) onRatio?.(w / h);
        }}
      />
    </>
  );
}

export default StoryCreator;
