import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { CharCount } from '@/components/ui/CharCount';
import Check from '@/components/ui/cut-icons/check';
import Clock from '@/components/ui/cut-icons/clock';
import LinkIcon from '@/components/ui/cut-icons/link';
import Next from '@/components/ui/cut-icons/next';
import Video from '@/components/ui/cut-icons/video';
import X from '@/components/ui/cut-icons/close';
import { PanelSheet } from '@/components/app/page-kit/PanelSheet';
import { DehubLinkEmbed } from '@/components/app/cards/DehubLinkEmbed';
import { StatusNote } from '@/components/app/StatusNote';
import { useWhenLabel } from '@/components/app/chat/ScheduledMessages';
import { VoiceRecorder } from '@/components/app/chat/VoiceRecorder';
import { VoiceWaveformPlayer } from '@/components/app/chat/VoiceWaveformPlayer';
import { ScheduleSheet } from '@/features/post/components/ScheduleSheet';
import { useDmVoiceLimit } from '@/hooks/use-voice-reply-limit';
import { getMyPosts } from '@/lib/api/dehub/feed';
import type { UserListItem } from '@/hooks/use-network-people';
import { dehubLinkFor, parseDehubLink } from '@/lib/dehub-links';
import { errorLine } from '@/lib/error-line';
import { formatCount } from '@/lib/format-count';
import { buildFeedImageUrls } from '@/lib/media-url';
import { cn } from '@/lib/utils';
import { voiceRecordingFile } from '@/lib/voice-recording';
import {
  BroadcastRefused,
  broadcastText,
  LIST_MAX_DAYS,
  LIST_MESSAGE_MAX,
  LIST_PER_SEND,
  listBroadcasts,
  planBroadcast,
  sendBroadcast,
  stopBroadcast,
  uniqueRecipients,
  type BroadcastKind,
  type BroadcastSkip,
} from '@/lib/list-broadcast';

const SENT_KEY = ['list-broadcasts'];
const VIDEO_MAX_BYTES = 50 * 1024 * 1024;
const CHIP = 'inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-white/10 bg-white/[0.05] px-2.5 text-[13px] font-semibold text-white transition-colors disabled:opacity-45 [@media(hover:hover)]:hover:bg-white/[0.1]';
/** Why someone is left out. Switching these messages off reads as "not taking messages": that is theirs to say. */
const SKIP_LINES: { reasons: BroadcastSkip[]; key: string }[] = [
  { reasons: ['stranger'], key: 'network.broadcast.outStranger' },
  { reasons: ['closed', 'opted_out'], key: 'network.broadcast.outClosed' },
  { reasons: ['paid'], key: 'network.broadcast.outPaid' },
  { reasons: ['blocked'], key: 'network.broadcast.outBlocked' },
  { reasons: ['encrypted'], key: 'network.broadcast.outEncrypted' },
];

interface Props {
  kind: Extract<BroadcastKind, 'message' | 'share'>;
  recipients: string[];
  /** Rows already on screen, for the faces beside "To". */
  people: UserListItem[];
  me?: string | null;
  onClose: () => void;
}

/**
 * "Send to each": a message, voice note, video or Riftn post to everyone on a
 * list, each in their own private chat, now or later. The server says who
 * gets it and holds the limits, and goes on sending when this is closed.
 */
export function ListBroadcastSheet({ kind: openedAs, recipients, people: rows, me, onClose }: Props) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const whenLabel = useWhenLabel();
  const [text, setText] = useState('');
  const [sharing, setSharing] = useState(openedAs === 'share');
  const [link, setLink] = useState('');
  const [media, setMedia] = useState<{ kind: 'voice' | 'video'; file: File; url: string; seconds?: number } | null>(null);
  const [recording, setRecording] = useState(false);
  const [sendAt, setSendAt] = useState<Date | null>(null);
  const [picking, setPicking] = useState(false);
  const [showOut, setShowOut] = useState(false);
  const [percent, setPercent] = useState(0);
  const videoInput = useRef<HTMLInputElement>(null);
  const voiceLimit = useDmVoiceLimit(true, me);

  useEffect(() => () => { if (media) URL.revokeObjectURL(media.url); }, [media]);
  const attach = (kind: 'voice' | 'video', file: File, seconds?: number) => {
    setSharing(false);
    setMedia({ kind, file, seconds, url: URL.createObjectURL(file) });
  };

  const people = useMemo(() => uniqueRecipients(recipients, me), [recipients, me]);
  const faces = useMemo(() => rows.filter(r => people.includes(r.address.toLowerCase())).slice(0, 5), [rows, people]);
  const parsed = useMemo(() => (link.trim() ? parseDehubLink(link.trim()) : null), [link]);
  const kind: BroadcastKind = media?.kind ?? (sharing ? 'share' : 'message');
  const message = broadcastText(kind, kind === 'voice' ? '' : text, parsed ? link.trim() : undefined);
  const tooMany = people.length > LIST_PER_SEND;

  const plan = useQuery({
    queryKey: ['list-broadcast-plan', kind, sendAt?.getTime() ?? 0, people],
    queryFn: () => planBroadcast({ kind, recipients: people, sendAt }),
    enabled: people.length > 0 && !tooMany,
    placeholderData: before => before,
    staleTime: 60_000,
    gcTime: 0,
    retry: false,
  });
  const reach = plan.data?.allowed.length;
  const out = (plan.data?.skipped ?? []).filter(s => s.reason !== 'self' && s.reason !== 'invalid');

  const mine = useQuery({ queryKey: ['list-share-my-posts'], queryFn: () => getMyPosts(1, 12), enabled: sharing && !parsed, staleTime: 60_000 });
  const posts = mine.data?.result ?? [];

  const send = useMutation({
    mutationFn: () => sendBroadcast({ kind, text: message, recipients: people, sendAt }, plan.data!, media ?? undefined, setPercent),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: SENT_KEY }); },
    onError: () => setPercent(0),
  });

  const explain = (error: unknown, failed: string) => {
    if (error instanceof BroadcastRefused) {
      const key = ({
        duplicate: 'network.broadcast.refusedDuplicate',
        daily_limit: 'network.broadcast.refusedDaily',
        recipient_limit: 'network.broadcast.refusedPeople',
      } as Record<string, string>)[error.code];
      return key ? t(key) : error.message;
    }
    return errorLine(error, t(failed));
  };
  const problem = tooMany ? t('network.broadcast.tooMany', { count: LIST_PER_SEND })
    : send.error ? explain(send.error, 'creators.failedSubmit')
      : plan.error ? explain(plan.error, 'network.broadcast.failed') : null;

  const written = media ? true : sharing ? !!parsed : !!message;
  const ready = written && !recording && !!reach && !tooMany && !plan.isError && !plan.isPlaceholderData;

  if (picking) {
    return (
      <ScheduleSheet
        isOpen
        kind="message"
        scheduledDate={sendAt}
        onClose={() => setPicking(false)}
        onSchedule={(date) => {
          if (date && date.getTime() > Date.now() + LIST_MAX_DAYS * 86_400_000) { toast.error(t('network.broadcast.tooFar', { count: LIST_MAX_DAYS })); return; }
          setSendAt(date);
          setPicking(false);
        }}
      />
    );
  }

  const sent = send.data;
  const footer = sent ? (
    <Button size="lg" className="flex-1" onClick={onClose}>{t('common.done', 'Done')}</Button>
  ) : (
    <Button size="lg" className="flex-1" data-list-broadcast-send disabled={!ready} loading={send.isPending} onClick={() => send.mutate()}>
      {t(sendAt ? 'network.broadcast.scheduleTo' : 'network.broadcast.sendTo', { count: reach ?? people.length })}
    </Button>
  );

  return (
    <PanelSheet
      title={t('network.sendToEach')}
      onClose={onClose}
      locked={send.isPending}
      className="max-h-[88%] md:max-w-md"
      bodyClassName="space-y-3 px-4 pb-2 pt-1"
      data-network-sheet=""
      data-list-broadcast={kind}
      footer={footer}
    >
      {sent ? (
        <p role="status" className="flex items-start gap-2 py-4 text-[14px] leading-5 text-white">
          <Check className="mt-0.5 h-4 w-4 shrink-0" />
          {sendAt
            ? t('network.broadcast.booked', { count: sent.allowed.length, when: whenLabel(sent.sendAt) })
            : t('network.broadcast.onItsWay', { count: sent.allowed.length })}
        </p>
      ) : (
        <>
          <div className="flex min-h-9 items-center gap-2 text-[14px] text-white">
            <span className="text-zinc-400">{t('messages.newDrawer.to')}</span>
            {faces.length > 0 && (
              <span className="flex -space-x-2" aria-hidden="true">
                {faces.map(face => (
                  <span key={face.address} className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-avatar bg-zinc-700 ring-2 ring-background text-[11px] font-semibold text-white">
                    {face.avatarUrl ? <img src={face.avatarUrl} alt="" className="h-full w-full object-cover" /> : (face.displayName || face.username || '?').charAt(0).toUpperCase()}
                  </span>
                ))}
              </span>
            )}
            <span className="min-w-0 flex-1 truncate font-semibold tabular-nums">{t('network.peopleCount', { count: reach ?? people.length, n: formatCount(reach ?? people.length) })}</span>
            {out.length > 0 && (
              <button type="button" aria-expanded={showOut} onClick={() => setShowOut(v => !v)} className="flex min-h-9 shrink-0 items-center gap-1 text-[13px] text-zinc-300">
                {t('network.broadcast.leftOut', { count: out.length })}
                <Next className={cn('h-3.5 w-3.5 transition-transform', showOut && 'rotate-90')} />
              </button>
            )}
          </div>
          {showOut && out.length > 0 && (
            <dl data-list-left-out className="space-y-1.5 text-[13px]">
              {SKIP_LINES.map(line => {
                const n = out.filter(s => line.reasons.includes(s.reason)).length;
                return n > 0 && (
                  <div key={line.key} className="flex justify-between gap-3">
                    <dt className="text-zinc-400">{t(line.key)}</dt>
                    <dd className="tabular-nums text-white">{formatCount(n)}</dd>
                  </div>
                );
              })}
            </dl>
          )}

          {media && (
            <div data-list-media={media.kind} className="flex items-center gap-2">
              {media.kind === 'voice'
                ? <VoiceWaveformPlayer src={media.url} className="min-w-0 flex-1" />
                : <video src={media.url} controls playsInline preload="metadata" className="max-h-56 min-w-0 flex-1 rounded-xl bg-black" />}
              <button type="button" disabled={send.isPending} onClick={() => setMedia(null)} aria-label={t('common.remove')} className="flex h-10 w-10 shrink-0 items-center justify-center text-zinc-300 disabled:opacity-45 [@media(hover:hover)]:hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {sharing && (parsed ? (
            <div className="relative">
              <DehubLinkEmbed link={parsed} compact />
              <button type="button" onClick={() => setLink('')} className="absolute right-2 top-2 rounded-lg bg-black/50 px-2 py-1 text-[12px] font-medium text-white">
                {t('network.broadcast.change')}
              </button>
            </div>
          ) : (
            <>
              <input
                value={link}
                onChange={(e) => setLink(e.target.value)}
                placeholder={t('network.broadcast.pasteLink')}
                aria-label={t('network.broadcast.pasteLink')}
                className="h-10 w-full rounded-xl border border-white/10 bg-white/[0.05] px-3 text-[16px] text-white placeholder:text-zinc-500 focus:outline-none focus-visible:ring-1 focus-visible:ring-white/30 md:text-sm"
              />
              {mine.isLoading ? (
                <div aria-hidden className="grid grid-cols-3 gap-2">
                  {[0, 1, 2].map((i) => <div key={i} className="theme-skeleton aspect-square rounded-xl" />)}
                </div>
              ) : posts.length > 0 && (
                <>
                  <p className="text-[12px] font-medium text-zinc-400">{t('network.broadcast.yourPosts')}</p>
                  <div className="grid grid-cols-3 gap-2">
                    {posts.map((post) => {
                      const image = post.imageUrl ? buildFeedImageUrls([post.imageUrl])?.[0] : undefined;
                      const name = post.title || post.name || `#${post.tokenId}`;
                      return (
                        <button
                          key={post.tokenId}
                          type="button"
                          data-list-share-post={post.tokenId}
                          onClick={() => setLink(dehubLinkFor.post(post.tokenId))}
                          className="flex min-w-0 flex-col gap-1 rounded-xl border border-white/10 bg-white/[0.04] p-1.5 text-left [@media(hover:hover)]:hover:bg-white/[0.08]"
                        >
                          {image
                            ? <img src={image} alt="" loading="lazy" className="aspect-square w-full rounded-lg object-cover" />
                            : <span className="flex aspect-square w-full items-center justify-center rounded-lg bg-white/[0.06] px-1 text-center text-[11px] leading-4 text-zinc-300 line-clamp-4">{name}</span>}
                          <span className="truncate text-[11px] text-zinc-300">{name}</span>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </>
          ))}

          {/* A voice note goes on its own, like in a chat. */}
          {kind !== 'voice' && (
            <div className="relative">
              <textarea
                value={text}
                rows={kind === 'message' ? 4 : 2}
                maxLength={LIST_MESSAGE_MAX}
                disabled={send.isPending}
                onChange={(e) => setText(e.target.value.slice(0, LIST_MESSAGE_MAX))}
                placeholder={kind === 'message' ? t('network.broadcast.writeMessage') : t('network.broadcast.addNote')}
                aria-label={kind === 'message' ? t('network.broadcast.writeMessage') : t('network.broadcast.addNote')}
                className="w-full resize-none rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2.5 pb-5 text-[16px] text-white placeholder:text-zinc-500 focus:outline-none focus-visible:ring-1 focus-visible:ring-white/30 md:text-sm"
              />
              <CharCount length={text.length} max={LIST_MESSAGE_MAX} className="pointer-events-none absolute bottom-2 right-3 text-[11px] text-zinc-500" />
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {!media && !sharing && (
              <VoiceRecorder
                triggerText={t('creator.voice')}
                triggerLabel={t('assistant.voiceNoteStart')}
                triggerClassName={cn(CHIP, 'w-auto')}
                disabled={send.isPending}
                maxDuration={voiceLimit}
                onRecordingChange={setRecording}
                onRecordingComplete={(blob, seconds) => attach('voice', voiceRecordingFile(blob), seconds)}
              />
            )}
            {!media && !sharing && !recording && (
              <>
                <button type="button" className={CHIP} onClick={() => videoInput.current?.click()}><Video className="size-4" />{t('stories.video')}</button>
                <button type="button" className={CHIP} onClick={() => setSharing(true)}><LinkIcon className="size-4" />{t('stories.post')}</button>
              </>
            )}
            {sharing && <button type="button" className={CHIP} onClick={() => { setSharing(false); setLink(''); }}><X className="size-4" />{t('stories.post')}</button>}
            {!recording && (
              <button type="button" data-list-when className={CHIP} disabled={send.isPending} onClick={() => setPicking(true)}>
                <Clock className="size-4" />{sendAt ? whenLabel(sendAt) : t('events.now')}
              </button>
            )}
            <input
              ref={videoInput}
              type="file"
              accept="video/mp4,video/quicktime,video/webm"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                if (file.size > VIDEO_MAX_BYTES) { toast.error(t('network.broadcast.videoTooBig')); return; }
                attach('video', file);
              }}
            />
          </div>

          {send.isPending && media && percent < 100 && <p aria-live="polite" className="text-[12px] tabular-nums text-zinc-400">{Math.round(percent)}%</p>}
          {problem ? <StatusNote role="alert">{problem}</StatusNote>
            : <p className="text-[12px] leading-4 text-zinc-400">{t('network.broadcast.privateNote')}</p>}
        </>
      )}
    </PanelSheet>
  );
}

/** Over the lists: messages still waiting for their time, each with a way to stop it. */
export function WaitingBroadcasts() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const whenLabel = useWhenLabel();
  const sent = useQuery({ queryKey: SENT_KEY, queryFn: listBroadcasts, staleTime: 30_000, retry: false });
  const stop = useMutation({
    mutationFn: stopBroadcast,
    onSuccess: () => toast.success(t('network.broadcast.stopped')),
    onError: (error) => toast.error(errorLine(error, t('network.broadcast.failed'))),
    onSettled: () => queryClient.invalidateQueries({ queryKey: SENT_KEY }),
  });
  const waiting = (sent.data ?? []).filter(b => b.waiting > 0);
  if (!waiting.length) return null;
  return (
    <section data-waiting-broadcasts>
      <h3 className="text-[13px] font-medium leading-5 text-zinc-400">{t('network.broadcast.waiting')}</h3>
      {waiting.map(b => (
        <div key={b._id} className="flex min-h-[52px] items-center gap-3">
          <Clock className="h-5 w-5 shrink-0 text-white" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[14px] font-semibold leading-5 text-white">{b.text || t(b.kind === 'voice' ? 'dm.trayVoice' : 'stories.video')}</span>
            <span className="block truncate text-[13px] leading-5 text-zinc-400">{whenLabel(b.sendAt)} · {t('network.peopleCount', { count: b.waiting, n: formatCount(b.waiting) })}</span>
          </span>
          <Button size="sm" variant="ghost" className="h-9 shrink-0" loading={stop.isPending && stop.variables === b._id} disabled={stop.isPending} onClick={() => stop.mutate(b._id)}>
            {t('creator.stop')}
          </Button>
        </div>
      ))}
    </section>
  );
}
