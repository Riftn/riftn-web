import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Minus, Plus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import dehubCoin from '@/assets/dehub-coin.png';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { TokenAmount } from '@/components/app/DhbAmount';
import { TipGiftGrid } from '@/components/app/tips/TipSheetParts';
import { APP_TOKENS_QUERY_KEY, useAppTokens } from '@/hooks/use-app-tokens';
import { newAppTokenKey } from '@/lib/api/dehub/app-tokens';
import { cancelGroupGift, sendGroupGift } from '@/lib/api/dehub/group-gifts';
import { refused } from '@/lib/chat-token-pay';
import { groupGiftLine } from '@/lib/group-gift';
import { GIFT_TIERS, type GiftTier } from '@/lib/live/gift-tiers';
import { groupGiftKey } from './GroupGiftCard';

const TIERS = [...GIFT_TIERS].reverse();
const MAX_PEOPLE = 100;
const show = (value: number) => value.toLocaleString(undefined, { maximumFractionDigits: 2 });

/** Drop a gift in a group chat: pick it, say how many people share it, send. */
export default function GroupGiftSheet({ communityId, walletAddress, post, onClose }: {
  communityId: string;
  walletAddress: string;
  /** Puts the gift's line in the chat. Rejects when the chat refuses it. */
  post: (line: string) => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: account } = useAppTokens();
  const [tier, setTier] = useState<GiftTier>(TIERS[0]);
  const [people, setPeople] = useState(5);
  const [sending, setSending] = useState(false);
  // One key until the server has answered, so a lost reply never pays twice.
  const attempt = useRef<{ of: string; key: string } | null>(null);

  const balance = account ? Number(account.balance) : null;
  const short = balance !== null && balance < tier.min;
  const step = (by: number) => setPeople(now => Math.min(MAX_PEOPLE, Math.max(1, now + by)));

  const send = async () => {
    if (sending) return;
    setSending(true);
    const of = `${tier.key}:${people}`;
    if (attempt.current?.of !== of) attempt.current = { of, key: newAppTokenKey() };
    let id: string | null = null;
    try {
      const { gift } = await sendGroupGift(walletAddress, { communityId, tier: tier.key, amount: String(tier.min), people, key: attempt.current.key });
      attempt.current = null;
      id = gift.id;
      queryClient.setQueryData(groupGiftKey(id, walletAddress), gift);
      await post(groupGiftLine(t('groupGift.line', { amount: show(tier.min), count: people, defaultValue_one: 'Gift: {{amount}} Tokens for {{count}} person', defaultValue_other: 'Gift: {{amount}} Tokens for {{count}} people' }), id));
      onClose();
    } catch (err) {
      if (id) {
        // The chat said why. The gift never got there, so its Tokens come back.
        void cancelGroupGift(id).catch(() => undefined).finally(() => queryClient.invalidateQueries({ queryKey: [APP_TOKENS_QUERY_KEY] }));
        onClose();
      } else {
        if (refused(err)) attempt.current = null;
        toast.error(t('groupGift.sendFailed', { defaultValue: "Couldn't send the gift. Try again." }));
      }
    } finally {
      setSending(false);
      void queryClient.invalidateQueries({ queryKey: [APP_TOKENS_QUERY_KEY] });
    }
  };

  return (
    <Drawer open onOpenChange={open => { if (!open && !sending) onClose(); }}>
      <DrawerContent column glass className="max-h-[88dvh]" data-group-gift-sheet>
        <DrawerHeader className="mx-auto flex w-full max-w-[560px] flex-row items-center justify-between gap-3 px-4 pb-2 pr-14 text-left xl:pr-4">
          <DrawerTitle className="text-white">{communityId === 'global' ? t('groupGift.titleChat', { defaultValue: 'Gift for the chat' }) : t('groupGift.title', { defaultValue: 'Gift for the group' })}</DrawerTitle>
          {balance !== null && <span className="text-sm tabular-nums text-zinc-400"><TokenAmount amount={show(Math.floor(balance))} /></span>}
        </DrawerHeader>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-[560px] px-4 pb-3">
            <TipGiftGrid tiers={TIERS} selected={tier.min} onPick={setTier} coin={dehubCoin}
              nameOf={one => t(one.labelKey, { defaultValue: one.name })}
              label={{ back: t('common.back', { defaultValue: 'Back' }), on: t('common.next', { defaultValue: 'Next' }) }} />
            <div className="mt-3 flex items-center justify-between gap-3 border-t border-white/10 pt-3">
              <span id="group-gift-people" className="min-w-0 text-sm text-white">{t('groupGift.people', { defaultValue: 'How many people' })}</span>
              <div className="flex items-center gap-1">
                <button type="button" aria-label={t('groupGift.fewer', { defaultValue: 'Fewer people' })} disabled={people <= 1} onClick={() => step(-1)}
                  className="grid size-11 place-items-center text-white transition-transform active:scale-95 disabled:opacity-45"><Minus aria-hidden size={18} /></button>
                <input aria-labelledby="group-gift-people" inputMode="numeric" value={people || ''}
                  onChange={e => setPeople(Math.min(MAX_PEOPLE, Number(e.target.value.replace(/\D/g, '')) || 0))}
                  onBlur={() => step(0)}
                  className="h-11 w-12 bg-transparent text-center text-base font-semibold tabular-nums text-white outline-none" />
                <button type="button" aria-label={t('groupGift.more', { defaultValue: 'More people' })} disabled={people >= MAX_PEOPLE} onClick={() => step(1)}
                  className="grid size-11 place-items-center text-white transition-transform active:scale-95 disabled:opacity-45"><Plus aria-hidden size={18} /></button>
              </div>
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-white/10 py-3 text-sm text-white">
            <span>{t('groupGift.each', { defaultValue: 'Each person gets' })}</span>
            <span className="tabular-nums"><TokenAmount amount={show(tier.min / Math.max(1, people))} /></span>
          </div>
          <p className="border-t border-white/10 pt-3 text-[13px] text-zinc-400">{t('groupGift.back', { defaultValue: 'Shares nobody takes come back to you after 24 hours.' })}</p>
          </div>
        </div>
        <div className="border-t border-white/10 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
          <div className="mx-auto max-w-[560px] px-4">
            {short ? (
              <KitButton variant="primary" className="w-full" onClick={() => { onClose(); navigate('/app/wallet'); }}>
                {t('jackpotPage.getTokens', { defaultValue: 'Get tokens' })}
              </KitButton>
            ) : (
              <KitButton variant="primary" className="w-full" disabled={sending || !people} onClick={() => void send()}>
                {t('groupGift.send', { defaultValue: 'Send gift' })}
              </KitButton>
            )}
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
