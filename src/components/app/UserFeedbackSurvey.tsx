import { translateCopy as _translateCopy } from '@/i18n/copy';
import { useTranslation as _useCopy } from 'react-i18next';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
/**
 * User Feedback Survey
 * ====================
 * Multi-step survey modal shown once per ROUND to returning users on login.
 * Stores responses in `user_feedback_surveys`.
 *
 * Rounds, not one survey forever. Round 1 ran March–August 2026 and collected
 * 89 answers to a fixed set of five questions, one table column each — which
 * meant asking anything new needed a migration, and there was no way to tell a
 * second round's answers from the first's.
 *
 * Running a new round is now: write a new QUESTIONS array, bump SURVEY_VERSION.
 * Nothing else. The version scopes the "have they already answered?" check and
 * the localStorage key, so everyone who did a previous round is asked the new
 * one exactly once, and earlier rounds' rows stay untouched under their own
 * `survey_version`.
 *
 * Query a round with:
 *   select answers->>'join_reason' q, count(*)
 *   from user_feedback_surveys where survey_version = 3 group by 1 order by 2 desc;
 */

import { useState, useEffect } from 'react';
import Check from "@/components/ui/cut-icons/check";
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { KitButton } from '@/components/app/page-kit/PageKit';

import { cn } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { withWalletHeader } from '@/lib/supabase-wallet-client';
import { toast } from 'sonner';
import { hasSignedInThisVisit } from '@/lib/sign-in-handoff';

/** Bump to run a new round. Round 1 = the original five questions. */
const SURVEY_VERSION = 3;

/** Per-round, so a completed earlier round does not suppress this one. */
const SURVEY_DISMISSED_KEY = `dehub_survey_completed_v${SURVEY_VERSION}`;

interface SurveyOption {
  /** Stored in `answers` as-is, so it stays English whatever the reader's language. */
  value: string;
  /** What the reader sees. */
  readonly label: string;
}

interface SurveyQuestion {
  key: string;
  readonly question: string;
  /** 'select' renders the button list; 'text' renders a free-text textarea. */
  type: 'select' | 'text';
  options?: SurveyOption[];
  readonly placeholder?: string;
}

/**
 * Round 3 — testimonial-gathering. The first two are free text so answers
 * read as real quotes rather than picked options; the consent question is
 * genuinely no-pressure, so "no" is a first-class, equally-styled answer, not
 * a dead end — declining it still lets join_reason/favourite_thing submit.
 */
const QUESTIONS: SurveyQuestion[] = [
  {
    key: 'join_reason',
    get question() { return _translateCopy("copy.3fbc836e15fd", { defaultValue: "What made you join Riftn?" }); },
    type: 'text',
    get placeholder() { return _translateCopy("copy.2c82d66bf91b", { defaultValue: "In your own words…" }); },
  },
  {
    key: 'favourite_thing',
    get question() { return _translateCopy("copy.b31b23496638", { defaultValue: "What do you like most about Riftn?" }); },
    type: 'text',
    get placeholder() { return _translateCopy("copy.2c82d66bf91b", { defaultValue: "In your own words…" }); },
  },
  {
    key: 'consent_share',
    get question() { return _translateCopy("copy.6e154f84f8e5", { defaultValue: "Are you ok if we shared your name and answers above in promotional materials, tweets, etc? No pressure if not." }); },
    type: 'select',
    options: [
      { value: 'Yes, go ahead', get label() { return _translateCopy("copy.a61850c5c40a", { defaultValue: "Yes, go ahead" }); } },
      { value: 'No, keep it private', get label() { return _translateCopy("copy.682e42ec9ed4", { defaultValue: "No, keep it private" }); } },
    ],
  },
  {
    key: 'video_interview_interest',
    get question() { return _translateCopy("copy.69f6ce417f90", { defaultValue: "Would you be open to a short video interview about why you joined / love Riftn, for us to share in promo videos?" }); },
    type: 'select',
    options: [
      { value: "Yes, I'm interested", get label() { return _translateCopy("copy.e1da388d3206", { defaultValue: "Yes, I'm interested" }); } },
      { value: 'No, not for me', get label() { return _translateCopy("copy.9499fb27b37a", { defaultValue: "No, not for me" }); } },
    ],
  },
];

export function UserFeedbackSurvey() {
  const { walletAddress, isAuthenticated } = useAuth();
  if (!isAuthenticated || !walletAddress) return null;
  const wallet = walletAddress.toLowerCase();
  return <WalletSurvey key={wallet} walletAddress={wallet} />;
}

function WalletSurvey({ walletAddress }: { walletAddress: string }) {
  const { t: _copy } = _useCopy();
  const dismissedKey = [SURVEY_DISMISSED_KEY, walletAddress].join(':');
  const [show, setShow] = useState(false);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useSurfaceDraft<Record<string, string>>("src/components/app/UserFeedbackSurvey.tsx:answers", {}, dismissedKey);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {

    // Quick local check first
    const completed = localStorage.getItem(dismissedKey);
    if (completed) return;

    const isNewAccount = sessionStorage.getItem('dehub_is_new_account');
    if (isNewAccount === 'true' || hasSignedInThisVisit()) return;

    // Check DB to ensure they haven't already submitted (handles cross-device).
    // The wallet header is required now: the read policy on this table was
    // `USING (true)` — wallet address next to gender next to age range, legible
    // to anyone holding the publishable key — and is now scoped to your own
    // rows. Without the header this query returns 0 and the modal reappears on
    // every login.
    let cancelled = false;
    (async () => {
      try {
        const { count } = await withWalletHeader(
          supabase
            .from('user_feedback_surveys')
            .select('id', { count: 'exact', head: true })
            .eq('wallet_address', walletAddress.toLowerCase())
            .eq('survey_version', SURVEY_VERSION),
          walletAddress,
        );

        if (cancelled) return;
        if (count && count > 0) {
          // Already submitted — persist locally so we never check again
          localStorage.setItem(dismissedKey, 'true');
          return;
        }
        // After the first paint, and never on top of a sheet or a viewer that
        // is already up: it waits for the next visit instead.
        setTimeout(() => {
          if (!cancelled && !document.querySelector('[role="dialog"], [role="alertdialog"]')) setShow(true);
        }, 2000);
      } catch {
        // On error, don't show survey
      }
    })();
    return () => { cancelled = true; };
  }, [dismissedKey, walletAddress]);

  const currentQuestion = QUESTIONS[step];
  const isLastStep = step === QUESTIONS.length - 1;
  const hasAnswer = !!answers[currentQuestion?.key]?.trim();

  const handleAnswer = (value: string) => {
    setAnswers(prev => ({ ...prev, [currentQuestion.key]: value }));
  };

  const handleNext = async () => {
    if (!hasAnswer) return;

    if (isLastStep) {
      await handleSubmit();
    } else {
      setStep(s => s + 1);
    }
  };

  const handleSubmit = async () => {
    if (!walletAddress) return;
    setSubmitting(true);

    try {
      // Every round's answers go in `answers`, keyed by question. The five
      // round-1 columns are left alone rather than reused: a column called
      // `signup_experience` holding an answer to a differently worded question
      // is how a dataset quietly stops meaning anything.
      const { error } = await withWalletHeader(
        supabase.from('user_feedback_surveys').insert({
          wallet_address: walletAddress,
          survey_version: SURVEY_VERSION,
          answers,
        }),
        walletAddress,
      );

      if (error) throw error;

      localStorage.setItem(dismissedKey, 'true');
      toast.success(_copy("copy.f2082eaee365", { defaultValue: "Thanks for your feedback!" }));
      setShow(false);
    } catch (err) {
      console.error('[Survey] Submit error:', err);
      toast.error(_copy("copy.1f293aa8b15c", { defaultValue: "Failed to submit, try again" }));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDismiss = () => {
    localStorage.setItem(dismissedKey, 'true');
    setShow(false);
  };

  const total = QUESTIONS.length;
  return (
    <Dialog open={show} onOpenChange={(open) => { if (!open) handleDismiss(); }}>
      <DialogContent aria-describedby={undefined} className="gap-0 px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 sm:max-w-md sm:pb-4">
        <DialogTitle className="mt-4 pr-8 text-lg font-bold leading-snug text-white sm:mt-0">{_copy("copy.b1bfab35b286", { defaultValue: "Quick feedback" })}</DialogTitle>
        <div
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={total}
          aria-valuenow={step + 1}
          aria-label={_copy("copy.ed9f6630d4b5", { defaultValue: "Question {{value1}} of {{value2}}", value1: step + 1, value2: total })}
          className="mt-3 h-1 overflow-hidden rounded-full bg-white/10"
        >
          <div className="h-full rounded-full bg-white transition-[width] duration-300" style={{ width: `${((step + 1) / total) * 100}%` }} />
        </div>

        <p className="mt-4 text-base font-medium text-white">{currentQuestion.question}</p>
        {currentQuestion.type === 'text' ? (
          <Textarea
            key={currentQuestion.key}
            value={answers[currentQuestion.key] ?? ''}
            onChange={e => handleAnswer(e.target.value)}
            placeholder={currentQuestion.placeholder}
            aria-label={currentQuestion.question}
            rows={4}
            className="mt-3 resize-none"
          />
        ) : (
          <div className="mt-2 divide-y divide-white/10">
            {currentQuestion.options!.map(option => {
              const isSelected = answers[currentQuestion.key] === option.value;
              return (
                <button
                  type="button"
                  aria-pressed={isSelected}
                  key={option.value}
                  onClick={() => handleAnswer(option.value)}
                  className="flex min-h-11 w-full items-center gap-3 py-2.5 text-left text-sm font-medium text-white"
                >
                  <span className="min-w-0 flex-1">{option.label}</span>
                  <Check className={cn('h-4 w-4 shrink-0', !isSelected && 'invisible')} />
                </button>
              );
            })}
          </div>
        )}

        <KitButton className="mt-4 w-full" onClick={() => void handleNext()} disabled={!hasAnswer || submitting}>
          {submitting
            ? _copy("copy.64115d5b9c79", { defaultValue: "Submitting..." })
            : isLastStep
              ? _copy("copy.1d5c2a48642c", { defaultValue: "Submit " })
              : _copy("copy.cd447acb4270", { defaultValue: "Next " })}
        </KitButton>
      </DialogContent>
    </Dialog>
  );
}
