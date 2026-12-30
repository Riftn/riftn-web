/**
 * Games for the room. Each is played on the stream's own live poll, so votes
 * are counted by the server, once a person, and every screen shows the same
 * result. King of the Stream follows the loyalty board. Nothing is staked.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PageSection } from '@/components/app/page-kit/PageKit';
import { SETTINGS_FIELD_CLASS } from '@/components/app/settings/SettingsRow';
import { closePoll, startPoll } from '@/lib/api/dehub/live-polls';
import { POLL_DURATIONS, POLL_OPTION_MAX, POLL_QUESTION_MAX, isPollOpen, type LivePoll } from '@/lib/live-overlay/polls';
import { GAMES, type Game, type GameId, type StudioFx } from '@/lib/live-overlay/fx/config';
import { GAME_OPTIONS } from '@/lib/live-overlay/fx/games';
import { NumberInput } from '../NumberInput';
import { Field } from '../WidgetSettings';
import { Pick, TextButton } from './controls';

interface Props {
  poll: LivePoll | null;
  onPoll: (poll: LivePoll | null) => void;
  /** The game the stream has now. */
  game: Game | null;
  /** Saves onto the stream. Resolves false when it could not. */
  onLive: (change: (fx: StudioFx) => StudioFx) => Promise<boolean>;
}

const DEFAULTS: Record<Exclude<GameId, 'king'>, number> = { teams: 2, discs: 5, predict: 2, boss: 3, territory: 3, race: 4 };

export function GamePanel({ poll, onPoll, game, onLive }: Props) {
  const { t } = useTranslation();
  const [id, setId] = useState<GameId>('teams');
  const names = (g: GameId) => (g === 'king' ? [] : Array.from({ length: DEFAULTS[g] }, (_, i) => t(`liveStudio.fx.games.answers.${g}.${i}`)));
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState<string[]>(() => names('teams'));
  const [duration, setDuration] = useState(120);
  const [hits, setHits] = useState(50);
  const pick = (g: GameId) => {
    setId(g);
    setOptions(names(g));
    setQuestion('');
  };
  const running = !!game && (game.id === 'king' || (!!poll && poll.id === game.poll));
  const open = running && !!poll && game!.id !== 'king' && isPollOpen(poll, Date.now());
  const filled = options.map((o) => o.trim()).filter(Boolean);
  const need = id === 'king' ? null : GAME_OPTIONS[id];
  const ready = !need || (filled.length >= need.min && filled.length <= need.max && new Set(filled.map((o) => o.toLowerCase())).size === filled.length);

  const start = useMutation({
    mutationFn: async () => {
      let started: LivePoll | null = null;
      if (id !== 'king') {
        started = await startPoll({ question: question.trim() || t(`liveStudio.fx.games.ask.${id}`), options: filled, durationSec: duration });
        if (!started) throw new Error('no poll');
        onPoll(started);
      }
      const shown = await onLive((fx) => ({ ...fx, game: { id, poll: started?.id ?? '', answer: -1, hits } }));
      // The vote is open either way: say what viewers see instead of calling it a failure.
      if (!shown && started) toast.error(t('liveStudio.fx.games.plainPoll'));
    },
    onError: (err) => toast.error(t((err as { httpStatus?: number })?.httpStatus === 400 ? 'liveStudio.polls.notLive' : 'liveStudio.fx.games.startFailed')),
  });
  const stop = useMutation({
    mutationFn: async () => {
      if (open) onPoll(await closePoll());
      else await onLive((fx) => ({ ...fx, game: null }));
    },
    onError: () => toast.error(t('liveStudio.polls.closeFailed')),
  });
  const answer = useMutation({ mutationFn: (i: number) => onLive((fx) => ({ ...fx, game: fx.game && { ...fx.game, answer: i } })) });

  return (
    <PageSection title={t('liveStudio.fx.games.title')}>
      {running && (
        <div data-game-live className="mb-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <span className="min-w-0 truncate text-sm font-semibold text-white">{t(`liveStudio.fx.games.${game!.id}`)}</span>
            <Button size="sm" variant="outline" disabled={stop.isPending} onClick={() => stop.mutate()}>
              {t(open ? 'liveStudio.polls.end' : 'liveStudio.fx.games.clear')}
            </Button>
          </div>
          {game!.id === 'predict' && poll && !open && game!.answer < 0 && (
            <div>
              <p className="mb-2 text-sm font-medium text-white">{t('liveStudio.fx.games.whatHappened')}</p>
              <div className="flex flex-wrap gap-2">
                {poll.options.map((o, i) => (
                  <Button key={i} size="sm" variant="outline" disabled={answer.isPending} onClick={() => answer.mutate(i)}>
                    {o.text}
                  </Button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {GAMES.map((g) => (
          <button
            key={g}
            type="button"
            aria-pressed={id === g}
            onClick={() => pick(g)}
            className="min-h-11 rounded-xl border border-white/10 px-3 text-left text-sm font-medium text-white aria-pressed:border-white aria-pressed:bg-white/15 [@media(hover:hover)]:hover:bg-white/5"
          >
            {t(`liveStudio.fx.games.${g}`)}
          </button>
        ))}
      </div>
      <p className="mt-3 text-sm text-zinc-300">{t(`liveStudio.fx.games.how.${id}`)}</p>
      {need && (
        <div className="mt-4 space-y-3">
          <Field label={t('liveStudio.polls.question')}>
            {(f) => <Input id={f} value={question} maxLength={POLL_QUESTION_MAX} placeholder={t(`liveStudio.fx.games.ask.${id}`)} onChange={(e) => setQuestion(e.target.value)} className={SETTINGS_FIELD_CLASS} />}
          </Field>
          {options.map((o, i) => (
            <Field key={i} label={t('liveStudio.polls.option', { n: i + 1 })}>
              {(f) => (
                <div className="flex items-center gap-2">
                  <Input id={f} value={o} maxLength={POLL_OPTION_MAX} onChange={(e) => setOptions((l) => l.map((x, j) => (j === i ? e.target.value : x)))} className={SETTINGS_FIELD_CLASS} />
                  {options.length > need.min && (
                    <button type="button" aria-label={t('liveStudio.polls.removeOption', { n: i + 1 })} onClick={() => setOptions((l) => l.filter((_, j) => j !== i))} className="flex h-11 w-11 flex-none items-center justify-center rounded-lg text-zinc-400 [@media(hover:hover)]:hover:text-white">
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              )}
            </Field>
          ))}
          {options.length < need.max && <TextButton onClick={() => setOptions((l) => [...l, ''])}>{t('liveStudio.polls.addOption')}</TextButton>}
          <div className="grid gap-3 sm:grid-cols-2">
            <Pick
              label={t('liveStudio.polls.duration')}
              value={String(duration)}
              options={POLL_DURATIONS.map((s) => [String(s), s < 60 ? t('liveStudio.polls.seconds', { count: s }) : t('liveStudio.polls.minutes', { count: s / 60 })] as const)}
              onChange={(v) => setDuration(Number(v))}
            />
            {id === 'boss' && (
              <Field label={t('liveStudio.fx.games.hits')}>{(f) => <NumberInput id={f} min={1} max={1_000_000} value={hits} onValue={setHits} className={SETTINGS_FIELD_CLASS} />}</Field>
            )}
          </div>
        </div>
      )}
      <Button className="mt-4" disabled={!ready || start.isPending} onClick={() => start.mutate()}>
        {t('liveStudio.fx.games.start')}
      </Button>
    </PageSection>
  );
}
