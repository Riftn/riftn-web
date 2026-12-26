/**
 * A pay-to-unlock photo or video in a DM.
 *
 * The other person sees the server's blurred preview with the price and an
 * Unlock button. The price is in dollars; the button shows what that is in
 * DHB right now (the server's live figure), and that is what gets paid.
 * Paying is an ordinary chat tip to the sender; the server
 * checks it and hands back a signed URL to the real file. The sender sees
 * their own photo with its price and whether it has been unlocked yet.
 *
 * The real file only ever comes from GET /dm/locked/:id, never from the
 * message itself, so nothing here can show it to someone who has not paid.
 */
import { downloadMedia } from '@/lib/download-media';
import { saveWithCare } from '@/lib/file-safety';
import { useContext, useEffect, useState } from 'react';
import { askSignIn } from '@/lib/ask-sign-in';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Lock, LockOpen, Check, Play, FileText, Download } from 'lucide-react';
import { formatAttachmentSize } from '@/lib/attachments';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { AuthContext } from '@/contexts/AuthContext';
import {
  getLockedMedia,
  getMediaUrl,
  unlockLockedMedia,
  type DmLockStatus,
  type DmMessage,
} from '@/lib/api/dehub';
import { onDmMediaUnlocked } from '@/lib/api/dehub/dm-socket';
import { getERC20Balance } from '@/lib/contracts/aa-utils';
import { getChainConfig, BASE_CHAIN_ID, BNB_CHAIN_ID } from '@/lib/contracts/dhb-token';
import { useChatTokenPay } from '@/hooks/use-chat-token-pay';
import { settleChatPayment } from '@/lib/chat-token-pay';
import { sendTip } from '@/lib/contracts/stream-controller';
import { toastTxError } from '@/lib/tx-error-toast';
import type { ChainId } from '@/components/app/ChainSelector';
import { formatLockDhb, formatLockUsd, lockDhbForUsd, lockUsdOf } from '@/lib/dm-lock-price';
import { useIsMobile } from '@/hooks/use-mobile';
import { UnlockConfirmSheet, type UnlockPhase } from '@/components/app/unlock/UnlockConfirmSheet';
import { UnlockReveal } from '@/components/app/unlock/UnlockReveal';
import { nextUnlockRevealKind, type UnlockRevealKind } from '@/components/app/unlock/unlock-reveal-kind';

/** Warm the real file while the tick shows, so the reveal opens onto a loaded picture. */
function preloadImage(url: string | undefined, maxMs = 2500): Promise<void> {
  if (!url || typeof Image === 'undefined') return Promise.resolve();
  return new Promise(resolve => {
    const img = new Image();
    const done = () => resolve();
    img.onload = done; img.onerror = done;
    setTimeout(done, maxMs);
    img.src = url;
  });
}
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

export const lockedMediaKey = (messageId: string) => ['dm-locked', messageId] as const;

const formatPrice = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 });

/** Base first, BNB if Base can't cover it, null if neither can. */
async function pickChain(address: string, price: number): Promise<ChainId | null> {
  const [base, bnb] = await Promise.all([
    getERC20Balance(getChainConfig(BASE_CHAIN_ID).dhbToken, address, BASE_CHAIN_ID).catch(() => null),
    getERC20Balance(getChainConfig(BNB_CHAIN_ID).dhbToken, address, BNB_CHAIN_ID).catch(() => null),
  ]);
  const has = (v: unknown) => v !== null && v !== undefined && Number(v) / 1e18 >= price;
  if (has(base)) return BASE_CHAIN_ID as ChainId;
  if (has(bnb)) return BNB_CHAIN_ID as ChainId;
  return null;
}

type UnlockResult = Awaited<ReturnType<typeof unlockLockedMedia>>;

/** A paid lock the server turned down can't open with that payment. */
const wasRefused = (err: unknown) => {
  const status = Number((err as { httpStatus?: number } | null)?.httpStatus);
  return (status >= 400 && status < 500) || (err as Error | null)?.name === 'PaymentRequiredError';
};

interface LockedMediaBubbleProps {
  message: DmMessage;
  onOpenImage?: (url: string) => void;
}

export function LockedMediaBubble({ message, onOpenImage }: LockedMediaBubbleProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const auth = useContext(AuthContext);
  const lock = message.lock!;
  const mine = message.author === 'me';
  const isTemp = message._id.startsWith('temp-');
  const [paying, setPaying] = useState(false);
  const inApp = useChatTokenPay();
  // Phones confirm in a sheet and finish with a reveal on the photo; desktop pays on the tap as before.
  const isMobile = useIsMobile();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [phase, setPhase] = useState<UnlockPhase>('idle');
  const [revealKind, setRevealKind] = useState<UnlockRevealKind | null>(null);

  const { data: status } = useQuery<DmLockStatus>({
    queryKey: lockedMediaKey(message._id),
    queryFn: () => getLockedMedia(message._id),
    enabled: !isTemp && lock.ready !== false,
    staleTime: 30 * 60_000,
    // While a payment is confirming, look again every few seconds.
    refetchInterval: q => (q.state.data?.pendingTxHash ? 4000 : false),
  });

  const failed = (err: unknown, id?: string) => {
    const title = t('dmPaidLock.lockedPayFailed', 'Could not unlock');
    // The server's own words ("Not enough tokens") are already plain; only a wallet error needs reading.
    if (inApp.enabled) toast.error((err instanceof Error && err.message) || title, { id });
    else toastTxError(err, title, id ? { id } : undefined);
  };

  const signedIn = !!auth?.walletAddress;
  useEffect(() => (!signedIn ? undefined : onDmMediaUnlocked(data => {
    if (data.messageId !== message._id) return;
    void queryClient.invalidateQueries({ queryKey: lockedMediaKey(message._id) });
    if (mine) toast.success(t('dmPaidLock.lockedUnlockedByThem', { defaultValue: 'Your locked {{kind}} was unlocked: +{{amount}} tokens', kind: lock.kind === 'video' ? 'video' : lock.kind === 'file' ? 'file' : 'photo', amount: formatPrice(data.amount) }));
  })), [signedIn, message._id, mine, lock.kind, queryClient, t]);

  const view = status?.lock ?? lock;
  const realUrl = view.mediaUrl || (mine ? lock.mediaUrl : undefined);
  const pending = !!status?.pendingTxHash || paying;
  const previewUrl = getMediaUrl(view.previewUrl || message.mediaUrls?.[0]?.url || '') || undefined;
  const usd = lockUsdOf(view);
  // The server prices every read at the live rate; the socket copy is only a quote.
  const dhbNow = status?.lock?.price ?? lockDhbForUsd(usd);
  const kindWord = lock.kind === 'video' ? t('dmPaidLock.lockedVideo', 'video') : t('dmPaidLock.lockedPhoto', 'photo');

  /** Pay from the in-app balance and open it. A retry after a dropped connection never pays twice. */
  const payFromBalance = async (payTo: string, onPaid?: () => void): Promise<UnlockResult> => {
    const ref = `lock:${message._id}`;
    const receipt = await inApp.pay({ ref, to: payTo, amount: dhbNow });
    onPaid?.();
    try {
      const res = await unlockLockedMedia(message._id, receipt);
      settleChatPayment(ref);
      return res;
    } catch (err) {
      if (wasRefused(err)) settleChatPayment(ref);
      throw err;
    }
  };

  /** Pay from the wallet, waiting for the payment to confirm. Null when no chain holds enough. */
  const payFromWallet = async (me: string, payTo: string, onPaid?: () => void): Promise<UnlockResult | null> => {
    const chainId = await pickChain(me, dhbNow);
    if (!chainId) return null;
    const tip = await sendTip({ tokenId: 0, amount: dhbNow, to: payTo, chainId, skipBalanceCheck: true });
    onPaid?.();
    const res = await unlockLockedMedia(message._id, tip.hash);
    if (res.status !== 'pending') return res;
    await tip.confirmed?.catch(() => null);
    return unlockLockedMedia(message._id, tip.hash).catch(() => res);
  };

  // Phone flow: Pay in the sheet → Paying → Confirming → tick → sheet closes → reveal on the photo.
  const handleSheetPay = async () => {
    if (paying || !status?.payTo) return;
    const me = auth?.walletAddress;
    if (!me) {
      askSignIn();
      return;
    }
    setPaying(true);
    setPhase('paying');
    try {
      const confirming = () => setPhase('confirming');
      const res = inApp.enabled
        ? await payFromBalance(status.payTo, confirming)
        : await payFromWallet(me, status.payTo, confirming);
      if (!res) {
        toast.error(t('dmPaidLock.lockedNotEnoughUsd', { defaultValue: 'You need {{dhb}} ({{price}}) on Base or BNB to unlock this.', dhb: formatLockDhb(dhbNow), price: formatLockUsd(usd) }));
        setPhase('idle');
        return;
      }
      // Paid either way: whenever the real file arrives, it opens with a reveal.
      setRevealKind(nextUnlockRevealKind());
      if (res.status === 'unlocked') {
        setPhase('done');
        const realNow = res.lock?.mediaUrl;
        await Promise.all([
          wait(800),
          lock.kind !== 'image' ? Promise.resolve() : preloadImage(realNow ? getMediaUrl(realNow) || realNow : undefined),
        ]);
        setSheetOpen(false);
        await wait(250);
        queryClient.setQueryData(lockedMediaKey(message._id), res);
      } else {
        queryClient.setQueryData(lockedMediaKey(message._id), res);
        setSheetOpen(false);
        toast.message(t('dmPaidLock.lockedStillConfirming', 'Payment sent. It opens as soon as it confirms.'));
      }
    } catch (err) {
      setPhase('idle');
      failed(err);
    } finally {
      setPaying(false);
    }
  };

  const handleUnlock = async () => {
    if (isMobile) {
      if (!pending) { setPhase('idle'); setSheetOpen(true); }
      return;
    }
    if (paying || !status?.payTo) return;
    const me = auth?.walletAddress;
    if (!me) {
      askSignIn();
      return;
    }
    setPaying(true);
    const toastId = `dm-unlock-${message._id}`;
    try {
      toast.loading(t('dmPaidLock.lockedPayingUsd', { defaultValue: 'Paying {{dhb}} ({{price}})…', dhb: formatLockDhb(dhbNow), price: formatLockUsd(usd) }), { id: toastId });
      const confirming = () => toast.loading(t('dmPaidLock.lockedConfirming', 'Confirming payment…'), { id: toastId });
      const res = inApp.enabled
        ? await payFromBalance(status.payTo, confirming)
        : await payFromWallet(me, status.payTo, confirming);
      if (!res) {
        toast.error(t('dmPaidLock.lockedNotEnoughUsd', { defaultValue: 'You need {{dhb}} ({{price}}) on Base or BNB to unlock this.', dhb: formatLockDhb(dhbNow), price: formatLockUsd(usd) }), { id: toastId });
        return;
      }
      queryClient.setQueryData(lockedMediaKey(message._id), res);
      if (res.status === 'unlocked') toast.success(t('dmPaidLock.lockedUnlocked', 'Unlocked'), { id: toastId, duration: 2000 });
      else toast.message(t('dmPaidLock.lockedStillConfirming', 'Payment sent. It opens as soon as it confirms.'), { id: toastId });
    } catch (err) {
      failed(err, toastId);
    } finally {
      setPaying(false);
    }
  };

  const priceLabel = formatLockUsd(usd);
  const senderName = message.sender?.displayName || message.sender?.username || '';

  // ── A locked document: a file card, never a picture ──
  if (lock.kind === 'file') {
    const name = view.fileName || lock.fileName || t('copy.a424e33d9093', 'Locked');
    const bytes = view.fileSize ?? lock.fileSize ?? 0;
    const sold = (view.unlockCount ?? 0) > 0;
    const href = realUrl ? getMediaUrl(realUrl) || realUrl : undefined;
    const meta = [bytes ? formatAttachmentSize(bytes) : '', priceLabel].filter(Boolean).join(' · ');
    return (
      <div data-dm-locked={href ? 'open' : 'closed'} className="w-[260px] max-w-full space-y-2">
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          download={href ? name : undefined}
          onClick={(e) => {
            if (href && mine) return;
            e.preventDefault();
            if (href) saveWithCare({ name, url: href, reportTarget: href, save: () => { void downloadMedia(href, name).catch(() => window.open(href, '_blank', 'noopener,noreferrer')); } });
          }}
          className={cn('flex items-center gap-2.5 rounded-lg bg-black/20 px-3 py-2.5', href && 'hover:bg-black/30')}
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-white/10">
            {href ? <FileText className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium" title={name}>{name}</span>
            <span className="block text-[11px] opacity-70">
              {meta}
              {mine && sold && <> · <Check className="inline h-3 w-3" /> {t('dmPaidLock.lockedUnlockedTag', 'Unlocked')}</>}
            </span>
          </span>
          {href && <Download className="h-4 w-4 shrink-0 opacity-80" />}
        </a>
        {!href && mine && (
          <div className="flex items-center gap-2 px-1 text-xs opacity-70">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            {t('dmPaidLock.lockedUploading', { defaultValue: 'Locking your {{kind}}…', kind: name })}
          </div>
        )}
        {!href && !mine && (
          <div className="flex flex-col items-start gap-1 px-1">
            <button
              type="button"
              onClick={handleUnlock}
              disabled={pending || !status}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border border-current/30 bg-black/30 px-4 py-1.5 text-sm font-semibold transition-transform hover:bg-black/40 active:scale-95',
                (pending || !status) && 'opacity-80',
              )}
            >
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <LockOpen className="h-4 w-4" />}
              {pending
                ? t('dmPaidLock.lockedConfirming', 'Confirming payment…')
                : t('dmPaidLock.lockedUnlockFor', { defaultValue: 'Unlock for {{price}}', price: priceLabel })}
            </button>
            {!pending && (
              <span className="text-[11px] opacity-70">
                {t('dmPaidLock.lockedDhbNow', { defaultValue: '{{dhb}} at today’s price', dhb: formatLockDhb(dhbNow) })}
              </span>
            )}
          </div>
        )}
        {isMobile && !href && !mine && (
          <UnlockConfirmSheet
            open={sheetOpen}
            onOpenChange={setSheetOpen}
            title={name}
            who={senderName ? t('dmPaidLock.sheetFrom', { defaultValue: 'From {{name}}', name: senderName }) : t('dmPaidLock.sheetFromThem', 'From this chat')}
            sub={senderName ? t('dmPaidLock.sheetAllTo', { defaultValue: 'All of it goes to {{name}}', name: senderName }) : t('dmPaidLock.sheetAllToThem', 'All of it goes to them')}
            previewUrl={undefined}
            priceLabel={priceLabel}
            dhbLabel={`≈ ${formatLockDhb(dhbNow)}`}
            phase={phase}
            doneLabel={t('settings.download', 'Download')}
            onPay={handleSheetPay}
          />
        )}
      </div>
    );
  }

  // ── Sender, or someone who has paid: the real thing ──
  if (realUrl) {
    const src = getMediaUrl(realUrl) || realUrl;
    return (
      <div data-dm-locked="open" className={cn('relative inline-block max-w-full', revealKind && 'overflow-hidden rounded-lg')}>
        {lock.kind === 'video' ? (
          <video src={src} controls playsInline preload="metadata" className="max-w-full max-h-64 rounded-lg bg-black" />
        ) : (
          <img
            src={src}
            alt={t('dmPaidLock.lockedAlt', 'Locked photo')}
            className="max-w-full max-h-64 rounded-lg object-cover cursor-zoom-in"
            onClick={() => onOpenImage?.(src)}
          />
        )}
        <span data-on-media className="pointer-events-none absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
          {mine ? <Lock className="h-3 w-3" /> : <LockOpen className="h-3 w-3" />}
          {priceLabel}
          {mine && (view.unlockCount ?? 0) > 0 && (
            <>
              <span className="opacity-60">·</span>
              <Check className="h-3 w-3" />
              {t('dmPaidLock.lockedUnlockedTag', 'Unlocked')}
            </>
          )}
        </span>
        {revealKind && !mine && (
          <UnlockReveal
            kind={revealKind}
            cover={previewUrl ? <img src={previewUrl} alt="" className="scale-110" /> : <div className="bg-zinc-900" />}
            onDone={() => setRevealKind(null)}
          />
        )}
        {mine && !(view.unlockCount ?? 0) && (
          <p className="mt-1 text-[11px] opacity-60">{t('dmPaidLock.lockedNotYet', 'Not unlocked yet')}</p>
        )}
      </div>
    );
  }

  // ── Sender's own upload still processing ──
  if (mine) {
    return (
      <div className="flex items-center gap-2 min-w-[160px] py-4 px-3 rounded-lg bg-black/20">
        <Loader2 className="w-5 h-5 animate-spin opacity-60 flex-shrink-0" />
        <span className="text-sm opacity-70">{t('dmPaidLock.lockedUploading', { defaultValue: 'Locking your {{kind}}…', kind: kindWord })}</span>
      </div>
    );
  }

  // ── Recipient, not paid yet: blur + price + Unlock ──
  return (
    <div data-dm-locked="closed" data-keep-dark data-on-media className="relative text-white w-[240px] max-w-full overflow-hidden rounded-lg bg-zinc-900" style={{ aspectRatio: '4 / 5' }}>
      {previewUrl && <img src={previewUrl} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover" />}
      <div className="absolute inset-0 bg-gradient-to-b from-black/10 via-black/30 to-black/60" />
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 backdrop-blur-md">
          {lock.kind === 'video' ? <Play className="h-5 w-5 fill-current" /> : <Lock className="h-5 w-5" />}
        </span>
        <span className="text-xs font-medium opacity-80">
          {t('dmPaidLock.lockedTitle', { defaultValue: 'Locked {{kind}}', kind: kindWord })}
        </span>
        <button
          type="button"
          data-keep-white
          onClick={handleUnlock}
          disabled={pending || !status}
          className={cn(
            'mt-1 inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-black/55 px-4 py-2 text-sm font-semibold text-white shadow-lg backdrop-blur-md transition-transform hover:bg-black/70 active:scale-95',
            (pending || !status) && 'opacity-80',
          )}
        >
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <LockOpen className="h-4 w-4" />}
          {pending
            ? t('dmPaidLock.lockedConfirming', 'Confirming payment…')
            : t('dmPaidLock.lockedUnlockFor', { defaultValue: 'Unlock for {{price}}', price: priceLabel })}
        </button>
        {!pending && (
          <span data-lock-dhb className="text-[11px] font-medium opacity-75">
            {t('dmPaidLock.lockedDhbNow', { defaultValue: '{{dhb}} at today’s price', dhb: formatLockDhb(dhbNow) })}
          </span>
        )}
      </div>
      {isMobile && (
        <UnlockConfirmSheet
          open={sheetOpen}
          onOpenChange={setSheetOpen}
          title={lock.kind === 'video' ? t('dmPaidLock.sheetTitleVideo', 'Unlock video') : t('dmPaidLock.sheetTitlePhoto', 'Unlock photo')}
          who={senderName ? t('dmPaidLock.sheetFrom', { defaultValue: 'From {{name}}', name: senderName }) : t('dmPaidLock.sheetFromThem', 'From this chat')}
          sub={senderName ? t('dmPaidLock.sheetAllTo', { defaultValue: 'All of it goes to {{name}}', name: senderName }) : t('dmPaidLock.sheetAllToThem', 'All of it goes to them')}
          previewUrl={previewUrl}
          priceLabel={priceLabel}
          dhbLabel={`≈ ${formatLockDhb(dhbNow)}`}
          phase={phase}
          doneLabel={lock.kind === 'video' ? t('dmPaidLock.sheetOpeningVideo', 'Opening your video…') : t('dmPaidLock.sheetOpeningPhoto', 'Opening your photo…')}
          onPay={handleSheetPay}
        />
      )}
    </div>
  );
}

export default LockedMediaBubble;
