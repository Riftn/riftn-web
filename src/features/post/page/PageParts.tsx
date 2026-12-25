/** Small parts the create post page uses for more than one type. */
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { format } from 'date-fns';
import { Loader2, Save } from 'lucide-react';
import Calendar from '@/components/ui/cut-icons/events';
import Music from '@/components/ui/cut-icons/music';
import Radio from '@/components/ui/cut-icons/live';
import Mic from '@/components/ui/cut-icons/mic';
import X from '@/components/ui/cut-icons/close';
import { clock, soundMix, soundWindow, type SoundMix } from '@/lib/sound-window';
import type { AttachedSound } from '../hooks/usePostSound';
import { SoundMixer } from '../components/SoundMixer';
import { useComposerPage } from './slots';
import type { CreateType } from './types';

export function Section({ title, hint, children, className }: { title: ReactNode; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={className}>
      <div className="cp-section-head"><h3>{title}</h3>{hint != null && <span>{hint}</span>}</div>
      {children}
    </section>
  );
}

export function useTypeLabels(): Record<CreateType, string> {
  const { t } = useTranslation();
  return {
    post: t('createPage.type.post', { defaultValue: 'Post' }),
    photos: t('createPage.type.photos', { defaultValue: 'Photos' }),
    video: t('createPage.type.video', { defaultValue: 'Video' }),
    short: t('createPage.type.short', { defaultValue: 'Short' }),
    song: t('createPage.type.song', { defaultValue: 'Song' }),
    poll: t('createPage.type.poll', { defaultValue: 'Poll' }),
    quiz: t('createPage.type.quiz', { defaultValue: 'Quiz' }),
    comic: t('createPage.type.comic', { defaultValue: 'Comic' }),
    article: t('createPage.type.article', { defaultValue: 'Article' }),
    live: t('createPage.type.live', { defaultValue: 'Live' }),
    stage: t('createPage.type.stage', { defaultValue: 'Stage' }),
    story: t('createPage.type.story', { defaultValue: 'Story' }),
    status: t('createPage.type.status', { defaultValue: 'Status' }),
    nft: t('createPage.type.nft', { defaultValue: 'NFT' }),
  };
}

/** The one filled button at the bottom of the side column. */
export function MainButton({ label, onClick, disabled, posting, live, scheduled }: {
  label?: string; onClick: () => void; disabled?: boolean; posting?: boolean; live?: boolean; scheduled?: boolean;
}) {
  const { t } = useTranslation();
  const page = useComposerPage();
  const words = label ?? (page?.quoting && page.type === 'post' ? t('createPage.do.quote', { defaultValue: 'Post quote' })
    : page?.type === 'poll' ? t('createPage.do.poll', { defaultValue: 'Post poll' })
      : page?.type === 'quiz' ? t('createPage.do.quiz', { defaultValue: 'Post quiz' })
        : page?.type === 'comic' ? t('createPage.do.comic', { defaultValue: 'Post comic' })
          : page?.type === 'live' ? t('createPage.do.live', { defaultValue: 'Go Live' })
            : page?.type === 'stage' ? t('createPage.do.stage', { defaultValue: 'Start stage' })
              : t('createPage.do.post', { defaultValue: 'Post' }));
  const Glyph = scheduled ? Calendar : page?.type === 'stage' ? Mic : Radio;
  return (
    <button
      type="button"
      className="cp-btn cp-main"
      data-live={live && !scheduled ? '' : undefined}
      data-contrast-solid=""
      data-golive-cta={live ? '' : undefined}
      onClick={onClick}
      disabled={disabled}
      aria-busy={posting}
    >
      {posting ? <Loader2 className="animate-spin" /> : live || scheduled ? <Glyph /> : null}
      <span>{words}</span>
    </button>
  );
}

export function PlanButtons({ canSave, onSave, onSchedule, scheduledDate }: { canSave: boolean; onSave: () => void; onSchedule?: () => void; scheduledDate: Date | null }) {
  const { t } = useTranslation();
  return (
    <div className="cp-plan">
      <button type="button" className="cp-btn cp-small" onClick={onSave} disabled={!canSave}><Save />{t('articles.saveDraft', 'Save draft')}</button>
      {onSchedule && (
        <button type="button" className="cp-btn cp-small" data-on={scheduledDate ? '' : undefined} onClick={onSchedule}>
          <Calendar /><span>{scheduledDate ? format(scheduledDate, 'd MMM, HH:mm') : t('copy.f4830a1dae29', { defaultValue: 'Schedule' })}</span>
        </button>
      )}
    </div>
  );
}

/** Now or later, as two cards you can read across the room. */
export function TimingCards({ stage, scheduledDate, onNow, onLater }: { stage: boolean; scheduledDate: Date | null; onNow: () => void; onLater: () => void }) {
  const { t } = useTranslation();
  return (
    <div role="radiogroup" aria-label={t('copy.39f3c85e7452', { defaultValue: 'Broadcast timing' })} className="cp-timing">
      <button type="button" role="radio" aria-checked={!scheduledDate} onClick={onNow} className="cp-card">
        <span className="cp-live-dot" aria-hidden />
        <span><b>{stage ? t('liveTiming.startNow', { defaultValue: 'Start now' }) : t('copy.d1ebd650ec05', { defaultValue: 'Go live now' })}</b>
          <i>{t('createPage.live.ping', { defaultValue: 'Your followers get a ping' })}</i></span>
      </button>
      <button type="button" role="radio" aria-checked={!!scheduledDate} onClick={onLater} className="cp-card">
        <Calendar />
        <span><b>{scheduledDate ? format(scheduledDate, 'EEE d MMM, HH:mm') : t('liveTiming.later', { defaultValue: 'Schedule for later' })}</b>
          <i>{t('createPage.live.remind', { defaultValue: 'People can set a reminder' })}</i></span>
      </button>
    </div>
  );
}

/** The song that plays with photos or a video. */
export function SoundCard({ sound, canAdd, onOpen, onClear, onMix }: {
  sound: AttachedSound | null; canAdd: boolean; onOpen?: () => void; onClear?: () => void; onMix?: (mix: SoundMix) => void;
}) {
  const { t } = useTranslation();
  if (!sound) {
    return canAdd ? (
      <button type="button" className="cp-drop cp-drop-row" data-add-sound onClick={onOpen}><Music />{t('copy.d14064f80f52', { defaultValue: 'Add sound' })}</button>
    ) : null;
  }
  const window = soundWindow(sound.url);
  return (
    <div className="cp-field">
      <div className="cp-sound">
        <button type="button" onClick={onOpen}>
          {sound.creatorAvatar ? <img src={sound.creatorAvatar} alt="" /> : <span><Music /></span>}
          <span><b>{sound.title}</b><i>{sound.creator}{window ? `, ${clock(window.start)}${window.end != null ? ` – ${clock(window.end)}` : ''}` : ''}</i></span>
        </button>
        <button type="button" className="cp-tool" onClick={onClear} aria-label={t('copy.55fd43d20da5', { defaultValue: 'Remove sound' })}><X /></button>
      </div>
      {onMix && <SoundMixer className="mt-2" mix={soundMix(sound.url)} onChange={onMix} />}
    </div>
  );
}
