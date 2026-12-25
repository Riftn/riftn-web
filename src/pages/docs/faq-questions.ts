export type FaqGroup = 'project' | 'using' | 'tokens';
export interface FaqQuestion {
  /** `q7` is `faq.q7` in the docs copy; a name is a question about the project in `livingFaq`. */
  key: string;
  group: FaqGroup;
  /** The day the answer that ships with the site last changed. Change it with the answer. */
  updated: string;
}

/** The project's own questions come first: they are the ones people keep asking. */
export const FAQ_QUESTIONS: FaqQuestion[] = [
  { key: 'listing', group: 'project', updated: '2026-12-25' },
  { key: 'listingTerms', group: 'project', updated: '2026-12-25' },
  { key: 'bnb', group: 'project', updated: '2026-12-25' },
  { key: 'bnbPlan', group: 'project', updated: '2026-12-25' },
  { key: 'lcs', group: 'project', updated: '2026-12-25' },
  { key: 'adult', group: 'project', updated: '2026-12-25' },
  { key: 'marketing', group: 'project', updated: '2026-12-25' },
  { key: 'q18', group: 'project', updated: '2026-08-04' },
  { key: 'q1', group: 'using', updated: '2026-11-11' },
  { key: 'q22', group: 'using', updated: '2026-09-29' },
  { key: 'q28', group: 'using', updated: '2026-11-26' },
  { key: 'q23', group: 'using', updated: '2026-12-08' },
  { key: 'q24', group: 'using', updated: '2026-08-24' },
  { key: 'q15', group: 'using', updated: '2026-11-03' },
  { key: 'q27', group: 'using', updated: '2026-11-03' },
  { key: 'q7', group: 'using', updated: '2026-12-10' },
  { key: 'q29', group: 'using', updated: '2026-09-29' },
  { key: 'q31', group: 'using', updated: '2026-12-15' },
  { key: 'q30', group: 'using', updated: '2026-08-24' },
  { key: 'q21', group: 'using', updated: '2026-12-15' },
  { key: 'q11', group: 'using', updated: '2026-11-26' },
  { key: 'q17', group: 'using', updated: '2026-11-03' },
  { key: 'q9', group: 'using', updated: '2026-11-03' },
  { key: 'q8', group: 'using', updated: '2026-11-03' },
  { key: 'q10', group: 'using', updated: '2026-11-03' },
  { key: 'q19', group: 'using', updated: '2026-11-15' },
  { key: 'q2', group: 'tokens', updated: '2026-11-26' },
  { key: 'q4', group: 'tokens', updated: '2026-11-26' },
  { key: 'q5', group: 'tokens', updated: '2026-11-26' },
  { key: 'q6', group: 'tokens', updated: '2026-11-26' },
  { key: 'q12', group: 'tokens', updated: '2026-11-03' },
  { key: 'q14', group: 'tokens', updated: '2026-07-17' },
  { key: 'q20', group: 'tokens', updated: '2026-11-03' },
  { key: 'q32', group: 'tokens', updated: '2026-12-13' },
  { key: 'q25', group: 'tokens', updated: '2026-12-08' },
  { key: 'q26', group: 'tokens', updated: '2026-08-24' },
  { key: 'q3', group: 'tokens', updated: '2026-11-26' },
  { key: 'q13', group: 'tokens', updated: '2026-11-03' },
];
