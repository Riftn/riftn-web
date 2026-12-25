/**
 * BannedAccountNotice
 * ===================
 * What a banned account is told. A ban leaves the sign-in and the wallet open
 * and closes everything else, and the API refuses the rest with
 * `403 ACCOUNT_BANNED`.
 *
 * `variant="panel"` sits at the top of the wallet: what is still open, the
 * reason, how to appeal and how to delete the account. `variant="line"` is the
 * one-line form for an input that is still on screen when a ban lands.
 */

import Ban from "@/components/ui/cut-icons/blocked";

import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import { KitButton, PageSection } from '@/components/app/page-kit/PageKit';
import { useBannedAccount } from '@/hooks/use-banned-account';

interface BannedAccountNoticeProps {
  variant?: 'panel' | 'line';
  /** The team has frozen this account's tokens. */
  held?: boolean;
  className?: string;
}

export function BannedAccountNotice({ variant = 'panel', held, className }: BannedAccountNoticeProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { isBanned, bannedReason } = useBannedAccount();

  if (!isBanned) return null;

  if (variant === 'line') {
    return (
      <div
        role="status"
        className={cn(
          'flex items-center gap-2 rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-xs text-amber-200',
          className,
        )}
      >
        <Ban className="h-3.5 w-3.5 shrink-0" aria-hidden />
        <span className="min-w-0">{t('banned.line')}</span>
      </div>
    );
  }

  return (
    <PageSection title={t('banned.title')} className={className}>
      <div role="status" className="space-y-2 text-[14px] leading-snug text-white/80">
        <p>{t('banned.walletOnly')}</p>
        {bannedReason ? <p>{t('banned.reason', { reason: bannedReason })}</p> : null}
        {held ? <p className="font-semibold text-white">{t('banned.held')}</p> : null}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <KitButton onClick={() => navigate('/moderation')}>{t('banned.appeal')}</KitButton>
        <KitButton variant="quiet" onClick={() => navigate('/delete-account')}>{t('banned.deleteAccount')}</KitButton>
      </div>
    </PageSection>
  );
}
