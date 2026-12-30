import { useTranslation as _useCopy } from 'react-i18next';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import {
  SettingsButton,
  SettingsRow,
  SETTINGS_FIELD_CLASS,
} from './SettingsRow';
import {
  syncEmailLinkStatus,
  requestEmailLinkCode,
  confirmEmailLink,
  unlinkEmailLogin,
  type EmailLinkStatusResponse,
} from '@/lib/api/dehub';

/**
 * "Sign-in email" — lets an account that logs in with a wallet attach an
 * email address it can sign in with instead, and take it off again.
 *
 * The backend owns every rule (cooldowns, caps, collisions, which links may
 * be removed); this component only shuttles the handshake and surfaces the
 * server's copy verbatim.
 *
 * The form sits UNDER the row rather than in its action slot: an email field
 * plus a button does not fit beside the label on a phone, and the settings
 * row grid does not wrap.
 */
export function EmailSignInSettings({ onEmail }: { onEmail?: (has: boolean) => void } = {}) {
  const { t: _copy } = _useCopy();
  const { t } = useTranslation();
  const [status, setStatus] = useState<EmailLinkStatusResponse | null>(null);
  const [email, setEmail] = useSurfaceDraft("components/app/settings/EmailSignInSettings.tsx:email", '');
  const [code, setCode] = useState('');
  const [awaitingCode, setAwaitingCode] = useState(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  // Said only once the server has answered: a failed read is not "no email".
  const has = status?.status ? status.linked || !!status.email : null;
  useEffect(() => { if (has !== null) onEmail?.(has); }, [has, onEmail]);

  useEffect(() => {
    let alive = true;
    syncEmailLinkStatus()
      .then((s) => alive && setStatus(s))
      .catch(
        () =>
          alive &&
          setStatus({ status: false, linked: false, email: null, canLink: true, source: null }),
      );
    return () => {
      alive = false;
    };
  }, []);

  const sendCode = async () => {
    if (!email.trim()) return;
    setBusy(true);
    try {
      await requestEmailLinkCode(email.trim());
      setAwaitingCode(true);
      toast.success(t('settings.emailSignInSent', 'Check your inbox for the code'));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    if (!email.trim() || !code.trim()) return;
    setBusy(true);
    try {
      const result = await confirmEmailLink(email.trim(), code.trim(), status?.source === 'phone');
      setAwaitingCode(false);
      setCode('');
      setEmail.complete(email, '');
      setStatus({
        status: true,
        linked: result.linked,
        email: result.email ?? maskLocal(email.trim()),
        canLink: result.linked,
        source: result.linked ? 'wallet-email' : 'other',
      });
      toast.success(t('settings.emailSignInDone', 'You can now sign in with this email'));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await unlinkEmailLogin();
      setStatus({ status: true, linked: false, email: null, canLink: true, source: null });
      setEmail.complete(email, '');
      setCode('');
      setAwaitingCode(false);
      toast.success(
        t('settings.emailSignInRemoved', 'Removed. This email can no longer sign you in'),
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const linked = !!status?.linked;
  // A login this flow did not write (a social signup) already works on other
  // devices and must not be replaced from here — show it, offer nothing.
  const foreignLogin = !!status && !status.linked && status.canLink === false;
  const loading = status === null;

  return (
    <div className="space-y-3">
      <SettingsRow
        icon={<ThemedIcon icon="email" alt="" className="size-5 object-contain" />}
        title={t('settings.emailSignIn', 'Sign-in email')}
        description={
          linked
            ? status?.email
            : foreignLogin
              ? status?.email ?? t('settings.emailSignInExistingUnknown', 'This account already signs in without a wallet.')
              : null
        }
        action={
          linked ? (
            <SettingsButton disabled={busy} onClick={remove}>
              {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : t('settings.emailSignInRemove', 'Remove')}
            </SettingsButton>
          ) : loading ? (
            <Loader2 className="w-4 h-4 animate-spin text-zinc-500" />
          ) : !foreignLogin && !open ? (
            <SettingsButton onClick={() => setOpen(true)}>{t('settings.signInWays.add')}</SettingsButton>
          ) : null
        }
      />

      {open && !linked && !foreignLogin && !loading && (
        <div className="flex items-center gap-2 ps-8">
          {awaitingCode ? (
            <>
              <Input
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="123456"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                className={`${SETTINGS_FIELD_CLASS} min-w-0 flex-1 sm:max-w-28 sm:text-center`}
              />
              <div className="flex items-center gap-2">
                <SettingsButton field
                  disabled={busy || code.length !== 6}
                  onClick={confirm}
                >
                  {busy ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    t('settings.emailSignInConfirm', 'Confirm')
                  )}
                </SettingsButton>
                <Button
                  variant="ghost"
                  disabled={busy}
                  className="h-10 shrink-0 px-3 text-zinc-400 hover:text-white"
                  onClick={() => {
                    setAwaitingCode(false);
                    setCode('');
                  }}
                >
                  {t('settings.cancel', 'Cancel')}
                </Button>
              </div>
            </>
          ) : (
            <>
              <Input
                autoFocus
                type="email"
                autoComplete="email"
                placeholder={_copy("copy.53e6cdc30765", { defaultValue: "you@example.com" })}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={`${SETTINGS_FIELD_CLASS} min-w-0 flex-1 sm:max-w-64`}
              />
              <SettingsButton field
                disabled={busy || !/.+@.+\..+/.test(email)}
                onClick={sendCode}
              >
                {busy ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  t('settings.emailSignInSend', 'Send code')
                )}
              </SettingsButton>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** Local stand-in for the rare case confirm answers without the masked copy. */
function maskLocal(email: string): string {
  const at = email.indexOf('@');
  if (at <= 0) return '***';
  return `${email.slice(0, Math.min(2, at))}***${email.slice(at)}`;
}
