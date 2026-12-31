import { translateCopy } from '@/i18n/copy';
import i18n from 'i18next';

export type Reaction = 'useful' | 'irrelevant' | 'repeated' | 'unclear';
export const choices: Reaction[] = ['useful', 'irrelevant', 'repeated', 'unclear'];
export function reasonLabel(reaction: Reaction): string {
  switch (reaction) {
    case 'useful': return translateCopy('ads.responseUseful', { defaultValue: 'Useful' });
    case 'irrelevant': return translateCopy('ads.responseIrrelevant', { defaultValue: 'Not for me' });
    case 'repeated': return translateCopy('ads.responseRepeated', { defaultValue: 'Seen too often' });
    default: return translateCopy('ads.responseUnclear', { defaultValue: 'Unclear' });
  }
}
export interface ResponseNote {
  id: number;
  campaign: string;
  headline: string;
  placement: 'feed' | 'support';
  day: string;
  reaction: Reaction;
  note: string | null;
}
export interface Inbox {
  performance: Daily[];
  daily: { day: string; reaction: Reaction; responses: number }[];
  notes: ResponseNote[];
  more: boolean;
}
type Daily = { day: string; impressions: number; clicks: number; spend_usd: number };
export const metricLabels = () => [
  translateCopy('ads.impressions', { defaultValue: 'Impressions' }),
  translateCopy('ads.clicks', { defaultValue: 'Clicks' }),
  translateCopy('ads.spend', { defaultValue: 'Spend' }),
  translateCopy('ads.tabFeedback', { defaultValue: 'Feedback' }),
];
export function showValue(index: number, value: number) {
  return index === 2 ? '$' + value.toFixed(2) : value.toLocaleString();
}

export function week(inbox: Inbox | undefined, now = Date.now()) {
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(now - (6 - index) * 86400000);
    return { day: date.toISOString().slice(0, 10), label: date.toLocaleDateString(i18n.language || undefined, {
      weekday: 'short', timeZone: 'UTC',
    }), values: [0, 0, 0, 0] };
  });
  const counts = { useful: 0, irrelevant: 0, repeated: 0, unclear: 0 };
  for (const row of inbox?.performance ?? []) {
    const target = days.find(d => d.day === row.day);
    if (!target) continue;
    target.values[0] += Number(row.impressions);
    target.values[1] += Number(row.clicks);
    target.values[2] += Number(row.spend_usd);
  }
  for (const row of inbox?.daily ?? []) {
    const target = days.find(d => d.day === row.day);
    if (!target) continue;
    target.values[3] += Number(row.responses);
    counts[row.reaction] += Number(row.responses);
  }
  const totals = [0, 1, 2, 3].map(i => days.reduce((sum, d) => sum + d.values[i], 0));
  return { days, totals, counts };
}

export function submissionError(result: unknown) {
  if (result === 'sent' || result === 'duplicate') return '';
  if (result === 'unavailable') return translateCopy('ads.responseWait', { defaultValue: 'Keep the ad in view for a moment, then try again.' });
  return translateCopy('ads.loadFailed', { defaultValue: 'Something went wrong. Try again.' });
}
