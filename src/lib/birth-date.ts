/**
 * Dates of birth: the sign-up step and the mature content step.
 *
 * Saved as the private `birthDate` preference (YYYY-MM-DD), never on the
 * public profile.
 */
export const BIRTH_DATE_PREF = 'birthDate';
export const ADULT_AGE = 18;

/** What the three pickers hold, each empty until it is chosen. */
export interface BirthDraft { y: string; m: string; d: string }
export interface BirthDate { y: number; m: number; d: number }

export const EMPTY_BIRTH: BirthDraft = { y: '', m: '', d: '' };

/** The chosen date, or null while it is incomplete, not a real day (31 June) or in the future. */
export function birthFromDraft({ y, m, d }: BirthDraft, today = new Date()): BirthDate | null {
  if (!y || !m || !d) return null;
  const birth = { y: Number(y), m: Number(m), d: Number(d) };
  const date = new Date(birth.y, birth.m - 1, birth.d);
  return date.getDate() === birth.d && date.getMonth() === birth.m - 1 && date <= today ? birth : null;
}

/** Whole years between a birth date and today. */
export function ageOn(birth: BirthDate, today = new Date()): number {
  let age = today.getFullYear() - birth.y;
  if (today.getMonth() + 1 < birth.m || (today.getMonth() + 1 === birth.m && today.getDate() < birth.d)) age -= 1;
  return age;
}

export function birthToIso({ y, m, d }: BirthDate): string {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function birthFromIso(value: unknown): BirthDate | null {
  const match = typeof value === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) : null;
  return match ? birthFromDraft({ y: match[1], m: match[2], d: match[3] }) : null;
}
