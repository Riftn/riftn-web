import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import X from '@/components/ui/cut-icons/close';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { claimInviteCode, hasInviter, type InviteClaimResult } from '@/lib/affiliate';

/** Typed codes are accepted during a member's first 7 days (checked on the server too). */
export const INVITE_CLAIM_WINDOW_MS = 7 * 86400_000;
const HIDDEN_KEY = 'dehub_invite_claim_hidden';

export function inviteClaimOpen(createdAt: string | null | undefined, now = Date.now()): boolean {
  const created = Date.parse(createdAt ?? '');
  return Number.isFinite(created) && now - created < INVITE_CLAIM_WINDOW_MS;
}

function hiddenFor(wallet: string): boolean {
  try { return window.localStorage.getItem(HIDDEN_KEY)?.split(',').includes(wallet) ?? false; } catch { return false; }
}

function hide(wallet: string) {
  try {
    const list = window.localStorage.getItem(HIDDEN_KEY)?.split(',') ?? [];
    window.localStorage.setItem(HIDDEN_KEY, [...list, wallet].slice(-10).join(','));
  } catch { /* hidden for this visit only */ }
}

/**
 * "Got an invite code?" for a new member with no inviter. The automatic link
 * capture misses people who opened the invite in one browser or app and
 * signed up in another, or were signed up by a friend on a different device.
 */
export function InviteCodeClaimCard({ className = '' }: { className?: string }) {
  const { t } = useTranslation();
  const { user, walletAddress, isAuthenticated } = useAuth();
  const wallet = (isAuthenticated ? walletAddress ?? (user as { address?: string | null } | null)?.address ?? null : null)?.toLowerCase() ?? null;
  const createdAt = (user as { createdAt?: string | null } | null)?.createdAt ?? null;
  const [eligible, setEligible] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setEligible(false);
    if (!wallet || !inviteClaimOpen(createdAt) || hiddenFor(wallet)) return;
    let live = true;
    void hasInviter(wallet).then(has => { if (live) setEligible(has === false); });
    return () => { live = false; };
  }, [wallet, createdAt]);

  if (!eligible || !wallet) return null;

  const messages: Record<Exclude<InviteClaimResult, 'ok'>, string> = {
    unknown_code: t('inviteClaim.unknown', { defaultValue: "That code doesn't exist. Check it and try again." }),
    account_too_old: t('inviteClaim.tooOld', { defaultValue: 'Invite codes can only be added in your first 7 days.' }),
    already_referred: t('inviteClaim.already', { defaultValue: 'You already have an inviter.' }),
    own_code: t('inviteClaim.own', { defaultValue: "That's your own code." }),
    failed: t('inviteClaim.failed', { defaultValue: "Couldn't add the code. Try again." }),
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!code.trim() || busy) return;
    setBusy(true);
    setError(null);
    const result = await claimInviteCode(wallet, code).catch(() => 'failed' as const);
    setBusy(false);
    if (result === 'ok') {
      toast.success(t('inviteClaim.done', { defaultValue: 'Done. Your inviter now gets the credit.' }));
      setEligible(false);
      return;
    }
    if (result === 'already_referred' || result === 'account_too_old') {
      toast(messages[result]);
      setEligible(false);
    } else {
      setError(messages[result]);
    }
  };

  return (
    <Card data-kit-section data-invite-claim className={`border-white/10 bg-white/[0.03] backdrop-blur ${className}`}>
      <CardContent data-card-body className="space-y-3 p-4">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-semibold text-white">{t('inviteClaim.title', { defaultValue: 'Got an invite code?' })}</h2>
            <p className="mt-1 text-xs leading-relaxed text-white/60">
              {t('inviteClaim.body', { defaultValue: 'If someone invited you, add their code or link so they get the credit. You can do this in your first 7 days.' })}
            </p>
          </div>
          <button
            type="button"
            aria-label={t('inviteClaim.hide', { defaultValue: 'Hide' })}
            onClick={() => { hide(wallet); setEligible(false); }}
            className="-mr-2 -mt-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white/50 [@media(hover:hover)]:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <form onSubmit={submit} className="flex gap-2">
          <Input
            value={code}
            onChange={event => { setCode(event.target.value); setError(null); }}
            placeholder={t('inviteClaim.placeholder', { defaultValue: 'Code or invite link' })}
            aria-label={t('inviteClaim.placeholder', { defaultValue: 'Code or invite link' })}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            maxLength={200}
            className="h-11 min-w-0 flex-1 rounded-xl bg-white/[0.06]"
          />
          <Button type="submit" disabled={busy || !code.trim()} className="h-11 shrink-0 rounded-xl px-5">
            {t('inviteClaim.add', { defaultValue: 'Add' })}
          </Button>
        </form>
        {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
      </CardContent>
    </Card>
  );
}
