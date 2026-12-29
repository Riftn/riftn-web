/**
 * Assistant action card
 * =====================
 * The assistant never acts on its own. When someone asks it to "react ❤️ to
 * every post by @jules", "follow @x" or to read their chats, it offers a card,
 * and this is that card: what will happen, a reaction picker where it matters,
 * and one tap to do it (signed in as the person, at /api/assistant-actions).
 * Big cards keep running after the tap, so the card follows their progress.
 */
import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { QueryClientContext } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import CutCheck from '@/components/ui/cut-icons/check';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { getMediaUrl } from '@/lib/api/dehub/core';
import {
  cancelAssistantAction,
  confirmAssistantAction,
  getAssistantAction,
  type AssistantAction,
  type AssistantActionPerson,
} from '@/lib/api/dehub/assistant-actions';
import { POST_REACTIONS, reactionMeta, type PostReaction } from '@/lib/reactions';
import { cn } from '@/lib/utils';
import { profilePath } from '@/lib/profile-path';
import { gapLabel } from '@/features/post/lib/post-spacing';
import { personName, personHandle } from '@/lib/person-name';
import { errorLine } from '@/lib/error-line';

type Choice = PostReaction | 'fitting';

const REQUEST_CATEGORY_KEYS = {
  ui_ux: 'features.uiUx',
  performance: 'features.performance',
  new_feature: 'features.newFeature',
  bug_fix: 'features.bugFix',
  integration: 'features.integration',
  other: 'features.other',
} as const;

function Person({ person }: { person: AssistantActionPerson }) {
  const name = personHandle(person, personName(person));
  return (
    <Link to={person.username ? profilePath(person.username) : '#'} className="flex items-center gap-2 min-w-0">
      <Avatar className="h-7 w-7 shrink-0">
        {person.avatar && <AvatarImage src={getMediaUrl(person.avatar)} alt="" />}
        <AvatarFallback className="text-[10px] bg-transparent text-current ring-1 ring-current opacity-60">{(person.username || '?').slice(0, 2).toUpperCase()}</AvatarFallback>
      </Avatar>
      <span className="truncate text-sm text-white/90">{name}</span>
    </Link>
  );
}

function ChoiceChip({ choice, selected, onPick }: { choice: Choice; selected: boolean; onPick: () => void }) {
  const { t } = useTranslation();
  const label = choice === 'fitting' ? t('assistantCards.fitting', { defaultValue: 'Fitting' }) : reactionMeta(choice).label;
  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={selected}
      aria-label={label}
      title={label}
      className={cn(
        'h-9 min-w-9 px-2 rounded-full text-base leading-none transition-colors border text-foreground',
        // The outline follows the text colour, so the pick shows on every theme.
        selected ? 'bg-white/20 border-white/40 outline outline-2 outline-current outline-offset-2' : 'bg-white/5 border-white/10 hover:bg-white/10',
      )}
    >
      {choice === 'fitting' ? <span className="text-xs font-medium text-white/90">{label}</span> : reactionMeta(choice).emoji}
    </button>
  );
}

/** "Wed 26 Nov, 3:00 PM" in the viewer's own time zone, or "Straight away". */
function PlanTime({ at }: { at: string | null }) {
  const { t, i18n } = useTranslation();
  if (!at) return <>{t('assistantCards.straightAway', { defaultValue: 'Straight away' })}</>;
  const d = new Date(at);
  const locale = i18n.language || undefined;
  return (
    <time dateTime={at}>
      {d.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' })}, {d.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })}
    </time>
  );
}

/** The posts a schedule card will make, in order, each with its time. */
function PlanList({ items }: { items: NonNullable<AssistantAction['preview']['items']> }) {
  const { t } = useTranslation();
  return (
    <ol className="max-h-72 space-y-2 overflow-y-auto pr-1" data-assistant-plan>
      {items.map((item, i) => (
        <li key={i} className="flex items-center gap-2.5 min-w-0">
          {item.photo ? (
            <img src={getMediaUrl(item.photo)} alt="" loading="lazy" className="h-10 w-10 shrink-0 rounded-lg object-cover" />
          ) : (
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[11px] font-semibold text-white/60 ring-1 ring-white/15">{i + 1}</span>
          )}
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-xs font-semibold text-white"><PlanTime at={item.at} /></span>
            <span className="truncate text-xs text-white/60">{item.text || t('assistantCards.photoOnly', { defaultValue: 'Photo, no text' })}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

export function AssistantActionCard({ actionId, initial }: { actionId: string; initial?: AssistantAction }) {
  const { t } = useTranslation();
  const [action, setAction] = useState<AssistantAction | null>(initial ?? null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [choice, setChoice] = useState<Choice | null>(null);
  const alive = useRef(true);
  const poll = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Bare renders (state gallery, tests) have no query client.
  const queryClient = useContext(QueryClientContext);
  const ranHere = useRef(false);

  // Once a card this screen confirmed has finished, the posts and profiles
  // behind it still hold their old likes and follows. Refetch them so the
  // hearts fill in, instead of looking like nothing happened.
  const settle = useCallback((next: AssistantAction) => {
    if (!ranHere.current || next.status !== 'done') return;
    ranHere.current = false;
    if (next.kind === 'react' || next.kind === 'follow' || next.kind === 'unfollow') {
      void queryClient?.invalidateQueries();
    }
  }, [queryClient]);

  const load = useCallback(async () => {
    try {
      const next = await getAssistantAction(actionId);
      setAction(next);
      settle(next);
      setError(null);
      if (alive.current && next.status === 'running') poll.current = setTimeout(load, 1200);
    } catch {
      setError(t('assistantCards.loadFailed', { defaultValue: 'This card could not be loaded. Sign in, or ask again.' }));
    }
  }, [actionId, t, settle]);

  useEffect(() => {
    alive.current = true;
    // `initial` is a fixed card (the state gallery): nothing to fetch.
    if (!initial) load();
    return () => {
      alive.current = false;
      if (poll.current) clearTimeout(poll.current);
    };
  }, [load, initial]);

  const picked: Choice = choice || ((action?.preview.choice as Choice) ?? 'like');
  const count = action?.preview.count ?? 0;

  const confirm = async () => {
    if (!action) return;
    setBusy(true);
    setError(null);
    try {
      const next = await confirmAssistantAction(
        action.id,
        action.kind === 'request_post' ? { requestPost: true } : action.kind === 'react' ? { reaction: picked } : {},
      );
      ranHere.current = true;
      setAction(next);
      settle(next);
      if (alive.current && next.status === 'running') poll.current = setTimeout(load, 1200);
    } catch (e: any) {
      setError(errorLine(e, t('assistantCards.failed', { defaultValue: 'That did not work. Try again.' })));
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    if (!action) return;
    setBusy(true);
    try {
      setAction(await cancelAssistantAction(action.id));
    } finally {
      setBusy(false);
    }
  };

  if (error && !action) {
    return <div className="mt-2 rounded-xl border border-white/10 bg-white/5 p-3 text-xs text-white/60">{error}</div>;
  }
  if (!action) {
    return <div className="mt-2 h-24 rounded-xl theme-skeleton" aria-busy="true" />;
  }

  const { kind, status, preview, result } = action;
  const draft = kind === 'request_post' ? preview.draft : undefined;
  const title =
    kind === 'react'
      ? count === 1
        ? t('assistantCards.reactOne', { defaultValue: 'React to 1 post' })
        : t('assistantCards.reactMany', { count, defaultValue: 'React to {{count}} posts' })
      : kind === 'follow'
        ? t('assistantCards.follow', { count, defaultValue: 'Follow {{count}}' })
        : kind === 'unfollow'
          ? t('assistantCards.unfollow', { count, defaultValue: 'Unfollow {{count}}' })
          : kind === 'request_post'
            ? t('assistantCards.requestDraft', { defaultValue: 'Public request draft' })
            : kind === 'schedule_posts'
            ? count === 1
              ? t('assistantCards.planOne', { defaultValue: 'Plan 1 post' })
              : t('assistantCards.planMany', { count, defaultValue: 'Plan {{count}} posts' })
            : kind === 'post_spacing'
            ? preview.gapMinutes
              ? t('assistantCards.spacingOn', { gap: gapLabel(preview.gapMinutes, t), defaultValue: 'Space out my posts: {{gap}} apart' })
              : t('assistantCards.spacingOff', { defaultValue: 'Stop spacing out my posts?' })
            : preview.allow
            ? t('assistantCards.allowChats', { defaultValue: 'Let the assistant read your chats?' })
            : t('assistantCards.stopChats', { defaultValue: 'Stop the assistant reading your chats?' });

  const confirmLabel =
    kind === 'react'
      ? t('assistantCards.confirmReact', { defaultValue: 'React' })
      : kind === 'follow'
        ? t('assistantCards.confirmFollow', { defaultValue: 'Follow' })
        : kind === 'unfollow'
          ? t('assistantCards.confirmUnfollow', { defaultValue: 'Unfollow' })
          : kind === 'request_post'
            ? t('assistantCards.postRequest', { defaultValue: 'Post to Build' })
            : kind === 'schedule_posts'
            ? t('assistantCards.confirmPlan', { defaultValue: 'Plan them' })
            : kind === 'post_spacing'
            ? preview.gapMinutes
              ? t('assistantCards.confirmSpacingOn', { defaultValue: 'Turn on' })
              : t('assistantCards.confirmSpacingOff', { defaultValue: 'Turn off' })
            : preview.allow
            ? t('assistantCards.confirmAllow', { defaultValue: 'Allow' })
            : t('assistantCards.confirmStop', { defaultValue: 'Stop' });

  const total = result?.total ?? count;
  const done = result?.done ?? 0;

  return (
    <div className="mt-2 w-full max-w-sm rounded-xl border border-white/10 bg-white/5 backdrop-blur-sm p-3 space-y-3" data-assistant-card={kind}>
      <div className="text-sm font-medium text-white">{title}</div>

      {draft && (
        <div className="space-y-2 break-words">
          <div className="text-xs text-white/60">{t(REQUEST_CATEGORY_KEYS[draft.category])}</div>
          <div className="text-sm font-semibold text-white">{draft.title}</div>
          <div className="whitespace-pre-wrap text-xs leading-relaxed text-white/80">{draft.description}</div>
          {!!preview.duplicates?.length && status === 'pending' && (
            <div className="space-y-1 text-xs">
              <div className="font-medium text-white/70">{t('assistantCards.possibleDuplicates', { defaultValue: 'Possible duplicates' })}</div>
              {preview.duplicates.map((request) => (
                <a key={request.id} className="block text-white underline" href={`/build?request=${encodeURIComponent(request.id)}`} target="_blank" rel="noopener">
                  {request.title}
                </a>
              ))}
            </div>
          )}
        </div>
      )}

      {kind === 'react' && preview.author && <Person person={preview.author} />}
      {kind === 'react' && !!preview.alreadyReacted && (
        <div className="text-xs text-white/50">
          {t('assistantCards.skipsAlready', { count: preview.alreadyReacted, defaultValue: 'Skips {{count}} you already reacted to' })}
        </div>
      )}
      {(kind === 'follow' || kind === 'unfollow') && (
        <div className="flex flex-col gap-2">
          {(preview.people || []).map((p) => (
            <Person key={p.address} person={p} />
          ))}
        </div>
      )}
      {kind === 'schedule_posts' && !!preview.items?.length && <PlanList items={preview.items} />}
      {kind === 'schedule_posts' && status === 'pending' && (
        <div className="text-xs text-white/60 leading-relaxed">
          {t('assistantCards.planWhy', { defaultValue: 'Each one waits in Planned, where you can move or cancel it.' })}
        </div>
      )}
      {kind === 'post_spacing' && status === 'pending' && (
        <div className="text-xs text-white/60 leading-relaxed">
          {preview.gapMinutes
            ? t('assistantCards.spacingWhy', { gap: gapLabel(preview.gapMinutes, t), defaultValue: 'Every post you make without a time waits {{gap}} after your last one.' })
            : t('assistantCards.spacingOffWhy', { defaultValue: 'Posts go out as soon as you send them again.' })}
        </div>
      )}
      {kind === 'chat_access' && preview.allow && (
        <div className="text-xs text-white/60 leading-relaxed">
          {t('assistantCards.allowChatsWhy', {
            defaultValue:
              'Only you see what it reads. Direct chats only, and end-to-end encrypted ones stay private. Ask it to stop any time.',
          })}
        </div>
      )}

      {kind === 'react' && status === 'pending' && (
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t('assistantCards.pickReaction', { defaultValue: 'Pick a reaction' })}>
          {[...POST_REACTIONS, 'fitting' as const].map((c) => (
            <ChoiceChip key={c} choice={c} selected={picked === c} onPick={() => setChoice(c)} />
          ))}
        </div>
      )}

      {status === 'running' && (
        <div className="space-y-1.5">
          <div className="relative h-1.5 w-full rounded-full overflow-hidden">
            {/* currentColor, so the bar reads on every theme's text colour. */}
            <div className="absolute inset-0 bg-current opacity-15" />
            <div className="relative h-full bg-current opacity-80 transition-[width] duration-500" style={{ width: `${total ? Math.round((done / total) * 100) : 10}%` }} />
          </div>
          <div className="text-xs text-white/60">
            {t('assistantCards.progress', { done, total, defaultValue: '{{done}} of {{total}}' })}
          </div>
        </div>
      )}

      {status === 'done' && kind === 'request_post' && result?.requestId && (
        <a className="inline-flex items-center gap-2 text-xs text-white underline" href={`/build?request=${encodeURIComponent(result.requestId)}`}>
          <CutCheck className="h-3.5 w-3.5 shrink-0" />
          {t('assistantCards.viewPostedRequest', { defaultValue: 'View posted request' })}
        </a>
      )}
      {status === 'done' && kind === 'schedule_posts' && (
        <Link to="/app/planned" className="inline-flex items-center gap-2 text-xs text-white underline">
          <CutCheck className="h-3.5 w-3.5 shrink-0" />
          {result?.failed
            ? t('assistantCards.donePlanSome', { count: result?.ok ?? 0, failed: result.failed, defaultValue: 'Planned {{count}}, {{failed}} could not be made. See Planned' })
            : t('assistantCards.donePlan', { count: result?.ok ?? 0, defaultValue: 'Planned {{count}}. See Planned' })}
        </Link>
      )}
      {status === 'done' && kind !== 'request_post' && kind !== 'schedule_posts' && (
        <div className="flex items-center gap-2 text-xs text-white/80">
          <CutCheck className="w-3.5 h-3.5 shrink-0" />
          <span>
            {kind === 'react'
              ? t('assistantCards.doneReact', { count: result?.added ?? 0, defaultValue: 'Reacted to {{count}} posts' })
              : kind === 'post_spacing'
                ? result?.gapMinutes
                  ? t('assistantCards.doneSpacingOn', { defaultValue: 'Your posts are now spaced out' })
                  : t('assistantCards.doneSpacingOff', { defaultValue: 'Your posts go out right away again' })
              : kind === 'chat_access'
                ? result?.allowed
                  ? t('assistantCards.doneAllow', { defaultValue: 'Allowed. Ask your question again.' })
                  : t('assistantCards.doneStop', { defaultValue: 'Stopped. It can no longer read your chats.' })
                : t('assistantCards.doneFollow', { count: result?.ok ?? 0, defaultValue: 'Done for {{count}}' })}
            {kind === 'react' && result?.used && (
              <span className="ml-1">{Object.keys(result.used).map((r) => reactionMeta(r as PostReaction)?.emoji).join(' ')}</span>
            )}
          </span>
        </div>
      )}
      {status === 'expired' && (
        <div className="text-xs text-white/50">{t('assistantCards.expired', { defaultValue: 'This card expired. Ask again.' })}</div>
      )}
      {status === 'cancelled' && (
        <div className="text-xs text-white/50">{t('assistantCards.cancelled', { defaultValue: 'Cancelled' })}</div>
      )}
      {status === 'done' && kind === 'react' && (result?.added ?? 0) < total && (
        <div className="text-xs text-white/60">{t('assistantCards.progress', { done: result?.added ?? 0, total })}{!!result?.failed && ' · ' + t('assistantCards.failed')}</div>
      )}
      {status === 'failed' && (
        <div className="text-xs text-white/60">{t('assistantCards.failed', { defaultValue: 'That did not work. Try again.' })}</div>
      )}
      {error && status === 'pending' && <div className="text-xs text-white/60">{error}</div>}

      {status === 'pending' && (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={confirm}
            disabled={busy}
            className="flex-1 h-9 rounded-[10px] bg-white text-black text-sm font-semibold disabled:opacity-60"
          >
            {confirmLabel}
          </button>
          <button
            type="button"
            onClick={cancel}
            disabled={busy}
            className="h-9 px-4 rounded-[10px] border border-white/15 text-sm text-white/80 hover:bg-white/10 disabled:opacity-60"
          >
            {t('assistantCards.cancel', { defaultValue: 'Not now' })}
          </button>
        </div>
      )}
    </div>
  );
}

export default AssistantActionCard;
