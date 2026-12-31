/**
 * Meet people: one line of new members and suggested people, and the ones
 * already skipped on this device.
 */
import type { SuggestedAccount } from '@/lib/api/dehub';
import { homePostVisible } from '@/lib/home-post-visibility';

export interface MeetPerson { user: SuggestedAccount; joinedAt?: string }

const SKIPPED_KEY = 'riftn.meet.skipped';
/** A skip is "not now": the person can come by again after this. */
const SKIP_DAYS = 30;
const MAX_SKIPS = 500;

/** New members and suggestions take turns. Somebody on both lists shows once, as new. */
export function mixPeople(fresh: MeetPerson[], suggested: SuggestedAccount[]): MeetPerson[] {
  const seen = new Set<string>();
  const out: MeetPerson[] = [];
  const newcomers = new Map(fresh.map((person) => [person.user.address.toLowerCase(), person]));
  const add = (person?: MeetPerson) => {
    const key = person?.user.address.toLowerCase();
    if (!person || !key || seen.has(key)) return;
    seen.add(key);
    const known = newcomers.get(key);
    // The suggestion knows more about them (bio, banner, who follows them).
    out.push(known && known !== person ? { ...person, joinedAt: known.joinedAt } : person);
  };
  const richer = new Map(suggested.map((user) => [user.address.toLowerCase(), user]));
  for (let i = 0; i < Math.max(fresh.length, suggested.length); i++) {
    const next = fresh[i];
    add(next && { ...next, user: { ...next.user, ...richer.get(next.user.address.toLowerCase()) } });
    add(suggested[i] && { user: suggested[i] });
  }
  return out;
}

type Skips = Record<string, number>;

export function readSkips(now = Date.now()): Skips {
  try {
    const saved = JSON.parse(localStorage.getItem(SKIPPED_KEY) || '{}') as Skips;
    return Object.fromEntries(Object.entries(saved).filter(([, at]) => now - at < SKIP_DAYS * 86_400_000));
  } catch {
    return {};
  }
}

export function saveSkips(skips: Skips): void {
  try {
    const kept = Object.entries(skips).sort((a, b) => b[1] - a[1]).slice(0, MAX_SKIPS);
    localStorage.setItem(SKIPPED_KEY, JSON.stringify(Object.fromEntries(kept)));
  } catch { /* private window: skips last for this visit */ }
}

/** Where a let-go card goes: past the line or thrown hard enough. */
export function swipeChoice(offset: number, velocity: number): 'follow' | 'skip' | null {
  if (offset > 110 || (offset > 30 && velocity > 600)) return 'follow';
  if (offset < -110 || (offset < -30 && velocity < -600)) return 'skip';
  return null;
}

/** A card is seen by people who never asked for this person: only open, everyone-can-see posts lend it a picture. */
export function canShowOnCard(value: unknown): boolean {
  if (!homePostVisible(value, false)) return false;
  const post = value as Record<string, unknown>;
  let stream = post.streamInfo as Record<string, unknown> | string | null | undefined;
  if (typeof stream === 'string') {
    try { stream = JSON.parse(stream) as Record<string, unknown> | null; } catch { return false; }
  }
  const paid = (flags: Record<string, unknown> | null | undefined) => !!flags
    && !!(flags.isLockContent || flags.isPayPerView || flags.is_locked || flags.is_ppv
      || [flags.plans, flags.plansDetails, flags.subscriberPlans].some((plans) => Array.isArray(plans) && plans.length));
  return !post.matureContent && !post.spoilerText && !post.isHidden && !post.isDeleted
    && (!post.visibility || post.visibility === 'public')
    && !paid(post) && !paid(stream as Record<string, unknown> | null | undefined);
}
