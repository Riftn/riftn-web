/** The work areas for a poll and a quiz. */
import { GrowingTextarea } from '@/components/ui/growing-field';
import { useState } from 'react';
import { CharCount } from '@/components/ui/CharCount';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import Add from '@/components/ui/cut-icons/add';
import Minus from '@/components/ui/cut-icons/minus';
import Check from '@/components/ui/cut-icons/check';
import X from '@/components/ui/cut-icons/close';
import { Switch } from '@/components/ui/switch';
import { draftQuiz, type QuizDraft } from '@/lib/api/dehub';
import { POLL_MAX_CUSTOM_HOURS } from '../components/PollEditor';
import type { PollData } from '../types';
import { Section } from './PageParts';

const POLL_HOURS = [24, 72, 168];
const POLL_OPTIONS_MAX = 4;
const OPTION_MAX = 60;
/** Example shares, so the row reads as results before anyone has voted. */
const EXAMPLE = [41, 28, 19, 12];

export function PollWork({ poll, onChange }: { poll: PollData; onChange: (poll: PollData) => void }) {
  const { t } = useTranslation();
  const preset = POLL_HOURS.includes(poll.duration);
  const [customOpen, setCustomOpen] = useState(!preset);
  const custom = customOpen || !preset;
  const setHours = (hours: number) => onChange({ ...poll, duration: Math.min(POLL_MAX_CUSTOM_HOURS, Math.max(1, hours)) });
  const step = (label: string, amount: number, by: number) => (
    <span className="cp-step">
      <span>{label}</span>
      <button type="button" className="cp-btn cp-small" onClick={() => setHours(poll.duration - by)} disabled={poll.duration - by < 1} aria-label={`${label} -`}><Minus /></button>
      <b>{amount}</b>
      <button type="button" className="cp-btn cp-small" onClick={() => setHours(poll.duration + by)} disabled={poll.duration + by > POLL_MAX_CUSTOM_HOURS} aria-label={`${label} +`}><Add /></button>
    </span>
  );
  const written = poll.options.filter((o) => o.text.trim());
  const shares = poll.options.length;
  const total = EXAMPLE.slice(0, shares).reduce((a, b) => a + b, 0);
  return (
    <>
      <GrowingTextarea
        className="cp-h1"
        rows={1}
        value={poll.question}
        maxLength={200}
        max={456}
        onValue={(words) => onChange({ ...poll, question: words.replace(/\n/g, ' ') })}
        placeholder={t('copy.cbc976c32215', { defaultValue: 'Ask a question...' })}
        aria-label={t('copy.cbc976c32215', { defaultValue: 'Ask a question...' })}
      />
      <div className="cp-options">
        {poll.options.map((option, i) => (
          <div key={option.id} className="cp-field">
            <b>{i + 1}</b>
            <input
              value={option.text}
              maxLength={OPTION_MAX}
              onChange={(e) => onChange({ ...poll, options: poll.options.map((o) => (o.id === option.id ? { ...o, text: e.target.value } : o)) })}
              placeholder={t('copy.c553678c42d5', { defaultValue: 'Option {{value1}}', value1: i + 1 })}
              aria-label={t('copy.c553678c42d5', { defaultValue: 'Option {{value1}}', value1: i + 1 })}
            />
            <CharCount length={option.text.length} max={OPTION_MAX} />
            {poll.options.length > 2 && (
              <button type="button" className="cp-tool" onClick={() => onChange({ ...poll, options: poll.options.filter((o) => o.id !== option.id) })} aria-label={t('createPage.poll.remove', { defaultValue: 'Remove this option' })}><X /></button>
            )}
          </div>
        ))}
        {poll.options.length < POLL_OPTIONS_MAX && (
          <button type="button" className="cp-drop cp-drop-row" onClick={() => onChange({ ...poll, options: [...poll.options, { id: Date.now().toString(), text: '' }] })}>
            <Add />{t('copy.ffbcabd155ad', { defaultValue: 'Add option' })}
          </button>
        )}
      </div>
      <div className="cp-between">
        <div className="cp-chips" role="radiogroup" aria-label={t('createPage.poll.length', { defaultValue: 'How long it runs' })}>
          {POLL_HOURS.map((hours) => (
            <button key={hours} type="button" role="radio" aria-checked={!custom && poll.duration === hours} className="cp-btn cp-small" onClick={() => { setCustomOpen(false); setHours(hours); }}>
              {hours === 24 ? t('createPage.poll.day', { defaultValue: '1 day' }) : t('createPage.poll.days', { defaultValue: '{{n}} days', n: hours / 24 })}
            </button>
          ))}
          <button type="button" role="radio" aria-checked={custom} className="cp-btn cp-small" onClick={() => setCustomOpen(true)}>{t('earnings.custom', { defaultValue: 'Custom' })}</button>
        </div>
        <label className="cp-switch">
          {t('createPage.poll.many', { defaultValue: 'People can pick more than one' })}
          <Switch checked={poll.isMultipleChoice} onCheckedChange={(on) => onChange({ ...poll, isMultipleChoice: on })} />
        </label>
      </div>
      {custom && (
        <div className="cp-chips">
          {step(t('composerKit.days', { defaultValue: 'Days' }), Math.floor(poll.duration / 24), 24)}
          {step(t('composerKit.hours', { defaultValue: 'Hours' }), poll.duration % 24, 1)}
        </div>
      )}
      {written.length > 1 && (
        <Section title={t('createPage.poll.after', { defaultValue: 'After someone votes' })} hint={t('createPage.poll.example', { defaultValue: 'Example numbers' })}>
          <div className="cp-results">
            {poll.options.map((option, i) => {
              const share = Math.round((EXAMPLE[i] / total) * 100);
              return (
                <div key={option.id} data-picked={i === 0 || undefined}>
                  <i style={{ width: `${share}%` }} />
                  <span>{option.text.trim() || t('copy.c553678c42d5', { defaultValue: 'Option {{value1}}', value1: i + 1 })}{i === 0 && <Check />}</span>
                  <b>{share}%</b>
                </div>
              );
            })}
          </div>
        </Section>
      )}
    </>
  );
}

const QUIZ_MAX = 10;
const POINTS = [5, 10, 25, 50];
const blank = () => ({ q: '', options: ['', '', '', ''], answer: 0 });

export function QuizWork({ quiz, onChange }: { quiz: QuizDraft; onChange: (quiz: QuizDraft) => void }) {
  const { t } = useTranslation();
  const [at, setAt] = useState(0);
  const [writing, setWriting] = useState(false);
  const index = Math.min(at, Math.max(0, quiz.questions.length - 1));
  const question = quiz.questions[index];
  const patch = (change: Partial<QuizDraft['questions'][number]>) =>
    onChange({ ...quiz, questions: quiz.questions.map((q, i) => (i === index ? { ...q, ...change } : q)) });
  const add = () => { onChange({ ...quiz, questions: [...quiz.questions, blank()] }); setAt(quiz.questions.length); };
  const write = async () => {
    if (quiz.topic.trim().length < 3 || writing) return;
    setWriting(true);
    try {
      const { questions } = await draftQuiz(quiz.topic.trim(), 5);
      onChange({ ...quiz, questions });
      setAt(0);
    } catch (err) {
      toast.error((err as Error)?.message || t('quiz.writeFailed', 'Could not write questions, try other words'));
    } finally {
      setWriting(false);
    }
  };
  return (
    <>
      <div className="cp-topic">
        <input
          className="cp-field"
          value={quiz.topic}
          maxLength={200}
          onChange={(e) => onChange({ ...quiz, topic: e.target.value })}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void write(); } }}
          placeholder={t('quiz.topicPlaceholder', 'What is it about?')}
          aria-label={t('quiz.topicPlaceholder', 'What is it about?')}
        />
        <button type="button" className="cp-btn" data-solid="" data-contrast-solid="" onClick={() => void write()} disabled={writing || quiz.topic.trim().length < 3}>
          {writing && <Loader2 className="animate-spin" />}
          {quiz.questions.length ? t('quiz.rewrite', 'Write again') : t('createPage.quiz.write', { defaultValue: 'Write questions for me' })}
        </button>
      </div>
      <div className="cp-quiz">
        <div className="cp-quiz-list">
          {quiz.questions.map((q, i) => (
            <button key={i} type="button" className="cp-field" aria-pressed={i === index} onClick={() => setAt(i)}>
              <b>{i + 1}</b><span>{q.q.trim() || t('quiz.questionPlaceholder', 'Question')}</span>
            </button>
          ))}
          {quiz.questions.length < QUIZ_MAX && (
            <button type="button" className="cp-drop cp-drop-row" onClick={add}><Add />{t('quiz.addQuestion', 'Add question')}</button>
          )}
        </div>
        {question ? (
          <div className="cp-quiz-one">
            <div className="cp-between">
              <span>{t('createPage.quiz.place', { defaultValue: 'Question {{n}} of {{total}}', n: index + 1, total: quiz.questions.length })}</span>
              <button type="button" className="cp-link" onClick={() => onChange({ ...quiz, questions: quiz.questions.filter((_, i) => i !== index) })}>{t('quiz.removeQuestion', 'Remove question')}</button>
            </div>
            <GrowingTextarea
              className="cp-h1"
              rows={2}
              maxLength={300}
              value={question.q}
              max={456}
              onValue={(q) => patch({ q })}
              placeholder={t('createPage.quiz.ask', { defaultValue: 'What do you want to ask?' })}
              aria-label={t('quiz.questionPlaceholder', 'Question')}
            />
            <div className="cp-answers">
              {question.options.map((option, i) => {
                const right = question.answer === i;
                return (
                  <div key={i} data-right={right || undefined} data-contrast-solid={right ? '' : undefined}>
                    <button type="button" role="radio" aria-checked={right} aria-label={t('quiz.markRight', 'Right answer')} onClick={() => patch({ answer: i })}>
                      <span>{'ABCD'[i]}</span>{right && <span><Check />{t('quiz.markRight', 'Right answer')}</span>}
                    </button>
                    <GrowingTextarea
                      rows={2}
                      maxLength={120}
                      value={option}
                      max={240}
                      onValue={(words) => patch({ options: question.options.map((o, n) => (n === i ? words.replace(/\n/g, ' ') : o)) })}
                      placeholder={t('quiz.optionPlaceholder', { defaultValue: 'Answer {{n}}', n: i + 1 })}
                      aria-label={t('quiz.optionPlaceholder', { defaultValue: 'Answer {{n}}', n: i + 1 })}
                    />
                  </div>
                );
              })}
            </div>
            <p className="cp-note">{t('createPage.quiz.pick', { defaultValue: 'Click a letter to make it the right answer.' })}</p>
          </div>
        ) : (
          <button type="button" className="cp-drop cp-quiz-empty" onClick={add}>
            <Add />{t('createPage.quiz.empty', { defaultValue: 'Write the first question yourself' })}
          </button>
        )}
      </div>
      <Section title={t('createPage.quiz.points', { defaultValue: 'Points for each right answer' })}>
        <div className="cp-chips" role="radiogroup" aria-label={t('createPage.quiz.points', { defaultValue: 'Points for each right answer' })}>
          {POINTS.map((p) => (
            <button key={p} type="button" role="radio" aria-checked={quiz.pointsPerQuestion === p} className="cp-btn cp-small" onClick={() => onChange({ ...quiz, pointsPerQuestion: p })}>{p}</button>
          ))}
        </div>
        <p className="cp-note">{t('quiz.dailyHint', 'One quiz a day. People who play your quizzes days in a row build a streak and earn bonus points.')}</p>
      </Section>
    </>
  );
}
