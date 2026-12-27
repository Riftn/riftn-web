import { useContext, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AuthContext } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { SettingInfo } from '@/components/app/settings/SettingInfo';
import { UserAvatar } from '@/components/app/UserAvatar';
import { PERMISSIONS, TOKEN_LIMITS } from '@/lib/account-connector';
import { formatCount } from '@/lib/format-count';
import { hasPersonName, personHandle, personName } from '@/lib/person-name';

/** One switch for each thing an app may do. */
export function PermissionSwitches({ offered, on, onChange, disabled }: { offered: string[]; on: string[]; onChange: (next: string[]) => void; disabled?: boolean }) {
  const { t } = useTranslation();
  return (
    <ul className="divide-y divide-white/10 border-y border-white/10">
      {PERMISSIONS.filter(({ scope }) => offered.includes(scope)).map(({ scope, key, title }) => (
        <li key={scope}>
          <label className="flex min-h-12 cursor-pointer items-center gap-3 py-2">
            <span className="min-w-0 flex-1 text-sm font-medium">{t(`accountConnect.can${key}`, { defaultValue: title })}</span>
            <Switch checked={on.includes(scope)} disabled={disabled} onCheckedChange={checked => onChange(checked ? [...on, scope] : on.filter(item => item !== scope))} />
          </label>
        </li>
      ))}
    </ul>
  );
}

/** The name of the limit, with what happens above it behind the "i": this one is about money. */
export function TokenLimitTitle({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const title = t('accountConnect.limitTitle', { defaultValue: 'Daily Token limit' });
  return <div className="mb-2 flex items-center gap-1.5"><h2 className="text-sm font-semibold">{title}</h2><SettingInfo label={title}>{children}</SettingInfo></div>;
}

/** How much an app may spend in a day before Riftn asks. */
export function TokenLimit({ value, limits = TOKEN_LIMITS, onChange, disabled, label }: { value: number; limits?: number[]; onChange: (tokens: number) => void; disabled?: boolean; label?: string }) {
  const { t, i18n } = useTranslation();
  const dollars = (tokens: number) => new Intl.NumberFormat(i18n.language.replace('_', '-'), { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(tokens / 1000);
  return (
    <Select value={String(value)} disabled={disabled} onValueChange={next => onChange(Number(next))}>
      <SelectTrigger className="h-11 rounded-xl border-white/15 bg-white/[0.04] text-sm text-white" aria-label={label ?? t('accountConnect.limitTitle', { defaultValue: 'Daily Token limit' })}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {limits.map(tokens => (
          <SelectItem key={tokens} value={String(tokens)} className="min-h-10">
            {tokens === 0
              ? t('accountConnect.limitAsk', { defaultValue: 'Ask me every time' })
              : t('accountConnect.limitUpTo', { defaultValue: 'Up to {{tokens}} Tokens a day ({{dollars}})', tokens: formatCount(tokens), dollars: dollars(tokens) })}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** The account an app is about to use. Shows a name, never a wallet address. */
export function SignedInAs({ children }: { children?: ReactNode }) {
  const { t } = useTranslation();
  const user = useContext(AuthContext)?.user;
  const name = hasPersonName(user) ? personName(user) : t('accountConnect.yourAccount', { defaultValue: 'Your Riftn account' });
  return (
    <div className="flex items-center gap-3">
      <UserAvatar name={name} handle="" avatarUrl={user?.avatarImageUrl || user?.avatarUrl} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{name}</p>
        {personHandle(user) && <p className="truncate text-[13px] text-white/70">{personHandle(user)}</p>}
      </div>
      {children}
    </div>
  );
}

/** Signing in from here comes back to this exact screen. */
export function SignInButton({ children }: { children?: ReactNode }) {
  const { t } = useTranslation();
  const auth = useContext(AuthContext);
  return (
    <Button className="min-h-11" onClick={() => auth?.openLoginModal({ path: `${window.location.pathname}${window.location.search}` })}>
      {children ?? t('accountConnect.signIn', { defaultValue: 'Sign in to Riftn' })}
    </Button>
  );
}
