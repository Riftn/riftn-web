import { useEffect, useState } from 'react';
import { Loader2, Phone } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { usePhoneCheck } from '@/components/app/login/usePhoneCheck';
import { toE164Phone } from '@/lib/phone-e164';
import {
  getLoginMethods,
  linkPhone,
  linkTelegram,
  loginMethodsEnabled,
  requestPhoneCode,
  unlinkTelegram,
  type LoginMethods,
} from '@/lib/login-methods';
import { fetchTelegramLoginConfig, startTelegramLogin, TelegramPopupBlockedError } from '@/lib/telegram-login';
import { EmailSignInSettings } from './EmailSignInSettings';
import {
  SettingsRow,
  SETTINGS_CONTROL_CLASS,
  SETTINGS_FIELD_CLASS,
  SETTINGS_INLINE_ACTION_CLASS,
} from './SettingsRow';

const TelegramMark = () => (
  <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden>
    <path d="M21.94 4.6 18.63 20.2c-.25 1.1-.9 1.38-1.83.86l-5.05-3.72-2.44 2.35c-.27.27-.5.5-1.02.5l.36-5.14 9.36-8.46c.4-.36-.09-.56-.63-.2L6.01 13.67l-4.98-1.56c-1.08-.34-1.1-1.08.23-1.6l19.47-7.5c.9-.33 1.69.2 1.4 1.6z" />
  </svg>
);

/**
 * Phone, email and Telegram in one list: link once, sign in with any of them.
 *
 * Phone and Telegram join the login this browser is signed in with. A wallet
 * session has none, so those rows say to add an email and sign in with it.
 */
export function SignInMethods() {
  const { t } = useTranslation();
  const [available, setAvailable] = useState(false);
  const [methods, setMethods] = useState<LoginMethods | null>(null);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [phone, setPhone] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'phone' | 'telegram' | null>(null);
  const phoneCheck = usePhoneCheck(phoneOpen);

  useEffect(() => {
    let alive = true;
    void (async () => {
      if (!(await loginMethodsEnabled())) return;
      const found = await getLoginMethods().catch(() => null);
      if (!alive) return;
      setMethods(found);
      setAvailable(true);
    })();
    return () => { alive = false; };
  }, []);

  const run = async (which: 'phone' | 'telegram', work: () => Promise<void>) => {
    setBusy(which);
    try {
      await work();
    } catch (error) {
      toast.error(error instanceof TelegramPopupBlockedError
        ? t('settings.signInWays.popupBlocked')
        : error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(null);
    }
  };

  const sendCode = () => run('phone', async () => {
    await requestPhoneCode(toE164Phone(phone), await phoneCheck.check());
    setCode('');
    setCodeSent(true);
  });

  const confirmPhone = () => run('phone', async () => {
    setMethods(await linkPhone(toE164Phone(phone), code));
    setPhoneOpen(false);
    setCodeSent(false);
    setPhone('');
    toast.success(t('settings.signInWays.phoneAdded'));
  });

  const addTelegram = () => run('telegram', async () => {
    const config = await fetchTelegramLoginConfig();
    if (!config.enabled || !config.botId) throw new Error(t('toasts.telegram_unavailable'));
    const outcome = await startTelegramLogin(config.botId, undefined, false);
    if (outcome.kind !== 'user') return;
    setMethods(await linkTelegram(outcome.user));
    toast.success(t('settings.signInWays.telegramAdded'));
  });

  const removeTelegram = () => run('telegram', async () => {
    setMethods(await unlinkTelegram());
    toast.success(t('settings.signInWays.telegramRemoved'));
  });

  if (!available) return <EmailSignInSettings />;

  const active = <span className="text-sm font-medium text-emerald-400">{t('settings.signInWays.active')}</span>;
  const spinner = <Loader2 className="size-4 animate-spin" />;
  const phoneReady = /^\+[1-9]\d{6,14}$/.test(toE164Phone(phone));

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <SettingsRow
          icon={<Phone className="size-5" />}
          title={t('settings.signInWays.phone')}
          description={methods?.phone ?? t(methods ? 'settings.signInWays.phoneDesc' : 'settings.signInWays.emailFirst')}
          action={methods?.phone ? active : methods && !phoneOpen ? (
            <Button variant="outline" size="sm" className={SETTINGS_CONTROL_CLASS} onClick={() => setPhoneOpen(true)}>
              {t('settings.signInWays.add')}
            </Button>
          ) : null}
        />
        {phoneOpen && !methods?.phone && (
          <form
            className="flex flex-col gap-2 ps-8 sm:flex-row sm:flex-wrap sm:items-center"
            onSubmit={event => { event.preventDefault(); void (codeSent ? confirmPhone() : sendCode()); }}
          >
            {codeSent ? (
              <Input
                key="code" autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6}
                aria-label={t('loginModal.codeSentTo') + ' ' + phone}
                placeholder="123456" value={code}
                onChange={event => setCode(event.target.value.replace(/\D/g, ''))}
                className={`${SETTINGS_FIELD_CLASS} w-full sm:w-28 sm:text-center`}
              />
            ) : (
              <Input
                key="phone" autoFocus type="tel" autoComplete="tel" aria-label={t('settings.signInWays.phone')}
                placeholder="+1 415 555 2671" value={phone}
                onChange={event => setPhone(event.target.value)}
                className={`${SETTINGS_FIELD_CLASS} w-full sm:w-64`}
              />
            )}
            <div className="flex items-center gap-2">
              <Button
                type="submit" variant="outline" className={SETTINGS_INLINE_ACTION_CLASS}
                disabled={busy !== null || (codeSent ? code.length !== 6 : !phoneReady)}
              >
                {busy === 'phone' ? spinner : t(codeSent ? 'settings.emailSignInConfirm' : 'settings.emailSignInSend')}
              </Button>
              <Button
                type="button" variant="ghost" disabled={busy !== null}
                className="h-10 shrink-0 rounded-xl px-3 text-zinc-400 hover:text-white"
                onClick={() => { setPhoneOpen(false); setCodeSent(false); setCode(''); }}
              >
                {t('settings.cancel')}
              </Button>
            </div>
            {phoneCheck.widget && <div className="w-full">{phoneCheck.widget}</div>}
          </form>
        )}
      </div>

      <EmailSignInSettings />

      <SettingsRow
        icon={<TelegramMark />}
        title="Telegram"
        description={methods?.telegram?.name
          ? `@${methods.telegram.name}`
          : t(methods ? 'settings.signInWays.telegramDesc' : 'settings.signInWays.emailFirst')}
        action={!methods ? null : methods.telegram && !methods.telegram.removable ? active : (
          <Button
            variant="outline" size="sm" disabled={busy !== null} className={SETTINGS_CONTROL_CLASS}
            onClick={methods.telegram ? removeTelegram : addTelegram}
          >
            {busy === 'telegram' ? spinner : t(methods.telegram ? 'settings.emailSignInRemove' : 'settings.signInWays.link')}
          </Button>
        )}
      />

      <p className="text-sm text-zinc-500">{t('settings.signInWays.hint')}</p>
    </div>
  );
}
