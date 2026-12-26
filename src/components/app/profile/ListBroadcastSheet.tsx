import { useEffect, useMemo, useRef, useState } from 'react';
import { CharCount } from '@/components/ui/CharCount';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import X from '@/components/ui/cut-icons/close';
import Check from '@/components/ui/cut-icons/check';
import { getMyPosts } from '@/lib/api/dehub/feed';
import { dehubLinkFor, parseDehubLink } from '@/lib/dehub-links';
import { DehubLinkEmbed } from '@/components/app/cards/DehubLinkEmbed';
import { buildFeedImageUrls } from '@/lib/media-url';
import { cn } from '@/lib/utils';
import {
  BroadcastRefused,
  broadcastText,
  LIST_MESSAGE_MAX,
  LIST_PER_SEND,
  previewBroadcast,
  sendBroadcast,
  uniqueRecipients,
  type BroadcastKind,
  type BroadcastPlan,
} from '@/lib/list-broadcast';

type Stage = 'compose' | 'checking' | 'preview' | 'sending' | 'done';

interface Props {
  kind: BroadcastKind;
  /** Shown in the title: the list name, or "3 people" for a selection. */
  audience: string;
  recipients: string[];
  me?: string | null;
  onClose: () => void;
}

/**
 * Message or Share to a Friends list (or the people picked on it). Each
 * person gets their own private chat. Before anything is sent it shows who
 * will get it, who is skipped and why, and what is left today; the server
 * holds the limits, so nothing here can be raised by the client.
 */
export function ListBroadcastSheet({ kind, audience, recipients, me, onClose }: Props) {
  const { t } = useTranslation();
  const [stage, setStage] = useState<Stage>('compose');
  const [text, setText] = useState('');
  const [link, setLink] = useState('');
  const [plan, setPlan] = useState<BroadcastPlan | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [sent, setSent] = useState(0);
  const [failed, setFailed] = useState(0);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && stage !== 'sending') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose, stage]);

  const people = useMemo(() => uniqueRecipients(recipients, me), [recipients, me]);
  const duplicates = recipients.length - people.length;
  const tooMany = people.length > LIST_PER_SEND;
  const parsed = useMemo(() => (link.trim() ? parseDehubLink(link.trim()) : null), [link]);
  const message = broadcastText(kind, text, parsed ? link.trim() : undefined);
  const ready = !!message && (kind === 'message' || !!parsed) && people.length > 0 && !tooMany;

  const mine = useQuery({
    queryKey: ['list-share-my-posts'],
    queryFn: () => getMyPosts(1, 12),
    enabled: kind === 'share',
    staleTime: 60_000,
  });
  const posts = mine.data?.result ?? [];

  const explain = (error: unknown) => {
    if (error instanceof BroadcastRefused) {
      const key = ({
        duplicate: 'network.broadcast.refusedDuplicate',
        daily_limit: 'network.broadcast.refusedDaily',
        recipient_limit: 'network.broadcast.refusedPeople',
        too_many: 'network.broadcast.tooMany',
      } as Record<string, string>)[error.code];
      return key ? t(key, { count: LIST_PER_SEND }) : error.message;
    }
    return t('network.broadcast.failed');
  };

  const check = async () => {
    if (!ready) return;
    setStage('checking'); setRefusal(null);
    try {
      const next = await previewBroadcast(kind, message, people);
      if (!alive.current) return;
      setPlan(next); setStage('preview');
    } catch (error) {
      if (!alive.current) return;
      setRefusal(explain(error)); setStage('compose');
    }
  };

  const send = async () => {
    if (!plan?.allowed.length) return;
    setStage('sending'); setSent(0); setFailed(0);
    try {
      const out = await sendBroadcast(kind, message, plan.allowed, () => alive.current, (_a, outcome) => {
        if (!alive.current) return;
        if (outcome === 'sent') setSent(n => n + 1); else setFailed(n => n + 1);
      });
      if (!alive.current) return;
      setPlan(out.plan); setStage('done');
    } catch (error) {
      if (!alive.current) return;
      setRefusal(explain(error)); setStage('preview');
    }
  };

  const skippedBy = (plan?.skipped ?? []).reduce<Record<string, number>>((acc, s) => {
    const group = s.reason === 'opted_out' ? 'closed' : s.reason === 'invalid' || s.reason === 'self' ? 'other' : s.reason;
    acc[group] = (acc[group] || 0) + 1;
    return acc;
  }, {});

  const title = kind === 'message'
    ? t('network.broadcast.messageTitle', { name: audience })
    : t('network.broadcast.shareTitle', { name: audience });

  return (
    <div data-network-sheet data-list-broadcast={kind} data-vaul-no-drag className="absolute inset-0 z-50 flex flex-col justify-end md:justify-center">
      <button
        type="button"
        aria-label={t('common.close', 'Close')}
        className="absolute inset-0 bg-black/45 animate-in fade-in duration-200"
        onClick={() => { if (stage !== 'sending') onClose(); }}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative mx-2 mb-2 flex max-h-[88%] flex-col overflow-hidden rounded-2xl border border-white/10 bg-zinc-950/90 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-2xl backdrop-blur-2xl animate-in slide-in-from-bottom-8 fade-in duration-300 md:mx-auto md:mb-0 md:w-full md:max-w-md"
      >
        <div className="flex items-center justify-between gap-3 px-4 pb-1 pt-3">
          <h3 className="min-w-0 truncate text-[15px] font-semibold text-white">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            disabled={stage === 'sending'}
            aria-label={t('common.close', 'Close')}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-400 disabled:opacity-40 [@media(hover:hover)]:hover:bg-white/[0.08] [@media(hover:hover)]:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 overflow-y-auto px-4 pb-2 pt-1">
          <p className="text-[13px] leading-5 text-zinc-400">{t('network.broadcast.privateNote')}</p>

          {(stage === 'compose' || stage === 'checking') && (
            <>
              {kind === 'share' && (
                <>
                  {parsed ? (
                    <div className="relative">
                      <DehubLinkEmbed link={parsed} compact />
                      <button
                        type="button"
                        onClick={() => setLink('')}
                        className="absolute right-2 top-2 rounded-lg bg-black/50 px-2 py-1 text-[12px] font-medium text-white"
                      >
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
                        className="h-10 w-full rounded-[10px] border border-white/10 bg-white/[0.05] px-3 text-[16px] text-white placeholder:text-zinc-500 focus:outline-none focus-visible:ring-1 focus-visible:ring-white/30 md:text-sm"
                      />
                      <p className="text-[12px] font-medium text-zinc-400">{t('network.broadcast.yourPosts')}</p>
                      {mine.isLoading ? (
                        <div aria-hidden className="grid grid-cols-3 gap-2">
                          {[0, 1, 2].map((i) => <div key={i} className="theme-skeleton aspect-square rounded-xl" />)}
                        </div>
                      ) : posts.length === 0 ? (
                        <p className="text-[13px] text-zinc-500">{t('network.broadcast.noPosts')}</p>
                      ) : (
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
                      )}
                    </>
                  )}
                </>
              )}

              <div className="relative">
                <textarea
                  value={text}
                  rows={kind === 'message' ? 4 : 2}
                  maxLength={LIST_MESSAGE_MAX}
                  onChange={(e) => setText(e.target.value.slice(0, LIST_MESSAGE_MAX))}
                  placeholder={kind === 'message' ? t('network.broadcast.writeMessage') : t('network.broadcast.addNote')}
                  aria-label={kind === 'message' ? t('network.broadcast.writeMessage') : t('network.broadcast.addNote')}
                  className="w-full resize-none rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2.5 pb-5 text-[16px] text-white placeholder:text-zinc-500 focus:outline-none focus-visible:ring-1 focus-visible:ring-white/30 md:text-sm"
                />
                <CharCount length={text.length} max={LIST_MESSAGE_MAX} className="pointer-events-none absolute bottom-2 right-3 text-[10px] text-zinc-500" />
              </div>

              <p className="text-[12px] text-zinc-400">
                {t('network.broadcast.peopleSelected', { count: people.length })}
                {duplicates > 0 && <> · {t('network.broadcast.duplicates', { count: duplicates })}</>}
              </p>
              {tooMany && <p role="alert" className="text-[13px] text-amber-300">{t('network.broadcast.tooMany', { count: LIST_PER_SEND })}</p>}
              {refusal && <p role="alert" className="text-[13px] text-amber-300">{refusal}</p>}
            </>
          )}

          {(stage === 'preview' || stage === 'sending' || stage === 'done') && plan && (
            <div data-list-broadcast-preview className="space-y-2">
              {kind === 'share' && parsed && <DehubLinkEmbed link={parsed} compact />}
              {!!text.trim() && <p className="whitespace-pre-wrap rounded-xl bg-white/[0.05] px-3 py-2 text-[14px] text-white">{text.trim()}</p>}
              <dl className="divide-y divide-white/[0.06] rounded-xl border border-white/10 text-[13px]">
                <Row label={t('network.broadcast.rowSelected')} value={recipients.length} />
                {duplicates > 0 && <Row label={t('network.broadcast.rowDuplicates')} value={duplicates} />}
                <Row label={t('network.broadcast.rowWillGet')} value={plan.allowed.length} strong />
                {!!skippedBy.blocked && <Row label={t('network.broadcast.skipBlocked')} value={skippedBy.blocked} />}
                {!!skippedBy.closed && <Row label={t('network.broadcast.skipClosed')} value={skippedBy.closed} />}
                {!!skippedBy.paid && <Row label={t('network.broadcast.skipPaid')} value={skippedBy.paid} />}
                {!!skippedBy.other && <Row label={t('network.broadcast.skipOther')} value={skippedBy.other} />}
                <Row label={t('network.broadcast.rowDelivery')} value={t('network.broadcast.deliveryPrivate')} />
                <Row label={t('network.broadcast.rowLeft')} value={t('network.broadcast.leftValue', { sends: plan.broadcastsLeft, people: plan.recipientsLeft })} />
              </dl>
              {stage === 'sending' && (
                <p aria-live="polite" className="flex items-center gap-2 text-[13px] text-zinc-300">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {t('network.broadcast.sendingProgress', { done: sent + failed, total: plan.allowed.length })}
                </p>
              )}
              {stage === 'done' && (
                <p role="status" className="flex items-center gap-2 text-[13px] text-white">
                  <Check className="h-4 w-4" />
                  {t('network.broadcast.doneSummary', { count: sent })}
                  {failed > 0 && <span className="text-amber-300">· {t('network.broadcast.doneFailed', { count: failed })}</span>}
                </p>
              )}
              {refusal && <p role="alert" className="text-[13px] text-amber-300">{refusal}</p>}
            </div>
          )}
        </div>

        <div className="flex gap-2 px-4 pt-2">
          {stage === 'preview' && (
            <button
              type="button"
              onClick={() => { setStage('compose'); setRefusal(null); }}
              className="h-11 flex-1 rounded-xl bg-white/[0.08] text-[14px] font-semibold text-white [@media(hover:hover)]:hover:bg-white/[0.12]"
            >
              {t('network.broadcast.edit')}
            </button>
          )}
          {stage === 'done' ? (
            <button type="button" onClick={onClose} data-contrast-solid="" className={solid}>{t('common.done', 'Done')}</button>
          ) : stage === 'preview' || stage === 'sending' ? (
            <button
              type="button"
              data-list-broadcast-send
              data-contrast-solid=""
              disabled={stage === 'sending' || !plan?.allowed.length}
              onClick={() => void send()}
              className={solid}
            >
              {t('network.broadcast.sendTo', { count: plan?.allowed.length ?? 0 })}
            </button>
          ) : (
            <button
              type="button"
              data-list-broadcast-check
              data-contrast-solid=""
              disabled={!ready || stage === 'checking'}
              onClick={() => void check()}
              className={solid}
            >
              {stage === 'checking' ? <Loader2 className="mx-auto h-4 w-4 animate-spin" /> : t('network.broadcast.review')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

const solid = cn(
  'h-11 flex-1 rounded-xl bg-white text-[14px] font-semibold text-zinc-950 transition-[background-color,transform] active:scale-[0.98] disabled:opacity-45',
  '[@media(hover:hover)]:hover:bg-zinc-200 [html[data-system-tone=light]_&]:bg-[#111114] [html[data-system-tone=light]_&]:text-white [html[data-theme=light]_&]:bg-[#111114] [html[data-theme=light]_&]:text-white',
);

function Row({ label, value, strong }: { label: string; value: React.ReactNode; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 px-3 py-2">
      <dt className="text-zinc-400">{label}</dt>
      <dd className={cn('text-right tabular-nums', strong ? 'font-semibold text-white' : 'text-zinc-200')}>{value}</dd>
    </div>
  );
}
