/** Pay for a file with tokens. One tap pays; the server keys the payment by person and post, so a second tap never pays twice. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { TokenAmount, TokenText, tokenSlot } from '@/components/app/DhbAmount';
import { FilesSheet } from '@/components/app/files/MyFilesParts';
import { APP_TOKENS_QUERY_KEY, useAppTokens } from '@/hooks/use-app-tokens';
import { postFilesApi, type PostFile } from '@/lib/api/dehub/post-files';
import { useSafetyCopy } from '@/lib/safety-copy';
import { FileFace } from './FileFace';

export function BuyFileSheet({ tokenId, file, onClose, onBought }: { tokenId: string; file: PostFile; onClose: () => void; onBought: () => void }) {
  const { t } = useTranslation();
  const tx = useSafetyCopy();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isAuthenticated, openLoginModal } = useAuth();
  const { data: tokens } = useAppTokens();
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState(false);
  const balance = tokens ? Number(tokens.balance) : null;
  const short = refused || (balance !== null && balance < file.price);

  const pay = async () => {
    if (!isAuthenticated) { openLoginModal(); return; }
    if (busy) return;
    setBusy(true);
    try {
      await postFilesApi.buy(tokenId);
      void queryClient.invalidateQueries({ queryKey: [APP_TOKENS_QUERY_KEY] });
      toast.success(t('postFile.bought', { defaultValue: "It's yours. Your download is starting." }));
      onBought();
    } catch (err) {
      const e = err as { httpStatus?: number; name?: string };
      if (e?.httpStatus === 402 || e?.name === 'PaymentRequiredError') setRefused(true);
      else if (e?.httpStatus === 410) toast.error(t('postFile.gone', { defaultValue: 'No longer available' }));
      else if (e?.httpStatus === 423) toast.error(tx('fileBlocked'));
      else if (e?.httpStatus === 425) toast.error(tx('fileStillChecking'));
      // An answer that got lost may still have paid; trying again is safe and says so.
      else toast.error(t('postFile.buyFailed', { defaultValue: "That didn't go through. Try again, you won't be charged twice." }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <FilesSheet
      open
      onOpenChange={(open) => { if (!open && !busy) onClose(); }}
      title={t('postFile.buyTitle', { defaultValue: 'Get this file' })}
      subtitle={t('postFile.buyBody', { defaultValue: 'Pay once, download it from this post any time.' })}
    >
      <div data-buy-file>
        <div className="flex items-center gap-3 py-1">
          <FileFace name={file.name} size={file.size} kind={file.kind} />
        </div>
        {isAuthenticated && balance !== null && (
          <p className="mt-3 flex items-center justify-between text-[13px] text-white/70">
            {t('postFile.balance', { defaultValue: 'Your balance' })}
            <TokenAmount amount={balance.toLocaleString(undefined, { maximumFractionDigits: 2 })} className="tabular-nums" />
          </p>
        )}
        {isAuthenticated && short ? (
          <>
            <p className="mt-3 text-[13px] text-white">{t('postFile.short', { defaultValue: "You don't have enough tokens for this yet." })}</p>
            <button type="button" data-kit-button="primary" onClick={() => navigate('/buy')} className="mt-3 w-full">{t('postComposer.getTokens')}</button>
          </>
        ) : (
          <button type="button" data-kit-button="primary" disabled={busy} aria-busy={busy} onClick={() => void pay()} className="mt-4 w-full">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {isAuthenticated
              ? <TokenText text={t('postFile.buyFor', { defaultValue: 'Buy for {{price}} {{coin}}', price: file.price.toLocaleString(), coin: tokenSlot('DHB') })} />
              : t('postFile.signIn', { defaultValue: 'Sign in to buy' })}
          </button>
        )}
      </div>
    </FilesSheet>
  );
}
