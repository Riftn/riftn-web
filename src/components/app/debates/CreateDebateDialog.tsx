/**
 * "Start a debate" — the form behind the Debates board's create button, and
 * behind Public Chat's "Move to debate" (which opens it with the chat line as
 * the topic and its own heading). Rules live in
 * supabase/migrations/20261130200000_debates_board.sql.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { TIME_LIMITS, createDebate, type Me, type VolunteerSide } from '@/lib/debates';

const INPUT = 'h-11 w-full rounded-[10px] border border-white/10 bg-white/5 px-3 text-[16px] outline-none';
const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** A chat line as a debate topic: one line, at most 140 characters. */
export function debateTopicFrom(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > 140 ? `${flat.slice(0, 139).trimEnd()}…` : flat;
}

export function CreateDebateDialog({ open, onOpenChange, me, onCreated, initialTitle, heading, body, submitLabel }: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  me: Me | null;
  onCreated: (id: string, title: string) => void | Promise<void>;
  /** Filled into the topic each time the dialog opens. */
  initialTitle?: string;
  heading?: string;
  body?: string;
  submitLabel?: string;
}) {
  const { t } = useTranslation();
  const [title, setTitle] = useState('');
  const [sideA, setSideA] = useState('');
  const [sideB, setSideB] = useState('');
  const [mySide, setMySide] = useState<VolunteerSide | null>('a');
  const [moderator, setModerator] = useState(false);
  const [timeLimit, setTimeLimit] = useState<number | null>(null);
  const [votes, setVotes] = useState(true);
  const [busy, setBusy] = useState(false);
  const ready = title.trim().length >= 4 && sideA.trim() && sideB.trim();

  useEffect(() => {
    if (open && initialTitle !== undefined) setTitle(initialTitle);
  }, [open, initialTitle]);

  const submit = async () => {
    if (!me || !ready) return;
    setBusy(true);
    try {
      const topic = title.trim();
      const id = await createDebate(me, {
        title: topic, sideA: sideA.trim(), sideB: sideB.trim(), moderator, timeLimit, votes,
        mySide: mySide === 'mod' && !moderator ? null : mySide,
      });
      setTitle(''); setSideA(''); setSideB('');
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
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{heading ?? t('debates.startTitle', { defaultValue: 'Start a debate' })}</DialogTitle>
          <DialogDescription>{body ?? t('debates.startBody', { defaultValue: 'Pick a topic and its two sides. People put their face on a side and challenge each other.' })}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
            {t('debates.topic', { defaultValue: 'Topic' })}
            <input className={INPUT} value={title} maxLength={140} onChange={e => setTitle(e.target.value)}
              placeholder={t('debates.topicHint', { defaultValue: 'Is AI a bigger opportunity or threat?' })} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
              {t('debates.sideA', { defaultValue: 'Side A' })}
              <input className={INPUT} value={sideA} maxLength={80} onChange={e => setSideA(e.target.value)}
                placeholder={t('debates.sideAHint', { defaultValue: 'Opportunity' })} />
            </label>
            <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
              {t('debates.sideB', { defaultValue: 'Side B' })}
              <input className={INPUT} value={sideB} maxLength={80} onChange={e => setSideB(e.target.value)}
                placeholder={t('debates.sideBHint', { defaultValue: 'Threat' })} />
            </label>
          </div>
          <div className="flex flex-col gap-2 pt-1">
            <p className="text-[13px] font-semibold">{t('debates.options', { defaultValue: 'Options' })}</p>
            <label className="flex items-center justify-between gap-3 text-[14px]">
              <span>{t('debates.optModerator', { defaultValue: 'Moderator' })}<span className="block text-[12px] opacity-70">{t('debates.optModeratorHint', { defaultValue: 'Someone runs the debate and keeps time' })}</span></span>
              <Switch checked={moderator} onCheckedChange={setModerator} />
            </label>
            <label className="flex items-center justify-between gap-3 text-[14px]">
              <span>{t('debates.optVotes', { defaultValue: 'Audience votes' })}<span className="block text-[12px] opacity-70">{t('debates.optVotesHint', { defaultValue: 'Listeners vote on who won' })}</span></span>
              <Switch checked={votes} onCheckedChange={setVotes} />
            </label>
            <div className="flex flex-col gap-1.5">
              <span className="text-[14px]">{t('debates.optTime', { defaultValue: 'Time limit' })}</span>
              <div className="flex flex-wrap gap-2">
                <button type="button" data-kit-chip data-size="sm" data-active={timeLimit === null} onClick={() => setTimeLimit(null)}>
                  {t('debates.noLimit', { defaultValue: 'None' })}
                </button>
                {TIME_LIMITS.map(m => (
                  <button key={m} type="button" data-kit-chip data-size="sm" data-active={timeLimit === m} onClick={() => setTimeLimit(m)}>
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
                  className="max-w-full truncate" onClick={() => setMySide(c.id)}>{c.label}</button>
              ))}
            </div>
          </div>
          <KitButton className="mt-1 w-full" disabled={!ready || busy} onClick={() => void submit()}>
            {submitLabel ?? t('debates.post', { defaultValue: 'Post debate' })}
          </KitButton>
        </div>
      </DialogContent>
    </Dialog>
  );
}
