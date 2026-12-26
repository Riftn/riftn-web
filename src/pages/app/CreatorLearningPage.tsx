import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
import { useAuth } from '@/contexts/AuthContext';
import { SEOHead } from '@/components/SEOHead';
import { KitButton, PageSection } from '@/components/app/page-kit/PageKit';
import { CreatorStudio } from '@/components/app/creator/studio/CreatorStudio';
import { CREATOR_LESSONS, gradeLearningAnswer, learningExerciseDraft, learningProgress, lessonKey } from '@/lib/creator/learning';
import { Check } from 'lucide-react';

export default function CreatorLearningPage() {
  const { t } = useTranslation(), navigate = useNavigate(), { walletAddress } = useAuth();
  const [selection, setSelection] = useSurfaceDraft<string>('creator.learning.lesson.v1', 'brief', 'learning');
  const [saved, setSaved] = useSurfaceDraft<string[]>('creator.learning.progress.v1', [], 'learning');
  const [answers, setAnswers] = useSurfaceDraft<Record<string, number>>('creator.learning.answers.v1', {}, 'learning');
  const [checked, setChecked] = useSurfaceDraft<Record<string, boolean>>('creator.learning.checked.v1', {}, 'learning');
  const [exercise, setExercise] = useSurfaceDraft<string | null>('creator.learning.exercise.v1', null, 'learning');
  const lesson = CREATOR_LESSONS.find(item => item.id === selection) ?? CREATOR_LESSONS[0], progress = learningProgress(saved);
  const draft = exercise ? learningExerciseDraft(exercise, key => t(key), walletAddress) : null;
  const passed = progress.includes(lesson.id), answer = answers?.[lesson.id];
  return <main data-glass-page className="mx-auto min-h-screen max-w-5xl bg-black px-4 py-8 text-white sm:px-6">
    <SEOHead title={t('creator.learn.title')} description={t('creator.learn.intro')} />
    <Link to="/creator" className="text-sm underline">{t('creator.learn.back')}</Link>
    <PageSection as="section" className="mb-3 mt-4 max-w-3xl">
    <h1 className="text-2xl font-bold">{t('creator.learn.title')}</h1>
    <p className="mt-1 text-sm opacity-60">{t('creator.learn.progress', { completed: progress.length, total: CREATOR_LESSONS.length })}</p>
    <nav className="mt-4 flex flex-wrap gap-2" aria-label={t('creator.learn.lessons')}>
      {CREATOR_LESSONS.map((item, index) => <button type="button" key={item.id} data-kit-chip data-active={item.id === lesson.id || undefined} aria-pressed={item.id === lesson.id} onClick={() => setSelection(item.id)}>{index + 1}. {t(lessonKey(item.id, 'title'))}{progress.includes(item.id) && <Check aria-hidden className="ms-1.5 inline h-3.5 w-3.5" />}</button>)}
    </nav>
    </PageSection>
    <PageSection as="section" className="max-w-3xl">
      <h2 className="text-xl font-semibold">{t(lessonKey(lesson.id, 'title'))}</h2>
      {[1, 2, 3].map(index => <p key={index} className="mt-4 leading-relaxed opacity-80">{t(lessonKey(lesson.id, `body${index}`))}</p>)}
      <fieldset className="mt-8">
        <legend className="font-semibold">{t(lessonKey(lesson.id, 'question'))}</legend>
        {[0, 1, 2].map(index => <label key={index} className="flex cursor-pointer items-center gap-3 border-b border-white/10 py-3.5 text-sm"><input type="radio" className="h-4 w-4 shrink-0 accent-white" name={`answer-${lesson.id}`} checked={answer === index} onChange={() => { setAnswers({ ...answers, [lesson.id]: index }); setChecked({ ...checked, [lesson.id]: false }); }} /><span>{t(lessonKey(lesson.id, `answer${index}`))}</span></label>)}
        <div className="mt-4"><KitButton disabled={!Number.isInteger(answer)} onClick={() => { const correct = gradeLearningAnswer(lesson.id, answer); setSaved(correct ? learningProgress([...progress, lesson.id]) : progress.filter(id => id !== lesson.id)); setChecked({ ...checked, [lesson.id]: true }); }}>{t('creator.learn.check')}</KitButton></div>
        {checked?.[lesson.id] && <p role="status" className="mt-3 text-sm">{t(passed ? 'creator.learn.correct' : 'creator.learn.retry')}</p>}
      </fieldset>
      <h3 className="mt-8 font-semibold">{t('creator.learn.exerciseTitle')}</h3>
      <p className="mb-4 mt-2 text-sm opacity-80">{t(lessonKey(lesson.id, 'exercise'))}</p>
      <KitButton variant="quiet" onClick={() => setExercise(lesson.id)}>{t('creator.learn.openExercise')}</KitButton>
      <p className="mt-2 text-xs opacity-60">{t('creator.learn.exerciseHint')}</p>
    </PageSection>
    {draft && <section className="mt-7" aria-label={t('creator.learn.exerciseTitle')}>
      <KitButton variant="quiet" onClick={() => setExercise(null)}>{t('creator.learn.closeExercise')}</KitButton>
      <CreatorStudio embedded snapshotScope={draft.workspaceId} generationDraft={draft} generationDraftId={draft.draftId} onOpenEditor={() => navigate('/editor')} />
    </section>}
  </main>;
}
