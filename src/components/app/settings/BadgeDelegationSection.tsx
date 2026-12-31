import { useBadgeTierLabel } from '@/i18n/badge-tier-label';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
/**
 * Badge delegation — lending your tier to other accounts
 * ======================================================
 * Rendered in Settings → Profile, above the profile list, because a lent badge
 * reads as identity — who is backing whom — rather than as a wallet asset.
 *
 * What the panel has to make obvious, because none of it is guessable:
 *
 * - You get **one slot per rung climbed**, not one slot flat.
 * - What you hand out is **any tier you have unlocked**, up to your own — a
 *   Megalodon can lend a Crab. Never one above your own. A smaller badge
 *   still spends a whole slot, because slots count relationships.
 * - A returned slot is not free straight away.
 * - A loan can only ever **raise** somebody: lending a tier at or below the one
 *   they already earn is refused, because `effectiveBadgeBalance` is a max and
 *   such a loan changed nothing while still spending a slot.
 *
 * And the switch at the top, which is the answer to a question the rest of the
 * panel cannot answer: a loan applies the instant it is made, with no accept
 * step, so without a standing no the only recourse was to hand the badge back
 * afterwards — by which point it had been rendering everywhere the account
 * appears, and the lender could lend it again out of another slot.
 *
 * A lent badge draws identically to an earned one everywhere else on the site,
 * which is the whole point — it is the same influence. This panel and the
 * patron line on a profile are the only two places that say otherwise.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Award, Loader2 } from "lucide-react";
import X from "@/components/ui/cut-icons/close";

import { badgeImage } from '@/lib/staking-badges';
import { Switch } from '@/components/ui/switch';
import { UserMentionDropdown } from '@/components/app/mentions';
import { SettingsButton, SettingsFold } from './SettingsRow';
import {
  useBadgeDelegations,
  useGrantDelegation,
  useRevokeDelegation,
  useSetDelegationAcceptance,
} from '@/hooks/use-badge-delegations';
import { usePersonName } from '@/hooks/use-person-name';
import type { DelegationEntry } from '@/lib/api/dehub/badges';

function TierBadge({ tier }: { tier: string }) {
  const tierLabel = useBadgeTierLabel();
  const src = badgeImage(tier);
  return (
    <span className="flex items-center gap-1.5">
      {src ? <img src={src} alt="" className="size-4 shrink-0" /> : null}
      <span className="text-sm text-white">{tierLabel(tier)}</span>
    </span>
  );
}

function DelegationRow({
  entry,
  onEnd,
  ending,
  label,
}: {
  entry: DelegationEntry;
  onEnd: () => void;
  ending: boolean;
  label: string;
}) {
  const { t } = useTranslation();
  const name = usePersonName(entry.address);
  return (
    <div className="flex min-h-11 items-center justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="truncate text-sm text-white">{name}</span>
        <span className="text-xs text-zinc-500">{label}</span>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <TierBadge tier={entry.tier} />
        <button
          type="button"
          onClick={onEnd}
          disabled={ending}
          aria-label={t('settings.badgeDelegationEnd', { address: name })}
          className="-mr-1.5 rounded-lg p-1.5 text-zinc-500 transition-colors hover:text-white disabled:opacity-50"
        >
          {ending ? <Loader2 className="size-4 animate-spin" /> : <X className="size-4" />}
        </button>
      </div>
    </div>
  );
}

export function BadgeDelegationSection() {
  const { t } = useTranslation();
  const tierLabel = useBadgeTierLabel();
  const { data, isLoading } = useBadgeDelegations();
  const grant = useGrantDelegation();
  const revoke = useRevokeDelegation();
  const acceptance = useSetDelegationAcceptance();
  const [recipient, setRecipient] = useSurfaceDraft("components/app/settings/BadgeDelegationSection.tsx:recipient", '');
  // Which unlocked badge to lend. Null until the summary arrives, and reset to
  // the grantor's own tier whenever the ceiling moves (a chain read can
  // re-tier them mid-session), so the picker never holds a tier they no
  // longer have.
  const [tier, setTier] = useState<string | null>(null);
  const [finding, setFinding] = useState(false);
  const [personIndex, setPersonIndex] = useState(0);
  const grantableTiers = data?.grantableTiers?.length
    ? data.grantableTiers
    : data?.grantableTier
      ? [data.grantableTier]
      : [];
  const ceiling = data?.grantableTier ?? null;
  useEffect(() => {
    setTier(ceiling);
  }, [ceiling]);

  // The row itself, not a spinner in its place: nothing under it moves.
  if (isLoading) return <SettingsFold icon={<Award />} title={t('settings.badgeDelegation')}>{null}</SettingsFold>;

  if (!data) return null;

  const slotsFree = Math.max(0, data.slots - data.slotsUsed);
  const canGrant = Boolean(data.grantableTier) && slotsFree > 0;

  const to = recipient.trim().replace(/^@/, '');
  const canSubmit = canGrant && !!to && !/[@\s]/.test(to) && !grant.isPending;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;
    const chosen = tier && grantableTiers.includes(tier) ? tier : null;
    grant.mutate({ to, tier: chosen }, { onSuccess: () => setRecipient.complete(recipient, '') });
  };

  return (
    <SettingsFold
      icon={<Award />}
      title={t('settings.badgeDelegation')}
      info={<p>
        {data.ownTier ? (
          <>
            {t('settings.badgeDelegationSlots', {
              count: data.slots,
              tier: tierLabel(data.ownTier ?? ''),
              free: slotsFree,
            })}{' '}
            {t('settings.badgeDelegationLendsAny', { tier: tierLabel(data.grantableTier ?? data.ownTier ?? '') })}{' '}
            {t('settings.badgeDelegationRaisesOnlyTier')}{' '}
            {t('settings.badgeDelegationTakeBack')}
          </>
        ) : (
          <>{t('settings.badgeDelegationNoBadge')}</>
        )}
      </p>}
    >
      {/* The standing no. First in the panel because it governs everything
          below it, and because somebody arriving here from a notification about
          a badge they did not ask for is looking for exactly this. */}
      <label htmlFor="settings-accept-badges" className="flex min-h-9 cursor-pointer items-center justify-between gap-3">
        <span className="min-w-0 text-sm text-white">{t('settings.badgeDelegationAccept')}</span>
        <Switch
          id="settings-accept-badges"
          checked={data.acceptsDelegations}
          onCheckedChange={(next) => acceptance.mutate(next)}
          disabled={acceptance.isPending}
        />
      </label>

      {data.grantableTier && grantableTiers.length > 1 ? (
        <div className="space-y-2">
          <p className="text-sm text-zinc-400">
            {t('settings.badgeDelegationPickTier')}
          </p>
          <div
            role="radiogroup"
            aria-label={t('settings.badgeDelegationPickTier')}
            className="flex flex-wrap gap-2"
          >
            {grantableTiers.map(name => {
              const selected = name === tier;
              const src = badgeImage(name);
              return (
                <button
                  key={name}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setTier(name)}
                  disabled={!canGrant || grant.isPending}
                  className={`flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm transition-colors disabled:opacity-50 ${
                    selected
                      ? 'border-white bg-white text-black'
                      : 'border-white/10 bg-white/[0.04] text-zinc-300'
                  }`}
                >
                  {src ? <img src={src} alt="" className="size-4 shrink-0" /> : null}
                  {tierLabel(name)}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {data.grantableTier ? (
        <form onSubmit={submit} className="relative flex gap-2">
          <input
            value={recipient}
            onChange={event => {
              const typed = event.target.value;
              setRecipient(typed);
              // A name opens the people list, like an @ anywhere else. A wallet address is typed or pasted as it is.
              setFinding(!!typed.trim() && !/^0(x|$)/i.test(typed.trim()));
              setPersonIndex(0);
            }}
            autoCapitalize="none"
            autoCorrect="off"
            placeholder={t('settings.badgeDelegationPlaceholder')}
            aria-label={t('settings.badgeDelegationLendAria')}
            disabled={!canGrant || grant.isPending}
            className="h-10 min-w-0 flex-1 rounded-xl border border-white/10 bg-white/5 px-3 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-zinc-600 disabled:opacity-50"
          />
          <SettingsButton field type="submit" disabled={!canSubmit}>
            {grant.isPending ? <Loader2 className="size-4 animate-spin" /> : t('settings.badgeDelegationLend')}
          </SettingsButton>
          <UserMentionDropdown
            query={to}
            isOpen={finding}
            position={{ top: 0, left: 0 }}
            selectedIndex={personIndex}
            onSelectedIndexChange={setPersonIndex}
            onSelect={person => {
              setRecipient(person.username);
              setFinding(false);
            }}
            onClose={() => setFinding(false)}
            includeLinks={false}
          />
        </form>
      ) : null}

      {!canGrant && data.grantableTier ? (
        <p className="text-sm text-zinc-500">{t('settings.badgeDelegationFull')}</p>
      ) : null}

      {data.granted.length ? (
        <div className="space-y-2">
          <p className="text-sm text-zinc-400">
            {t('settings.badgeDelegationWearing')}
          </p>
          {data.granted.map(entry => (
            <DelegationRow
              key={entry.address}
              entry={entry}
              label={t('settings.badgeDelegationYouLent')}
              ending={revoke.isPending && revoke.variables === entry.address}
              onEnd={() => revoke.mutate(entry.address)}
            />
          ))}
        </div>
      ) : null}

      {data.received ? (
        <div className="space-y-2">
          <p className="text-sm text-zinc-400">
            {t('settings.badgeDelegationLentToYou')}
          </p>
          <DelegationRow
            entry={data.received}
            label={t('settings.badgeDelegationHandBack')}
            ending={revoke.isPending && revoke.variables === data.received.address}
            onEnd={() => revoke.mutate(data.received!.address)}
          />
        </div>
      ) : null}
    </SettingsFold>
  );
}
