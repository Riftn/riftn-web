/**
 * The "Start a debate" fields. Used on the Debates page itself (with a card
 * under them showing how the debate will look) and in CreateDebateDialog.
 * What has been typed lives in `useDebateDraft`, so closing the dialog or
 * tapping a topic idea never loses it.
 */
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import Plus from '@/components/ui/cut-icons/add';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { Switch } from '@/components/ui/switch';
import { DebateFace } from '@/components/app/debates/DebateFace';
import { TIME_LIMITS, createDebate, type DebateSide, type Me, type VolunteerSide } from '@/lib/debates';

const INPUT = 'h-11 w-full rounded-[10px] border border-white/10 bg-white/5 px-3 text-[16px] outline-none placeholder:!opacity-50';
/** Drawn as a shadow: a flat theme drops the borders of boxes inside a section. */
const LINE = { boxShadow: 'inset 0 0 0 1px var(--kit-hairline, rgb(255 255 255 / 0.12))' };
const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export interface DebateDraft {
  title: string;
  sideA: string;
  sideB: string;
  mySide: VolunteerSide | null;
  moderator: boolean;
  timeLimit: number | null;
  votes: boolean;
}

const EMPTY: DebateDraft = { title: '', sideA: '', sideB: '', mySide: 'a', moderator: false, timeLimit: null, votes: true };

export function useDebateDraft() {
  const [draft, setDraft] = useState(EMPTY);
  const change = useCallback((next: Partial<DebateDraft>) => setDraft(d => ({ ...d, ...next })), []);
  return { draft, change };
}

export function DebateForm({ draft, change, me, onSignIn, onCreated, submitLabel, preview = false }: ReturnType<typeof useDebateDraft> & {
  me: Me | null;
  /** Signed-out people can fill the form in; posting asks them to sign in. */
  onSignIn?: () => void;
  onCreated: (id: string, title: string) => void | Promise<void>;
  submitLabel?: string;
  preview?: boolean;
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const { title, sideA, sideB, moderator, timeLimit, votes } = draft;
  const mySide = draft.mySide === 'mod' && !moderator ? null : draft.mySide;
  const ready = title.trim().length >= 4 && sideA.trim() && sideB.trim();

  const submit = async () => {
    if (!ready) return;
    if (!me) { onSignIn?.(); return; }
    setBusy(true);
    try {
      const topic = title.trim();
      const id = await createDebate(me, { title: topic, sideA: sideA.trim(), sideB: sideB.trim(), moderator, timeLimit, votes, mySide });
      change({ title: '', sideA: '', sideB: '' });
      await onCreated(id, topic);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const sideChoices: { id: VolunteerSide | null; label: string }[] = [
    { id: 'a', label: sideA.trim() || t('debates.sideA', { defaultValue: 'Side A' }) },
    { id: 'b', label: sideB.trim() || t('debates.sideB', { defaultValue: 'Side B' }) },
    ...(moderator ? [{ id: 'mod' as const, label: t('debates.moderate', { defaultValue: 'Moderate' }) }] : []),
    { id: null, label: t('debates.justWatch', { defaultValue: 'Not yet' }) },
  ];

  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
        {t('debates.topic', { defaultValue: 'Topic' })}
        <input className={INPUT} value={title} maxLength={140} onChange={e => change({ title: e.target.value })}
          placeholder={t('debates.topicHint', { defaultValue: 'Is AI a bigger opportunity or threat?' })} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="flex min-w-0 flex-col gap-1.5 text-[13px] font-semibold">
          {t('debates.sideA', { defaultValue: 'Side A' })}
          <input className={INPUT} value={sideA} maxLength={80} onChange={e => change({ sideA: e.target.value })}
            placeholder={t('debates.sideAHint', { defaultValue: 'Opportunity' })} />
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 text-[13px] font-semibold">
          {t('debates.sideB', { defaultValue: 'Side B' })}
          <input className={INPUT} value={sideB} maxLength={80} onChange={e => change({ sideB: e.target.value })}
            placeholder={t('debates.sideBHint', { defaultValue: 'Threat' })} />
        </label>
      </div>
      <div className="flex flex-col gap-2 pt-1">
        <p className="text-[13px] font-semibold">{t('debates.options', { defaultValue: 'Options' })}</p>
        <label className="flex items-center justify-between gap-3 text-[14px]">
          <span>{t('debates.optModerator', { defaultValue: 'Moderator' })}<span className="block text-[12px] opacity-70">{t('debates.optModeratorHint', { defaultValue: 'Someone runs the debate and keeps time' })}</span></span>
          <Switch checked={moderator} onCheckedChange={on => change({ moderator: on })} />
        </label>
        <label className="flex items-center justify-between gap-3 text-[14px]">
          <span>{t('debates.optVotes', { defaultValue: 'Audience votes' })}<span className="block text-[12px] opacity-70">{t('debates.optVotesHint', { defaultValue: 'Listeners vote on who won' })}</span></span>
          <Switch checked={votes} onCheckedChange={on => change({ votes: on })} />
        </label>
        <div className="flex flex-col gap-1.5">
          <span className="text-[14px]">{t('debates.optTime', { defaultValue: 'Time limit' })}</span>
          <div className="flex flex-wrap gap-2">
            <button type="button" data-kit-chip data-size="sm" data-active={timeLimit === null} onClick={() => change({ timeLimit: null })}>
              {t('debates.noLimit', { defaultValue: 'None' })}
            </button>
            {TIME_LIMITS.map(m => (
              <button key={m} type="button" data-kit-chip data-size="sm" data-active={timeLimit === m} onClick={() => change({ timeLimit: m })}>
                {t('debates.minutes', { defaultValue: '{{n}} min', n: m })}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-[13px] font-semibold">{t('debates.yourSide', { defaultValue: 'Your side' })}</span>
        <div className="flex flex-wrap gap-2">
          {sideChoices.map(c => (
            <button key={String(c.id)} type="button" data-kit-chip data-size="sm" data-active={mySide === c.id}
              className="max-w-full truncate" onClick={() => change({ mySide: c.id })}>{c.label}</button>
          ))}
        </div>
      </div>
      {preview ? <DebatePreview draft={{ ...draft, mySide }} me={me} /> : null}
      <KitButton className="mt-1 w-full" disabled={!ready || busy} onClick={() => void submit()}>
        {submitLabel ?? t('debates.post', { defaultValue: 'Post debate' })}
      </KitButton>
    </div>
  );
}

/** The debate as others will see it, changing as the fields do. */
function DebatePreview({ draft, me }: { draft: DebateDraft; me: Me | null }) {
  const { t } = useTranslation();
  const meta = [
    me?.username ? t('debates.by', { defaultValue: 'by @{{name}}', name: me.username }) : null,
    draft.moderator ? t('debates.optModerator', { defaultValue: 'Moderator' }) : null,
    draft.timeLimit ? t('debates.minutes', { defaultValue: '{{n}} min', n: draft.timeLimit }) : null,
    draft.votes ? t('debates.optVotes', { defaultValue: 'Audience votes' }) : null,
  ].filter(Boolean).join(' · ');

  const seat = (side: DebateSide, name: string) => {
    const mine = draft.mySide === side;
    return (
      <div className="flex min-w-0 flex-col items-center gap-2 rounded-[10px] p-3 text-center" style={LINE}>
        <p className="line-clamp-2 max-w-full break-words text-[14px] font-semibold leading-snug">{name}</p>
        {mine && me ? (
          <DebateFace person={me} size="h-12 w-12" />
        ) : (
          <span className="flex h-12 w-12 items-center justify-center rounded-[10px] border border-dashed border-current opacity-60">
            <Plus className="h-5 w-5" />
          </span>
        )}
        <p className="text-[12px] opacity-80">
          {mine ? t('debates.you', { defaultValue: 'You' }) : t('debates.openSeat', { defaultValue: 'Open seat' })}
        </p>
      </div>
    );
  };

  return (
    <div data-debate-preview className="flex flex-col gap-2 border-t border-white/10 pt-3">
      <p className="text-[13px] font-semibold">{t('debates.preview', { defaultValue: 'How it will look' })}</p>
      <div>
        <p className="break-words text-[16px] font-semibold leading-snug">
          {draft.title.trim() || t('debates.topic', { defaultValue: 'Topic' })}
        </p>
        {meta ? <p className="mt-1 text-[12px] opacity-80">{meta}</p> : null}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
        {seat('a', draft.sideA.trim() || t('debates.sideA', { defaultValue: 'Side A' }))}
        <span className="text-[13px] font-bold">{t('debates.vs', { defaultValue: 'vs' })}</span>
        {seat('b', draft.sideB.trim() || t('debates.sideB', { defaultValue: 'Side B' }))}
      </div>
    </div>
  );
}
