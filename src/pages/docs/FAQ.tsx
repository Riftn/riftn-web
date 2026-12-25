import { useContext, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, CircleDashed, Clock, Flag } from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { GlowTabs } from '@/components/app/page-kit/GlowTabs';
import { useTranslation as useAutoTranslate } from '@/components/app/TranslatableText';
import { AuthContext } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { formatCount } from '@/lib/format-count';
import { getFaqAccess, getFaqPage, saveFaqAnswer, type FaqPage, type FaqStatus } from '@/lib/api/dehub/faq';
import { FAQ_QUESTIONS, type FaqGroup, type FaqQuestion } from './faq-questions';

const CURRENT_ANSWERS = new Set([2, 3, 4, 5, 6, 11, 28]);
const PAGE = ['faq-page'];
const STATUS_ICON = { answered: CheckCircle2, undecided: CircleDashed, waiting: Clock };
const STATUSES: FaqStatus[] = ['answered', 'undecided', 'waiting'];
const ANSWER_MAX = 1500;

/** The owner writes in one language; everyone reads it in theirs. */
function WrittenAnswer({ text }: { text: string }) {
  const { isTranslated, translatedText } = useAutoTranslate(text, true, undefined, true);
  return <p className="whitespace-pre-line">{(isTranslated && translatedText) || text}</p>;
}

function EditAnswer({ id, status, answer, close }: { id: string; status: FaqStatus; answer: string; close: () => void }) {
  const { t: copy } = useTranslation();
  const client = useQueryClient();
  const [nextStatus, setNextStatus] = useState(status);
  const [text, setText] = useState(answer);
  const save = useMutation({
    mutationFn: () => saveFaqAnswer(id, nextStatus, text.trim()),
    onSuccess: (saved) => {
      client.setQueryData<FaqPage>(PAGE, (page) => ({
        asked: page?.asked ?? {},
        answers: [...(page?.answers ?? []).filter((entry) => entry.key !== id), saved],
      }));
      close();
    },
    onError: (problem) => toast.error(problem.message),
  });
  return (
    <div className="mt-3 space-y-3">
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={copy('livingFaq.status')}>
        {STATUSES.map((option) => (
          <Button
            key={option} type="button" size="sm" role="radio" aria-checked={option === nextStatus}
            data-keep-dark={option === nextStatus || undefined}
            variant={option === nextStatus ? 'default' : 'secondary'} onClick={() => setNextStatus(option)}
          >
            {copy(`livingFaq.${option}`)}
          </Button>
        ))}
      </div>
      <Textarea
        value={text} onChange={(event) => setText(event.target.value)} maxLength={ANSWER_MAX} rows={5}
        aria-label={copy('livingFaq.answer')} placeholder={copy('livingFaq.answerHint')} className="text-base text-foreground"
      />
      <div className="flex gap-2">
        <Button type="button" size="sm" data-keep-dark loading={save.isPending} disabled={nextStatus !== 'waiting' && !text.trim()} onClick={() => save.mutate()}>
          {copy('common.save')}
        </Button>
        <Button type="button" size="sm" variant="secondary" onClick={close}>{copy('common.cancel')}</Button>
      </div>
    </div>
  );
}

function Question({ question, page, canEdit }: { question: FaqQuestion; page?: FaqPage; canEdit: boolean }) {
  const { t: copy, i18n } = useTranslation();
  const { t } = useLanguage();
  const [editing, setEditing] = useState(false);
  const { key } = question;
  const number = /^q(\d+)$/.exec(key)?.[1];
  const written = page?.answers.find((entry) => entry.key === key);
  const status: FaqStatus = written?.status ?? (number ? 'answered' : 'waiting');
  const shipped = number ? t(number === '4' ? 'faq.a4LaunchCurrent' : `faq.a${number}${CURRENT_ANSWERS.has(Number(number)) ? 'Current' : ''}`) : '';
  const StatusIcon = STATUS_ICON[status];
  const asked = page?.asked[key];
  const updated = new Intl.DateTimeFormat(i18n.language || 'en', {
    day: 'numeric', month: 'short', year: 'numeric', ...(written ? {} : { timeZone: 'UTC' }),
  }).format(new Date(written?.updatedAt ?? question.updated));

  return (
    <AccordionItem value={key} className="border-b border-border">
      <AccordionTrigger className="gap-3 py-4 text-left hover:no-underline [&>svg]:self-start [&>svg]:mt-1">
        <span className="min-w-0 space-y-1.5">
          <span className="block text-base font-semibold leading-snug text-foreground">{number ? t(`faq.q${number}`) : copy(`livingFaq.${key}`)}</span>
          <span className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[13px] font-normal text-muted-foreground">
            {/* Answered is the normal case, so only an open question is marked. */}
            {status !== 'answered' && (
              <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                <StatusIcon className="h-3.5 w-3.5 shrink-0" aria-hidden />{copy(`livingFaq.${status}`)}
              </span>
            )}
            <span>{copy('livingFaq.updated', { date: updated })}</span>
            {asked ? (
              <span className="inline-flex items-center gap-1.5">
                <Flag className="h-3.5 w-3.5 shrink-0" aria-hidden />{copy('livingFaq.asked', { formatted: formatCount(asked) })}
              </span>
            ) : null}
          </span>
        </span>
      </AccordionTrigger>
      <AccordionContent className="pb-4 text-[15px] leading-relaxed text-muted-foreground">
        {written?.answer
          ? <WrittenAnswer text={written.answer} />
          : <p>{status === 'waiting' ? copy('livingFaq.waitingNote') : shipped}</p>}
        {canEdit && (editing
          ? <EditAnswer id={key} status={status} answer={written?.answer || shipped} close={() => setEditing(false)} />
          : <Button type="button" size="sm" variant="secondary" className="mt-3" onClick={() => setEditing(true)}>{copy('livingFaq.edit')}</Button>)}
      </AccordionContent>
    </AccordionItem>
  );
}

const FAQ = () => {
  const { t: copy } = useTranslation();
  const { t } = useLanguage();
  const me = useContext(AuthContext)?.walletAddress;
  const [group, setGroup] = useState<'all' | FaqGroup>('all');
  // The page reads fine without the server: it then shows the answers it ships with.
  const { data: page } = useQuery({ queryKey: PAGE, queryFn: getFaqPage, staleTime: 30_000, retry: 1 });
  const { data: access } = useQuery({ queryKey: ['faq-access', me], queryFn: getFaqAccess, enabled: !!me, retry: false, staleTime: Infinity });
  const questions = useMemo(() => FAQ_QUESTIONS.filter((question) => group === 'all' || question.group === group), [group]);

  // The FAQPage markup for this route is emitted by the edge worker
  // (`faqJsonLd` in CLOUDFLARE_WORKER_SEO.js), not from here: react-helmet's
  // client-side output never reaches a crawler, and every JSON-LD block
  // dehub.io serves comes from the worker's prerendered head.
  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div>
        <h1 className="mb-3 text-[28px] font-bold leading-tight text-foreground lg:text-4xl">{t('faq.title')}</h1>
      </div>

      <div>
        <GlowTabs
          label={t('faq.title')}
          value={group}
          onChange={setGroup}
          tabs={[
            { id: 'all', label: copy('livingFaq.all') },
            { id: 'project', label: copy('livingFaq.project') },
            { id: 'using', label: copy('livingFaq.using') },
            { id: 'tokens', label: copy('livingFaq.tokens') },
          ]}
        />
        <Accordion type="single" collapsible className="border-t border-border">
          {questions.map((question) => <Question key={question.key} question={question} page={page} canEdit={!!access?.canEdit} />)}
        </Accordion>
      </div>

      <Card className="docs-glass">
        <CardHeader>
          <CardTitle className="text-xl text-foreground">{t('faq.stillHaveQuestions')}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground leading-relaxed mb-4">
            {t('faq.stillHaveQuestionsDesc')}
          </p>
          <div className="space-y-2">
            <p className="text-muted-foreground">
              <strong>{t('faq.techSupport')}:</strong> <a href="mailto:dev@riftn.com" className="underline text-primary hover:text-primary/80">{copy("copy.886e533d7364", { defaultValue: "dev@riftn.com" })}</a>
            </p>
            <p className="text-muted-foreground">
              <strong>{t('faq.followUs')}:</strong> <a href="https://x.com/riftn_com" target="_blank" rel="noopener noreferrer" className="underline text-primary hover:text-primary/80">{copy("copy.e8921bdee214", { defaultValue: "@riftn_com" })}</a>
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default FAQ;
