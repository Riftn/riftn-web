import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { TipFace } from '@/components/app/tips/TipSheetParts';
import { TokenAmount } from '@/components/app/DhbAmount';
import { APP_TOKENS_QUERY_KEY } from '@/hooks/use-app-tokens';
import { claimGroupGift, readGroupGift, type GroupGift } from '@/lib/api/dehub/group-gifts';
import { GIFT_TIERS } from '@/lib/live/gift-tiers';
import { personName } from '@/lib/person-name';

export const groupGiftKey = (id: string, wallet?: string | null) => ['group-gift', id, wallet?.toLowerCase() ?? 'guest'];

const count = (value: string | number) => Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 });
const picture = (tier: string) => `/gift-show/clear/${GIFT_TIERS.some(one => one.key === tier) ? tier : 'rose'}.webp?v=3`;

/** A gift dropped in a group chat. Each of the first people to tap gets the same share. */
export function GroupGiftCard({ id, communityId, walletAddress, canTake, compact = false }: {
  id: string;
  communityId: string;
  walletAddress?: string | null;
  /** Signed in and in the group. */
  canTake: boolean;
  /** A shorter card for the narrow chat beside the feed. */
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [taking, setTaking] = useState(false);
  const { data: gift, isLoading } = useQuery({
    queryKey: groupGiftKey(id, walletAddress),
    queryFn: () => readGroupGift(id, !!walletAddress),
    staleTime: 10_000,
    // Others take shares while you look. A closed gift never changes.
    refetchInterval: query => ((query.state.data as GroupGift | null | undefined)?.open ? 10_000 : false),
    retry: 1,
  });
  if (isLoading) return <div aria-hidden className={`mt-1 w-[270px] max-w-full animate-pulse rounded-2xl bg-white/[0.06] ${compact ? 'h-[184px]' : 'h-[272px]'}`} />;
  // A line can only wear a gift that was sent to its own group.
  if (!gift || gift.communityId !== communityId) return null;

  const own = !!walletAddress && gift.sender.address?.toLowerCase() === walletAddress.toLowerCase();
  const take = async () => {
    if (!walletAddress || taking) return;
    setTaking(true);
    try {
      const answer = await claimGroupGift(walletAddress, id);
      queryClient.setQueryData(groupGiftKey(id, walletAddress), answer.gift);
      void queryClient.invalidateQueries({ queryKey: [APP_TOKENS_QUERY_KEY] });
    } catch (err: any) {
      const code = err?.errorCode;
      toast.error(code === 'GONE' ? t('groupGift.allTaken', { defaultValue: 'Every share is taken' })
        : code === 'ENDED' || code === 'NO_GIFT' ? t('groupGift.ended', { defaultValue: 'This gift has ended' })
          : code === 'NEW_ACCOUNT' ? t('groupGift.newAccount', { defaultValue: 'Your account has to be a week old to take a gift here' })
          : t('groupGift.takeFailed', { defaultValue: "Couldn't get your share. Try again." }));
      void queryClient.invalidateQueries({ queryKey: groupGiftKey(id, walletAddress) });
    } finally {
      setTaking(false);
    }
  };

  return (
    <div data-group-gift data-one-task data-keep-bento className={`mt-1 w-[270px] max-w-full rounded-2xl border border-white/10 bg-white/[0.06] text-center ${compact ? 'p-3' : 'p-4'}`}>
      <img src={picture(gift.tier)} alt="" draggable={false} className={`mx-auto object-contain ${compact ? 'size-14' : 'size-24'}`} />
      <p className="mt-1.5 flex justify-center text-base font-bold tabular-nums text-white"><TokenAmount amount={count(gift.amount)} /></p>
      <p className="mt-0.5 text-[13px] text-zinc-400">
        {t('groupGift.split', { people: gift.people, share: count(gift.share), taken: gift.taken, defaultValue: '{{share}} each for {{people}}, {{taken}} taken' })}
      </p>
      {!compact && gift.faces.length > 0 && (
        <div className="mt-3 flex justify-center">
          {gift.faces.map((person, i) => (
            <span key={person.address} title={personName(person, '')} className={i ? '-ml-1.5' : undefined}>
              <TipFace className="size-7 text-xs" address={person.address} name={personName(person, '')}
                avatarUrl={person.avatarImageUrl} />
            </span>
          ))}
        </div>
      )}
      <div role="progressbar" aria-valuemin={0} aria-valuemax={gift.people} aria-valuenow={gift.taken} className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/15">
        <div className="h-full rounded-full transition-[width] duration-300" style={{ width: `${(gift.taken / gift.people) * 100}%`, background: 'var(--tint-accent, #fff)' }} />
      </div>
      {gift.mine ? (
        <p data-group-gift-state className="mt-3 text-sm font-semibold text-white">{t('groupGift.youGot', { share: count(gift.share), defaultValue: 'You got {{share}} Tokens' })}</p>
      ) : !gift.open ? (
        <p data-group-gift-state className="mt-3 text-sm text-zinc-400">
          {gift.taken >= gift.people ? t('groupGift.allTaken', { defaultValue: 'Every share is taken' }) : t('groupGift.ended', { defaultValue: 'This gift has ended' })}
        </p>
      ) : canTake && !own ? (
        <KitButton variant="primary" className="mt-3 w-full" disabled={taking} onClick={() => void take()}>
          {t('groupGift.take', { defaultValue: 'Get your share' })}
        </KitButton>
      ) : null}
    </div>
  );
}
