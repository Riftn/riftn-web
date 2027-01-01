import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { useTranslation as _useCopy } from 'react-i18next';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
/**
 * Boost Modal
 * ===========
 * Spending one of a badge holder's SuperPowers on a post. Opened from the
 * post's options drawer, which is where it will actually get used — nobody
 * navigates to a page to boost something; they finish a post and want it seen.
 *
 * **It offers a choice now.** The first cut inferred one power from the post's
 * age, which was right while Boost and Second Wind were the only two — they
 * split one job by age. There are six, and four have nothing to do with age, so
 * inferring would silently hide most of what a holder has paid for. The age
 * rule survives where it belongs: Boost and Second Wind stay mutually
 * exclusive and only the one that suits the post is listed, because the server
 * refuses the other and they cost the same boost.
 *
 * **The server is the authority on what is spendable.** `status.powers` says
 * what is unlocked and what is built; nothing here keeps its own table. The
 * client draws a badge from a live wallet read that deliberately over-reports,
 * so a local answer would offer powers the server will refuse.
 *
 * **The copy never promises the top spot outright.** The slot rotates, weighted
 * by tier — the holder is buying a window and a share of voice inside it.
 */

import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { getNFTInfo } from '@/lib/api/dehub';
import { Loader2 } from "lucide-react";
import Check from "@/components/ui/cut-icons/check";

import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { UserMentionDropdown } from '@/components/app/mentions';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import { SuperPowerIcon } from '@/components/app/SuperPowerIcon';
import { cn } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { badgeImage } from '@/lib/staking-badges';
import {
  useBookBoost,
  useSuperpowerLadder,
  useSuperpowers,
  spendablePowers,
} from '@/hooks/use-superpowers';
import type { SuperPowerKey } from '@/lib/api/dehub/superpowers';
import { waitForSignalFlareReceipt } from '@/lib/api/dehub/superpowers';
import { formatTimeAgo } from '@/lib/feed-utils';
import { localizeSuperPower } from '@/i18n/superpower-copy';
import { superpowerErrorText } from '@/lib/superpower-error-text';
import { LiveGiftBuyDrawer } from '@/components/app/live/LiveGiftBuyDrawer';
import { LoadFailed } from '@/components/app/LoadFailed';
import { shortDay } from '@/lib/short-date';

interface BoostModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tokenId?: string | number;
  postTitle?: string;
}

export function BoostModal({ open, onOpenChange, tokenId, postTitle }: BoostModalProps) {
  const { t: _copy } = _useCopy();
  const { t, i18n } = useTranslation();
  const { walletAddress } = useAuth();
  // A teammate can change the allowance while this dialog is closed.
  const { data: status, isLoading, isLoadingError, refetch } = useSuperpowers(open, 0);
  const { data: ladder } = useSuperpowerLadder();
  const bookBoost = useBookBoost();

  const [chosen, setChosen] = useState<SuperPowerKey | null>(null);
  const [targetAccount, setTargetAccount] = useSurfaceDraft("components/app/modals/BoostModal.tsx:targetAccount", '', tokenId);
  const [targetTiers, setTargetTiers] = useState<string[]>([]);
  const [findingAccount, setFindingAccount] = useState(false);
  const [accountIndex, setAccountIndex] = useState(0);
  const [buyOpen, setBuyOpen] = useState(false);

  // The post's real timestamp, fetched rather than taken from the card.
  // `TextPost.createdAt` is already formatted for display ("2h ago") by the
  // feed mappers, so it cannot be read as a date — and getting the age wrong
  // here means offering the wrong half of the Boost/Second Wind pair.
  const { data: postInfo } = useQuery({
    queryKey: ['pinned-post', String(tokenId ?? '')],
    queryFn: () => getNFTInfo(String(tokenId)),
    enabled: open && !!tokenId,
    staleTime: 5 * 60 * 1000,
  });

  // Whether this post is the viewer's own decides which HALF of the ladder is
  // spendable on it: a gift only lands on somebody else's, everything else
  // only on your own. Left undefined until the author is known, so a slow
  // lookup shows the full list rather than the wrong half of it.
  const isOwnPost = useMemo(() => {
    const author = postInfo?.minter?.toLowerCase();
    const me = walletAddress?.toLowerCase();
    if (!author || !me) return undefined;
    return author === me;
  }, [postInfo?.minter, walletAddress]);

  const powers = useMemo(
    () =>
      spendablePowers(status, postInfo?.createdAt, isOwnPost).map(power =>
        localizeSuperPower(power, i18n.language),
      ),
    [status, postInfo?.createdAt, isOwnPost, i18n.language],
  );

  // Clear the choice on close so every opening starts neutral and the user
  // explicitly picks which power to spend.
  useEffect(() => {
    if (!open) {
      setChosen(null);
      setTargetAccount.initialize('');
      setFindingAccount(false);
      setTargetTiers([]);
    }
  }, [open, setTargetAccount]);

  const active = powers.find(p => p.key === chosen);
  const numericTokenId = Number(tokenId);

  const targetingSatisfied =
    active?.targeting === 'account'
      ? targetAccount.trim().length > 0
      : active?.targeting === 'tiers'
        ? targetTiers.length > 0
        : true;

  const canBook =
    !!status && !!active?.enabled && targetingSatisfied && Number.isFinite(numericTokenId);

  const badgeArt = badgeImage(status?.tier);
  const tierNames = (ladder?.tiers ?? []).map(row => row.name).filter(Boolean) as string[];

  const handleBoost = () => {
    if (!canBook || !chosen) return;
    bookBoost.mutate(
      {
        tokenId: numericTokenId,
        power: chosen,
        targetAccount: active?.targeting === 'account' ? targetAccount.trim() : undefined,
        targetTiers: active?.targeting === 'tiers' ? targetTiers : undefined,
      },
      {
        onSuccess: booking => {
          const isNotification = chosen === 'signal_flare' || chosen === 'harpoon';
          if (isNotification) {
            const label = active?.label ?? '';
            toast.promise(waitForSignalFlareReceipt(booking.id), {
              loading: _copy("copy.6310c4498df1", { value1: label }),
              success: recipients =>
                recipients === null
                  ? _copy("copy.f56abda33b4f", { value1: label })
                  : t('superpowers.flareNotified', { label, count: recipients }),
              error: _copy("copy.f56abda33b4f", { value1: label }),
            });
          } else {
            toast.success(
              t('superpowers.spent', {
                power: active?.label ?? '',
                minutes: booking.minutes,
                defaultValue: `${active?.label} running for ${booking.minutes} minutes`,
              }),
            );
          }
          onOpenChange(false);
        },
        // Known server sentences are translated; unknown ones fall back to a translated line.
        onError: (error: unknown) =>
          toast.error(
            superpowerErrorText(
              error,
              t,
              i18n.language,
              chosen === 'signal_flare' || chosen === 'harpoon' ? 'superpowers.errors.flareFailed' : 'superpowers.boostFailed',
            ),
          ),
      },
    );
  };

  // Flares already sent on THIS post. The sender never receives their own
  // flare and the toast is gone in seconds, so reopening Boost on the post is
  // where people go to check it worked: answer them there.
  const sentFlares = useMemo(
    () =>
      (status?.bookings ?? [])
        .filter(
          booking =>
            (booking.power === 'signal_flare' || booking.power === 'harpoon') &&
            String(booking.tokenId) === String(tokenId) &&
            booking.status !== 'cancelled',
        )
        .sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt))
        .slice(0, 3),
    [status?.bookings, tokenId],
  );

  const refillsOn = status?.cycleEndsAt
    ? shortDay(status.cycleEndsAt)
    : null;

  return (
    <>
    <Drawer open={open && !buyOpen} onOpenChange={onOpenChange}>
      <DrawerContent scrollable column glass className="px-4 pb-6">
        <DrawerHeader className="pl-0 pb-2">
          <DrawerTitle className="text-white flex items-center gap-2">
            <ThemedIcon icon="superpowers" alt="" className="w-8 h-8 object-contain" />
            {t('superpowers.title')}
          </DrawerTitle>
        </DrawerHeader>

        {isLoading ? (
          <PageRowsLoading rows={4} className="py-3" />
        ) : isLoadingError ? (
          // A failed request is not the same as no badge. Telling a Megalodon to
          // go and stake because the API blipped is worse than saying nothing.
          <LoadFailed icon="superpowers" onRetry={refetch} size="drawer" />
        ) : !status?.tier ? (
          <div className="flex flex-col gap-4 py-4 text-center">
            <ThemedIcon icon="lock" alt="" className="w-12 h-12 mx-auto object-contain opacity-70" />
            <p className="text-white text-sm">{t('superpowers.currentIntro', { defaultValue: 'Badge holders get new boosts every two weeks. Anyone can Team up to share a higher badge.' })}</p>
            <Button variant="outline" onClick={() => setBuyOpen(true)}>
              {t('nav.buyDhb')}
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-4 py-2">
            {postTitle && <p className="text-xs text-zinc-400 line-clamp-2">{postTitle}</p>}

            <div className="flex items-center gap-3">
              {badgeArt && <img src={badgeArt} alt={status.tier} className="w-9 h-9 shrink-0" />}
              <div className="min-w-0 flex-1">
                <p className="text-white text-sm font-medium">{status.tier}</p>
                <p className="text-[12px] text-zinc-400">
                  {t('superpowers.boostsLeft', {
                    left: status.boostsLeft,
                    total: status.boostsPerCycle,
                    defaultValue: `${status.boostsLeft} of ${status.boostsPerCycle} boosts left`,
                  })}
                  {refillsOn
                    ? ` · ${t('superpowers.refills', { date: refillsOn, defaultValue: `refills ${refillsOn}` })}`
                    : ''}
                </p>
              </div>
              <span className="text-right shrink-0">
                <span className="block text-white text-lg font-semibold tabular-nums">
                  {status.minutesPerBoost}
                </span>
                <span className="block text-xs text-zinc-500">
                  {t('superpowers.minutes')}
                </span>
              </span>
            </div>

            {sentFlares.length > 0 && (
              <div className="flex flex-col gap-1.5" data-testid="boost-sent-flares">
                {sentFlares.map(booking => {
                  const info = status.powers.find(power => power.key === booking.power);
                  const label = info ? localizeSuperPower(info, i18n.language).label : booking.power;
                  const line =
                    booking.signalDeliveryStatus === 'sent'
                      ? t('superpowers.flareNotified', { label, count: booking.signalRecipients ?? 0 })
                      : booking.signalDeliveryStatus === 'failed'
                        ? _copy("copy.ed2c694616cc", { defaultValue: "Delivery retrying" })
                        : _copy("copy.6310c4498df1", { value1: label });
                  return (
                    <div
                      key={booking.id}
                      className="flex items-center gap-3 py-2"
                    >
                      <SuperPowerIcon power={booking.power} alt="" className="w-6 h-6 shrink-0 object-contain" />
                      <p className="min-w-0 flex-1 text-[13px] text-white leading-snug">{line}</p>
                      <span className="shrink-0 text-[11px] text-zinc-400 tabular-nums">
                        {formatTimeAgo(booking.startsAt)}
                      </span>
                      {booking.signalDeliveryStatus === 'sent' && (
                        <Check className="w-3.5 h-3.5 shrink-0 text-white" aria-hidden="true" />
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* The chooser. Locked rungs are shown rather than hidden — seeing
                what the next tier buys is the reason to climb to it. */}
            <div className="flex flex-col gap-1.5">
              {powers.map(power => {
                const isChosen = power.key === chosen;
                return (
                  <button
                    aria-pressed={isChosen}
                    key={power.key}
                    type="button"
                    onClick={() => power.enabled && setChosen(power.key)}
                    disabled={!power.enabled}
                    className={cn(
                      '-mx-2 flex items-start gap-3 rounded-lg px-2 py-3 text-left transition-colors',
                      isChosen ? 'bg-white/10' : 'hover:bg-white/5',
                      !power.enabled && 'opacity-50 cursor-not-allowed',
                    )}
                  >
                    <SuperPowerIcon power={power.key} alt="" className="w-8 h-8 -mt-1 shrink-0 object-contain" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="text-sm text-white">{power.label}</span>
                        {isChosen && power.enabled && (
                          <Check className="w-3.5 h-3.5 text-white" />
                        )}
                      </span>
                      <span className="block text-[12px] text-zinc-500 leading-snug">
                        {power.blockedReason || power.summary}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Targeting, only for the power that needs it. */}
            {active?.targeting === 'account' && (
              <div className="flex flex-col gap-1.5">
                <label className="text-[12px] text-zinc-400">
                  {t('superpowers.aimAtAccount')}
                </label>
                <Input
                  value={targetAccount}
                  onChange={e => {
                    const typed = e.target.value;
                    setTargetAccount(typed);
                    // A name opens the people list, like an @ anywhere else. A wallet address is typed or pasted as it is.
                    if (typed.trim() && !/^0(x|$)/i.test(typed.trim())) {
                      setAccountIndex(0);
                      setFindingAccount(true);
                    }
                  }}
                  autoCapitalize="none"
                  autoCorrect="off"
                  placeholder={t('superpowers.aimPlaceholder')}
                  className="bg-white/5 border-white/10"
                />
                <UserMentionDropdown
                  query={targetAccount.trim().replace(/^@/, '')}
                  isOpen={findingAccount}
                  position={{ top: 0, left: 0 }}
                  selectedIndex={accountIndex}
                  onSelectedIndexChange={setAccountIndex}
                  onSelect={person => {
                    setTargetAccount(person.username);
                    setFindingAccount(false);
                  }}
                  onClose={() => setFindingAccount(false)}
                  includeLinks={false}
                />
              </div>
            )}

            {active?.targeting === 'tiers' && (
              <div className="flex flex-col gap-1.5">
                <label className="text-[12px] text-zinc-400">
                  {t('superpowers.aimAtTiers')}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {tierNames.map(name => {
                    const picked = targetTiers.includes(name);
                    return (
                      <button
                        key={name}
                        type="button"
                        onClick={() =>
                          setTargetTiers(prev =>
                            prev.includes(name) ? prev.filter(t => t !== name) : [...prev, name],
                          )
                        }
                        aria-pressed={picked}
                        className={cn(
                          'rounded-lg border px-3 py-1 text-[12px] transition-colors',
                          picked
                            ? 'border-white bg-white text-black'
                            : 'border-white/10 text-zinc-400 hover:bg-white/5',
                        )}
                      >
                        {name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* The honest sentence. The slot rotates and a higher tier is dealt
                more often, so what is bought is a window plus a share of voice
                — never sole possession of the top of the feed. */}
            {chosen !== 'signal_flare' && (
              <p className="text-[12px] text-zinc-500">{t('superpowers.shareOfVoice')}</p>
            )}

            <Button
              onClick={handleBoost}
              disabled={!canBook || bookBoost.isPending}
              className={cn('w-full', !canBook && 'opacity-50')}
            >
              {bookBoost.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : !active?.enabled && active?.blockedReason ? (
                // The reason the chosen power cannot be spent, rather than a
                // flat "no boosts left" that is wrong for a Signal Flare — it
                // is paid for out of a second allowance, so a holder with no
                // boosts may still have flares.
                active.blockedReason
              ) : (
                chosen === 'signal_flare'
                  ? _copy("copy.c38d4b61d309", { defaultValue: "Send Signal Flare" })
                  : t('superpowers.spendFor', {
                      power: active?.label ?? '',
                      minutes: status.minutesPerBoost,
                      defaultValue: `${active?.label ?? 'Spend'} for ${status.minutesPerBoost} minutes`,
                    })
              )}
            </Button>
          </div>
        )}
      </DrawerContent>
    </Drawer>
    <LiveGiftBuyDrawer open={open && buyOpen} onOpenChange={setBuyOpen} returnTo="post" onFunded={() => setBuyOpen(false)} />
    </>
  );
}

export default BoostModal;
