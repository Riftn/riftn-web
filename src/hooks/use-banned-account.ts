/**
 * Is the signed-in account banned?
 * ================================
 * A banned account keeps its sign-in and its wallet, and nothing else. The API
 * enforces that on its own: every other signed-in request answers `403` with
 * `code: 'ACCOUNT_BANNED'`. This hook is the other half, so the screens can say
 * so and show the wallet-only app (components/app/banned/BannedApp).
 *
 * `isBanned` arrives on the login response and again on `/account_info`, so it
 * survives a reload. A ban applied mid-session shows up on the next profile
 * refresh; until then the refusal itself carries the explanation.
 *
 * @module hooks/use-banned-account
 */
import { useAuth } from '@/contexts/AuthContext';

export interface BannedAccountState {
  /** The signed-in account is banned. False while signed out. */
  isBanned: boolean;
  /** The moderator's reason, when one was given. */
  bannedReason: string | null;
}

export function useBannedAccount(): BannedAccountState {
  const { user } = useAuth();
  return {
    isBanned: Boolean(user?.isBanned),
    bannedReason: user?.bannedReason || null,
  };
}

