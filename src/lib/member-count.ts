import type { TFunction } from 'i18next';
import { formatCount } from '@/lib/format-count';

/** "1 member", "1.2K members": the word follows the number in every language. */
export function memberCountLabel(t: TFunction, members: number | null | undefined): string {
  const count = members ?? 0;
  return t('profile.gridCard.members', { defaultValue: '{{value}} members', count, value: formatCount(count) });
}
