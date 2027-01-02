import { useTranslation as _useCopy } from 'react-i18next';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
import { tokenLabel } from '@/lib/token-label';
/**
 * Tip Modal Component
 * ===================
 * Drawer for tipping creators on posts or profiles.
 *
 * **It does not ask which network.** The first thing on screen when somebody
 * sends money should not be a question about infrastructure, and it was one
 * only their wallet could answer anyway. The tip leaves from whichever of Base
 * or BNB actually holds the amount, Base first, decided at send time. Anyone
 * who wants to pin a chain sets it once in Settings → Assets.
 *
 * Ethereum was on the old picker and is deliberately not in the automatic set:
 * DHB exists there, but the built-in wallet only signs as its **Safe** on Base
 * and BNB, so an Ethereum tip would arrive from the owner EOA — a different
 * backend account — and go uncredited.
 *
 * The balance shown is the larger of the two chains, because that is what the
 * "All" button can actually send.
 */

import { emitPostTipped, commentTipKey } from '@/lib/tip-events';
import { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { useOpenedOnce } from '@/hooks/use-opened-once';
import { useTranslation } from 'react-i18next';
import { TIP_VOICE_SECONDS, uploadTipVoice, type TipVoiceClip } from '@/lib/live/tip-voice';
import { useQueryClient } from '@tanstack/react-query';
import { addPostTip, refreshPostTips } from '@/hooks/use-post-tip-count';

import dehubCoin from '@/assets/dehub-coin.png';
import { TipFace, TipPanelLoading, TipSent } from '@/components/app/tips/TipSheetParts';
import { TipFlow, type TipStage } from '@/components/app/tips/TipFlow';
import { BadgedName } from '@/components/app/BadgedName';

import {
  Drawer,
  DrawerContent,
  DrawerTitle,
} from '@/components/ui/drawer';
import type { ChainId } from '@/components/app/ChainSelector';
import { useTipPayment, MIN_TIP_DHB, MAX_TIP_DHB, MIN_DIRECT_TIP, DIRECT_QUICK_AMOUNTS } from '@/hooks/use-tip-payment';
import { useAppTokens, useAppTokensEnabled, APP_TOKENS_QUERY_KEY } from '@/hooks/use-app-tokens';
import { newAppTokenKey, tipWithAppTokens, toTokenAmount } from '@/lib/api/dehub/app-tokens';
import { refused } from '@/lib/chat-token-pay';
import { GIFT_TIERS, pickedTier } from '@/lib/live/gift-tiers';

/** The live gift ladder, cheapest first. */
const GIFT_LADDER = [...GIFT_TIERS].reverse();
import { useTipNetwork } from '@/hooks/use-tip-network';
import { useAuth } from '@/contexts/AuthContext';
// NOTE: stream-controller and pay-chain reach wallet/contract code (wagmi +
// web3auth) and this modal is statically imported by eager feed cards — both
// are dynamically imported when the modal opens to keep the wallet stack out
// of the entry bundle (scripts/check-entry-bundle.mjs fails the build
// otherwise).
import { BASE_CHAIN_ID, BNB_CHAIN_ID } from '@/lib/contracts/dhb-token';
import { getAccountInfo, registerTipMessage, bindTipMessage, cancelTipMessage, TIP_MESSAGE_MAX_LENGTH } from '@/lib/api/dehub';
import { emitTipMessageSent } from '@/lib/tip-events';
import { toast } from 'sonner';
import { noteSentGift, playSentGift, warmSentGiftStage } from '@/lib/live/sent-gifts';
import { loadGiftEngine } from '@/lib/live/gift-engine';
import { canFlyToPost, chatLineGem, flyGiftToPost } from '@/lib/post-gift';
import { DHB_PRELISTING_USD } from '@/lib/subscription-pricing';
import { fundTipFromSource } from '@/lib/tip-funding-run';
import type { TipFundingSource } from '@/lib/tip-funding';
import usdcLogo from '@/assets/usdc-logo.png';
import usdtLogo from '@/assets/usdt-logo.png';

// Reads wallet balances (wallet stack), so it loads with the open drawer.
const TipPayWith = lazy(() => import('@/components/app/tips/TipPayWith'));
const CreatorSupportAd = lazy(() => import('@/components/app/tips/CreatorSupportAd'));
// Card checkout comes with it, so it loads when a sender asks for tokens.
const LiveGiftBuyPanel = lazy(() => import('@/components/app/live/LiveGiftBuyDrawer').then(m => ({ default: m.LiveGiftBuyPanel })));

/** Dollar-coin amounts: the quick six, then the bigger ones a wide sheet has room for. */
const DIRECT_LADDER = [...DIRECT_QUICK_AMOUNTS, 250, 500, 1000];
const QUICK_AMOUNTS = [500, 1000, 5000, 10000, 25000, 50000, 100000, 250000, 500000, 1000000];

/** Chains a tip may be sent from automatically, in order. Base first, always. */
const AUTO_TIP_CHAINS: ChainId[] = [BASE_CHAIN_ID as ChainId, BNB_CHAIN_ID as ChainId];

interface TipModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  creatorAddress?: string;
  creatorName?: string;
  tokenId?: string;
  context?: string;
  /** Tipping a comment's author: recorded on the tip so the comment shows its
   *  own total, and kept out of the post's tip count. */
  commentId?: string;
  /** Tipping a Build request: pays its poster. */
  requestId?: string;
  /** Tipping a comment under a Build request: pays whoever wrote it. */
  requestCommentId?: string;
  /** Tipping a Public Chat line: pays whoever wrote it. */
  chatMessageId?: string;
  /** Tipping a stage's host from inside the stage: the gift plays for everyone there. */
  stageId?: string;
  /** A diamond that is not a post's, like a story's (`storyGem`): the same gifts, and the one sent flies into it. */
  gemSpot?: string;
  /** Opened from inside a story, which fills the window above every ordinary sheet. */
  aboveMoment?: boolean;
  /** Tipping a live that is on air: the gift plays on the stream. Posts sell the same gifts. */
  liveGift?: boolean;
  /** The tip went through, in tokens. Not called for a tip paid in USDC or USDT. */
  onTipped?: (amount: number) => void;
}

/**
 * Sits closed in every post card, comment and profile, so nothing of it is
 * built (wallet, drafts, payment hooks) until the first time it opens.
 */
export function TipModal(props: TipModalProps) {
  return useOpenedOnce(props.open) ? <TipModalBody {...props} /> : null;
}

function TipModalBody({
  open,
  onOpenChange,
  creatorAddress,
  creatorName,
  tokenId,
  liveGift = false,
  context,
  commentId,
  requestId,
  requestCommentId,
  chatMessageId,
  stageId,
  gemSpot,
  aboveMoment = false,
  onTipped,
}: TipModalProps) {
  const { t: _copy } = _useCopy();
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { walletAddress, user } = useAuth();
  const [amount, setAmount] = useSurfaceDraft("components/app/modals/TipModal.tsx:amount", '', JSON.stringify([creatorAddress, tokenId ?? requestId ?? requestCommentId ?? chatMessageId, commentId]));
  const [apple, setApple] = useState(false);
  // The message that goes with a post tip. Kept as a draft like a reply, so
  // closing the sheet doesn't lose it.
  const [message, setMessage] = useSurfaceDraft("components/app/modals/TipModal.tsx:message", '', JSON.stringify([creatorAddress, tokenId]));
  const [giftVoice, setGiftVoice] = useState<TipVoiceClip | null>(null);
  const [messagePrivate, setMessagePrivate] = useState(false);
  /** The server's id for the message registered with the tip in flight. */
  const tipMessageId = useRef<string | null>(null);
  const tipLanded = useRef(false);
  const [balances, setBalances] = useState<Record<number, number> | null>(null);
  const lastTipAmount = useRef(0);
  const [recipientPrivate, setRecipientPrivate] = useState(false);
  const [recipientAvatar, setRecipientAvatar] = useState<string | undefined>(undefined);
  /** The tip just sent, shown in place of the form. A live gift closes the sheet instead: the gift is the answer. */
  const [sent, setSent] = useState<{ amount: number; unit: string } | null>(null);
  /** Where in the sheet the sender is: the options, a note, then the confirmation. */
  const [stage, setStage] = useState<TipStage>('pick');
  const sending = useRef<{ amount: number; unit: string } | null>(null);
  const [privacyChecking, setPrivacyChecking] = useState(false);
  const resolvedTokenId = tokenId || context;
  // A message goes with a tip on a post, not on a comment or a chat.
  const canMessage = !commentId && /^[1-9]\d*$/.test(String(resolvedTokenId ?? ''));
  /** A tip on a post that is not on air, or on a Public Chat line: the same gifts, and the one sent flies into the diamond there. */
  const postGift = !liveGift && !requestId && (!!chatMessageId || !!gemSpot || canMessage);
  const gemId = gemSpot ?? (chatMessageId ? chatLineGem(chatMessageId) : String(resolvedTokenId ?? ''));
  // A stage plays them to everyone in it.
  const gifts = liveGift || postGift || !!stageId;
  /** The gift is in the air: the post's count waits for it to land. */
  const flying = useRef(false);
  const trimmedMessage = message.trim();
  const messageTooLong = message.length > TIP_MESSAGE_MAX_LENGTH;
  const { pinnedChainId } = useTipNetwork();
  // Set when the tip is paid from another token: it is turned into DHB on
  // Base first, so the tip itself always leaves from Base.
  const [payWith, setPayWith] = useState<TipFundingSource | null>(null);
  const [funding, setFunding] = useState(false);
  // Each open starts in DHB, so a saved DHB draft is never read as USDC.
  useEffect(() => { if (open) { setApple(false); setPayWith(null); setSent(null); setStage('pick'); } }, [open]);
  const sendInFlight = useRef(false);
  const [preparing, setPreparing] = useState(false);

  // In-app DHB: while the token contract is paused, tips come out of the
  // Riftn balance instead of a wallet. The server checks and moves it; this
  // sheet only shows it and asks.
  const appTokens = useAppTokensEnabled();
  const appQuery = useAppTokens(appTokens && open, 'tip');
  const appAccount = appQuery.isEnabled && appQuery.isSuccess && appQuery.fetchStatus === 'idle' ? appQuery.data : undefined;
  const appBalance = appTokens && appAccount ? Math.floor(Number(appAccount.balance) * 100) / 100 : null;
  /** One key per tip attempt, kept across a retry so the tip can't be paid twice. */
  const appTipKey = useRef<string | null>(null);
  // A gift to a live plays over the whole window the moment it is paid: its stage is fetched as the sheet opens.
  useEffect(() => { if (open && liveGift) warmSentGiftStage(); }, [open, liveGift]);
  // A gift to a post flies the moment the sheet has closed: its drawing file is fetched as the sheet opens.
  useEffect(() => { if (open && postGift) void loadGiftEngine(); }, [open, postGift]);
  // The other coins are offered on the last step: fetched as the sheet opens, so they are there when it is reached.
  useEffect(() => { if (open) void import('@/components/app/tips/TipPayWith'); }, [open]);

  // USDC/USDT: paid as is to the creator; the typed amount is in that token.
  const directToken = payWith?.direct ?? null;
  const directLogo = directToken?.symbol === 'USDT' ? usdtLogo : usdcLogo;
  const directBalance = directToken && payWith ? Number(payWith.balance) / 10 ** payWith.decimals : null;
  const changePayWith = (source: TipFundingSource | null) => {
    setApple(false);
    // 5,000 Tokens is not 5,000 USDC: the amount picked is carried over at
    // the price a token sells for, so the same tip (and the same gift) is
    // what the other coin pays for.
    const picked = parseAbbreviatedAmount(amount);
    const toCoin = !!source?.direct && !directToken;
    const toTokens = !source?.direct && !!directToken;
    if ((toCoin || toTokens) && picked > 0) {
      setAmount(String(toCoin
        ? Math.max(MIN_DIRECT_TIP, Math.round(picked * DHB_PRELISTING_USD * 100) / 100)
        : Math.max(MIN_TIP_DHB, Math.round(picked / DHB_PRELISTING_USD))));
    }
    setPayWith(source);
  };

  const parsedAmount = parseAbbreviatedAmount(amount);
  const isValidAmount = !Number.isNaN(parsedAmount) && parsedAmount >= (directToken ? MIN_DIRECT_TIP : MIN_TIP_DHB)
    && (directBalance == null || parsedAmount <= directBalance)
    && (!appTokens || !!directToken || (appBalance != null && parsedAmount <= appBalance));

  // Base first, then BNB, then Base again as the place to fail — it is the one
  // chain the tipper can actually top up in-app. A pinned setting wins outright:
  // somebody who went to Settings to say "always BNB" meant it.
  const autoChainId = AUTO_TIP_CHAINS.find(id => (balances?.[id] ?? 0) >= parsedAmount);
  const tipChainId = payWith ? (BASE_CHAIN_ID as ChainId) : pinnedChainId ?? autoChainId ?? (BASE_CHAIN_ID as ChainId);

  const afterTipSent = () => {
    const sentNow = sending.current;
    const paid = lastTipAmount.current;
    if (postGift && sentNow && canFlyToPost(gemId)) {
      flying.current = true;
      const key = pickedTier(directToken ? Math.round(sentNow.amount / DHB_PRELISTING_USD) : sentNow.amount, apple && !directToken).key;
      flyGiftToPost(gemId, key, () => {
        flying.current = false;
        countTip(paid);
        if (resolvedTokenId) refreshPostTips(queryClient, resolvedTokenId);
      });
      finishTip();
      onOpenChange(false);
      return;
    }
    countTip(paid);
    finishTip();
    if (liveGift || stageId || !sentNow) onOpenChange(false);
    else setSent(sentNow);
  };

  /** The post's figure and its diamond hear of the tip. */
  const countTip = (paid: number) => {
    // Comment tips pay the comment's author, not the post — the post's
    // counter must not move for them.
    if (!commentId && resolvedTokenId && paid > 0) addPostTip(queryClient, resolvedTokenId, paid);
    if (commentId || requestCommentId) emitPostTipped(commentTipKey((commentId || requestCommentId)!));
    else if (requestId || resolvedTokenId) emitPostTipped((requestId || resolvedTokenId)!);
    if (!directToken && paid > 0) onTipped?.(paid);
  };

  const finishTip = () => {
    setAmount.complete(amount, '');
    tipLanded.current = true;
    if (tipMessageId.current) setMessage.complete(message, '');
  };

  const afterTipConfirmed = (txHash?: string) => {
    const messageId = tipMessageId.current;
    tipMessageId.current = null;
    if (messageId && resolvedTokenId) {
      // The webhook usually posts it first; this binds the hash in case it
      // was slower, then the comments list fetches the wall and lands it.
      // An in-app tip's message is posted by the server with the tip itself.
      (txHash && !txHash.startsWith('app:') ? bindTipMessage(messageId, txHash) : Promise.resolve(null))
        .catch(() => null)
        .finally(() => emitTipMessageSent(String(resolvedTokenId)));
    }
    if (commentId && resolvedTokenId) {
      queryClient.invalidateQueries({ queryKey: ['comment-tips', resolvedTokenId] });
    } else if (resolvedTokenId && !flying.current) {
      refreshPostTips(queryClient, resolvedTokenId);
    }
  };

  const { tip, isTipping } = useTipPayment({
    creatorAddress,
    chainId: tipChainId,
    tokenId: resolvedTokenId,
    commentId,
    // A gift to a live paid in USDC or USDT plays the moment it is sent, at
    // the size its dollars buy. The live itself hears of it from the chain.
    onSubmitted: (txHash, paid) => {
      if (!liveGift || !directToken || commentId) return;
      noteSentGift(txHash);
      playSentGift({
        amount: Math.round(paid / DHB_PRELISTING_USD),
        username: t('liveGift.you', 'You'),
        avatarImageUrl: user?.avatarImageUrl,
        address: walletAddress ?? undefined,
        faceName: user?.displayName || user?.username,
        message: messagePrivate ? undefined : message.trim() || undefined,
      }, creatorAddress);
    },
    onSuccess: afterTipSent,
    onConfirmed: afterTipConfirmed,
  });

  /** Pay the tip from the in-app balance. Nothing goes on chain. */
  const sendAppTip = async (dhb: number) => {
    if (!walletAddress || !creatorAddress) return;
    if (!appTipKey.current) appTipKey.current = newAppTokenKey();
    if (liveGift) noteSentGift(appTipKey.current);
    const postId = /^[1-9]\d*$/.test(String(resolvedTokenId ?? '')) ? String(resolvedTokenId) : undefined;
    // The sender's own recording of the line is stored before anything is paid.
    let voice: string | undefined;
    if (liveGift && giftVoice && !messagePrivate) {
      try {
        voice = await uploadTipVoice(giftVoice.blob);
      } catch {
        toast.error(t('liveGift.voiceFailed', 'Your recording was not sent. Try again, or remove it.'));
        return;
      }
    }
    try {
      const res = await tipWithAppTokens({
        tokenId: postId,
        commentId: commentId || undefined,
        requestId,
        requestCommentId,
        chatMessageId,
        stageId,
        to: creatorAddress,
        amount: toTokenAmount(dhb),
        key: appTipKey.current,
        ...(liveGift || (apple && dhb === 1_500) ? { selectedTier: pickedTier(dhb, apple).name } : {}),
        ...(liveGift ? {
          // A public line is read out on the live, like the live's own gift box.
          ...(message.trim() && !messagePrivate ? { message: message.trim().slice(0, 200) } : {}),
          ...(voice ? { voice } : {}),
        } : {}),
      });
      appTipKey.current = null;
      const paid = Number(res.amount);
      lastTipAmount.current = paid;
      queryClient.setQueryData([APP_TOKENS_QUERY_KEY, walletAddress.toLowerCase()], (old: any) => old ? { ...old, balance: res.balance } : old);
      queryClient.invalidateQueries({ queryKey: [APP_TOKENS_QUERY_KEY] });
      // The server wrote the tip's record with the tip itself, so the post's
      // and comments' tip figures can be read back straight away.
      if (postGift && canFlyToPost(gemId)) flying.current = true;
      afterTipConfirmed(res.receipt);
      if (liveGift) {
        playSentGift({
          amount: paid,
          selectedTier: pickedTier(paid, apple).name,
          username: t('liveGift.you', 'You'),
          avatarImageUrl: user?.avatarImageUrl,
          address: walletAddress,
          faceName: user?.displayName || user?.username,
          message: messagePrivate ? undefined : message.trim() || undefined,
        }, creatorAddress);
      }
      sending.current = { amount: paid, unit: tokenLabel() };
      setGiftVoice((clip) => {
        if (clip) URL.revokeObjectURL(clip.url);
        return null;
      });
      afterTipSent();
    } catch (err: any) {
      // The server answered (not enough DHB, tips off…): that attempt is over,
      // so the next tap is a new tip. A dropped connection keeps the key, so
      // tapping again finishes the same tip instead of paying twice.
      if (refused(err)) appTipKey.current = null;
      toast.error(err?.message || t('tip.appFailed', 'Your tip was not sent. Try again.'));
    }
  };

  // Read once per open, both chains at a time. Keying this on the amount would
  // put an RPC round trip behind every keystroke; the pick above is pure and
  // re-derives from what is already here.
  useEffect(() => {
    if (!open || !walletAddress || appTokens) return;
    let cancelled = false;
    import('@/lib/contracts/stream-controller')
      .then(m =>
        Promise.all(
          AUTO_TIP_CHAINS.map(id =>
            m.getDHBBalance(walletAddress, id).catch(() => BigInt(0)),
          ),
        ),
      )
      .then(raw => {
        if (cancelled) return;
        const next: Record<number, number> = {};
        AUTO_TIP_CHAINS.forEach((id, i) => {
          next[id] = Math.floor((Number(raw[i]) / 1e18) * 100) / 100;
        });
        setBalances(next);
      })
      .catch(() => { if (!cancelled) setBalances(null); });
    return () => { cancelled = true; };
  }, [open, walletAddress, appTokens]);

  useEffect(() => {
    if (!open || !creatorAddress) return;
    let cancelled = false;
    setPrivacyChecking(true);
    getAccountInfo(creatorAddress)
      .then((profile) => {
        if (cancelled) return;
        setRecipientPrivate(profile?.hideBadgeAndBalance === true);
        setRecipientAvatar(profile?.avatarImageUrl || undefined);
      })
      .catch(() => { if (!cancelled) setRecipientPrivate(false); })
      .finally(() => { if (!cancelled) setPrivacyChecking(false); });
    return () => { cancelled = true; };
  }, [open, creatorAddress]);

  function parseAbbreviatedAmount(val: string): number {
    const trimmed = val.trim().toLowerCase();
    const match = trimmed.match(/^(\d+(?:\.\d+)?)\s*(k|m)?$/);
    if (!match) return NaN;
    const num = parseFloat(match[1]);
    const suffix = match[2];
    if (suffix === 'k') return num * 1000;
    if (suffix === 'm') return num * 1000000;
    return num;
  }

  // What "All" can actually send: the bigger of the two, since either is
  // reachable without the tipper doing anything.
  const dhbBalance = appTokens
    ? appBalance
    : balances
      ? Math.max(...AUTO_TIP_CHAINS.map(id => balances[id] ?? 0))
      : null;

  const handleSendTip = async () => {
    if (!isValidAmount || sendInFlight.current) return;
    if (!creatorAddress) return;
    sendInFlight.current = true;
    setPreparing(true);
    try {
      try {
        const profile = await getAccountInfo(creatorAddress);
        if (profile?.hideBadgeAndBalance) {
          setRecipientPrivate(true);
          toast.error(_copy("copy.412ae55409b3", { defaultValue: "This account has disabled tips while private balance mode is on." }));
          return;
        }
      } catch {
        toast.error(_copy("copy.babd987b2954", { defaultValue: "Could not verify the recipient privacy setting. No tip was sent." }));
        return;
      }
      // Write the message first: the server refuses here (comments off,
      // reply limits) before any money moves, and it is waiting when the
      // tip's confirmation arrives so the creator's notification carries it.
      tipMessageId.current = null;
      tipLanded.current = false;
      if (canMessage && trimmedMessage && !recipientPrivate) {
        if (messageTooLong) return;
        const registered = await registerTipMessage({
          tokenId: resolvedTokenId!,
          amount: parsedAmount,
          content: trimmedMessage,
          isPrivate: messagePrivate,
        }).catch(() => null);
        if (!registered?.result || !registered.messageId) {
          toast.error(registered?.error || t('tip.messageFailed', 'Your message could not be added. No tip was sent.'));
          return;
        }
        tipMessageId.current = registered.messageId;
      }
      sending.current = { amount: parsedAmount, unit: directToken ? directToken.symbol : tokenLabel() };
      // USDC and USDT leave the sender's own wallet for the creator's, as they are.
      if (directToken) {
        lastTipAmount.current = 0;
        await tip(parsedAmount, directToken);
        return;
      }
      if (appTokens) {
        await sendAppTip(parsedAmount);
        return;
      }
      if (payWith) {
        if (!walletAddress) return;
        setFunding(true);
        const ready = await fundTipFromSource(payWith, parsedAmount, walletAddress, t).finally(() => setFunding(false));
        if (!ready) return;
      }
      lastTipAmount.current = parsedAmount;
      await tip(parsedAmount);
    } finally {
      // A tip that never went out must not leave its message waiting for the
      // next tip of the same amount.
      if (tipMessageId.current && !tipLanded.current) {
        void cancelTipMessage(tipMessageId.current).catch(() => {});
        tipMessageId.current = null;
      }
      sendInFlight.current = false;
      setPreparing(false);
    }
  };

  const handleAll = () => {
    setApple(false);
    if (directBalance != null) {
      if (directBalance >= MIN_DIRECT_TIP) setAmount(String(Math.floor(directBalance * 100) / 100));
      return;
    }
    if (dhbBalance != null && dhbBalance >= MIN_TIP_DHB) {
      setAmount(String(Math.floor(dhbBalance)));
    }
  };

  const recipient = creatorName || t('tip.theCreator', 'the creator');
  const unitWord = directToken ? directToken.symbol : tokenLabel();
  const heldNow = directToken ? directBalance : dhbBalance;
  const typed = amount.trim() !== '' && !Number.isNaN(parsedAmount);
  const short = typed && heldNow != null && parsedAmount > heldNow;
  const busy = isTipping || funding || preparing;
  const face = (size: string) => <TipFace name={creatorName} address={creatorAddress} avatarUrl={recipientAvatar} className={size} />;

  const heading = (
    <BadgedName lookupId={creatorAddress || creatorName} username={creatorName} className="text-white">
      {t('tip.toCreator', 'Tip {{name}}', { name: recipient })}
    </BadgedName>
  );
  const canWatchAd = open && !!walletAddress && !!resolvedTokenId && !commentId && !busy && !recipientPrivate && !privacyChecking
    && creatorAddress?.toLowerCase() !== walletAddress.toLowerCase();

  return (
    <>
    <Drawer open={open} onOpenChange={busy ? undefined : onOpenChange}>
      <DrawerContent
        column
        hideClose
        glass
        /* `scrollable`, never `overflow-y-auto` on the content itself: vaul
           ships `[data-vaul-drawer]{touch-action:none}` on exactly this
           element, so a scroller put here is untouchable on a phone — the
           sheet clipped at 85dvh with the pay button below the cut and no way
           to reach it. A mouse wheel ignores touch-action, which is why it
           only ever broke on mobile. */
        scrollable
        data-tip-sheet
        overlayClassName={aboveMoment ? "z-[2147482009]" : undefined}
        className={aboveMoment ? "max-h-[85dvh] z-[2147482010]" : "max-h-[85dvh]"}
      >
        <div className="mx-auto w-full max-w-[520px] px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {sent ? (
            <>
              <DrawerTitle className="sr-only">{t('tip.toCreator', 'Tip {{name}}', { name: recipient })}</DrawerTitle>
              <TipSent
                face={face('h-16 w-16 text-2xl')}
                title={`${sent.amount.toLocaleString()} ${sent.unit}`}
                line={t('tip.sentTo', 'Sent to {{name}}', { name: recipient })}
                again={{ label: t('tip.again', 'Send again'), onClick: () => { setSent(null); setStage('pick'); } }}
                done={{ label: t('common.done', 'Done'), onClick: () => onOpenChange(false) }}
              />
            </>
          ) : (
            <TipFlow
              stage={stage}
              onStage={setStage}
              face={face}
              heading={heading}
              line={heldNow != null
                ? t('tip.youHave', 'You have {{amount}} {{unit}}', { amount: (directToken ? heldNow : Math.floor(heldNow)).toLocaleString(undefined, { maximumFractionDigits: 2 }), unit: unitWord })
                : appTokens && !directToken && appQuery.isEnabled && appQuery.isError && !appQuery.isFetching
                  ? <button type="button" onClick={() => void appQuery.refetch()}>{t('staking.retryBalance', 'Retry loading balances')}</button>
                  : undefined}
              busy={busy}
              notice={recipientPrivate ? (
                <div className="rounded-xl bg-white/[0.06] px-3 py-3 text-sm text-zinc-300 ring-1 ring-inset ring-white/10">
                  {t(
                    'tip.privateBalanceNotice',
                    'This account has private balance mode on, so Riftn cannot send tokens or tips to it.',
                  )}
                </div>
              ) : undefined}
              gifts={gifts ? {
                tiers: directToken ? GIFT_LADDER.filter(tier => tier.key !== 'applesauce') : GIFT_LADDER,
                onPickTier: tier => setApple(tier.key === 'applesauce'),
                nameOf: (tier) => t(tier.labelKey, tier.name),
                amountOf: (tier) => (directToken ? Math.max(MIN_DIRECT_TIP, Math.round(tier.min * DHB_PRELISTING_USD * 100) / 100) : tier.min),
                tierOf: (value) => pickedTier(directToken ? Math.round(value / DHB_PRELISTING_USD) : value, apple && !directToken),
                priceOf: directToken ? (tier) => `${(Math.round(tier.min * DHB_PRELISTING_USD * 100) / 100).toLocaleString()} ${directToken.symbol}` : undefined,
                plays: (tier) => liveGift
                  ? t('liveGift.plays', 'Plays {{tier}} on the stream', { tier: t(tier.labelKey, tier.name) })
                  : t('tip.sendsGift', 'Sends {{tier}}', { tier: t(tier.labelKey, tier.name) }),
              } : undefined}
              amounts={directToken ? DIRECT_LADDER : QUICK_AMOUNTS}
              amount={amount}
              onAmount={value => { setApple(false); setAmount(value); }}
              parsed={parsedAmount}
              min={directToken ? MIN_DIRECT_TIP : MIN_TIP_DHB}
              short={short}
              unitIcon={directToken ? directLogo : dehubCoin}
              unitWord={unitWord}
              max={(directToken ? (directBalance ?? 0) >= MIN_DIRECT_TIP : dhbBalance != null && dhbBalance >= MIN_TIP_DHB)
                ? { label: t('tip.maxChip', 'Max'), onPick: handleAll }
                : undefined}
              note={canMessage && !recipientPrivate ? {
                id: 'tip-message',
                value: message,
                onChange: setMessage,
                placeholder: t('tip.addNote', 'Add a note'),
                isPrivate: messagePrivate,
                onTogglePrivate: () => setMessagePrivate(v => !v),
                privateLabel: t('tip.messagePrivate', 'Only {{name}}', { name: recipient }),
                publicLabel: t('tip.messagePublic', 'Public'),
                maxLength: TIP_MESSAGE_MAX_LENGTH + 20,
                tooLong: messageTooLong,
                // On a live the line is read out to the room, so it can be said instead. Tokens only.
                voice: liveGift && appTokens && !directToken && !messagePrivate
                  ? { clip: giftVoice, onClip: setGiftVoice, maxSeconds: TIP_VOICE_SECONDS }
                  : undefined,
                trailing: message.length >= TIP_MESSAGE_MAX_LENGTH - 40 ? (
                  <span className={`text-xs tabular-nums ${messageTooLong ? 'text-red-400' : 'text-white/45'}`}>
                    {message.length}/{TIP_MESSAGE_MAX_LENGTH}
                  </span>
                ) : null,
              } : undefined}
              pay={{
                busyLabel: t('tip.sending', 'Sending…'),
                disabled: privacyChecking || recipientPrivate || !isValidAmount || (canMessage && messageTooLong),
                onClick: handleSendTip,
                label: isValidAmount
                  ? t('tip.payAmount', 'Send {{amount}} {{unit}}', { amount: parsedAmount.toLocaleString(), unit: unitWord })
                  : t('tip.send', 'Send'),
              }}
              /* The other coins, kept quiet under the button that pays in Tokens. */
              payWith={open && walletAddress && !recipientPrivate ? (
                <Suspense fallback={null}>
                  <TipPayWith quiet amountDhb={0} value={payWith} onChange={changePayWith} direct recipientName={creatorName} tokenBalance={appTokens ? appBalance : undefined} />
                </Suspense>
              ) : undefined}
              links={appTokens && walletAddress && !recipientPrivate
                ? [{ key: 'buy', label: t('badgeShowcase.buyTokens', 'Buy tokens'), stage: 'buy' }]
                : undefined}
              extra={canWatchAd ? (
                <Suspense fallback={null}><CreatorSupportAd quiet key={resolvedTokenId} postId={resolvedTokenId!} walletAddress={walletAddress!} /></Suspense>
              ) : undefined}
              buyWhenShort={!directToken}
              panels={appTokens && walletAddress ? {
                buy: {
                  title: t('badgeShowcase.buyTokens', 'Buy tokens'),
                  body: ({ done }) => (
                    <Suspense fallback={<TipPanelLoading />}>
                      <LiveGiftBuyPanel
                        inFlow
                        open={open && stage === 'buy'}
                        onClose={done}
                        onFunded={() => { void queryClient.invalidateQueries({ queryKey: [APP_TOKENS_QUERY_KEY] }); done(); }}
                        returnTo={gifts ? 'gift' : t('tip.title', 'Tip')}
                      />
                    </Suspense>
                  ),
                },
              } : undefined}
            />
          )}
        </div>
      </DrawerContent>
    </Drawer>
    </>
  );
}
