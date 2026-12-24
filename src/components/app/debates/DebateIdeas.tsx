/**
 * What the Debates page shows besides real debates: topics to tap, and how a
 * debate works. Nothing here pretends to be a debate someone started.
 */
import { useState, type ComponentType } from 'react';
import { useTranslation } from 'react-i18next';
import Chat from '@/components/ui/cut-icons/chat';
import Mic from '@/components/ui/cut-icons/mic';
import Team from '@/components/ui/cut-icons/team';
import { PageSection } from '@/components/app/page-kit/PageKit';
import { topicsForPage } from '@/lib/debate-topics';

const ROW = 'border-t border-white/10 first:border-t-0';
const SIDE = 'min-w-0 flex-1 truncate rounded-[8px] border border-white/10 px-3 py-2 text-center text-[13px] font-semibold';

export function DebateIdeas({ onPick }: { onPick: (topic: { title: string; sideA: string; sideB: string }) => void }) {
  const { t } = useTranslation();
  const [page, setPage] = useState(0);
  return (
    <PageSection
      title={t('debates.ideasTitle', { defaultValue: 'Topic ideas' })}
      action={
        <button type="button" data-kit-chip data-size="sm" onClick={() => setPage(p => p + 1)}>
          {t('debates.ideasMore', { defaultValue: 'Show others' })}
        </button>
      }
    >
      <p className="mb-1 text-[13px] leading-snug opacity-80">{t('debates.ideasHint', { defaultValue: 'Tap one to fill in the form.' })}</p>
      <ul>
        {topicsForPage(page).map(topic => {
          const title = t(`debates.ideas.${topic.id}.title`, { defaultValue: topic.title });
          const a = t(`debates.ideas.${topic.id}.a`, { defaultValue: topic.a });
          const b = t(`debates.ideas.${topic.id}.b`, { defaultValue: topic.b });
          return (
            <li key={topic.id} className={ROW}>
              <button type="button" data-debate-idea={topic.id} onClick={() => onPick({ title, sideA: a, sideB: b })}
                className="block w-full py-3 text-start transition-transform active:scale-[0.98] [@media(hover:hover)]:hover:opacity-80">
                <span className="block text-[14px] font-semibold leading-snug">{title}</span>
                <span className="mt-2 flex items-center gap-2">
                  <span className={SIDE}>{a}</span>
                  <span className="text-[12px] opacity-80">{t('debates.vs', { defaultValue: 'vs' })}</span>
                  <span className={SIDE}>{b}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </PageSection>
  );
}

export function DebateHowItWorks() {
  const { t } = useTranslation();
  const steps: { icon: ComponentType<{ className?: string }>; title: string; body: string }[] = [
    { icon: Chat, title: t('debates.how1', { defaultValue: 'Pick a topic and two sides' }), body: t('debates.how1Body', { defaultValue: 'Argue one side, moderate, or just watch.' }) },
    { icon: Team, title: t('debates.how2', { defaultValue: 'Someone takes the other side' }), body: t('debates.how2Body', { defaultValue: 'Tap their face to challenge them.' }) },
    { icon: Mic, title: t('debates.how3', { defaultValue: 'You both go on a Stage' }), body: t('debates.how3Body', { defaultValue: 'Now or at a time you pick. Listeners vote on who won.' }) },
  ];
  return (
    <PageSection title={t('debates.howTitle', { defaultValue: 'How a debate works' })}>
      <ul>
        {steps.map(({ icon: Icon, title, body }) => (
          <li key={title} className={`flex items-center gap-3 py-3 first:pt-0 last:pb-0 ${ROW}`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-white/10"><Icon className="h-5 w-5" /></span>
            <span className="min-w-0">
              <span className="block text-[14px] font-semibold leading-snug">{title}</span>
              <span className="mt-0.5 block text-[12px] leading-snug opacity-80">{body}</span>
            </span>
          </li>
        ))}
      </ul>
    </PageSection>
  );
}
