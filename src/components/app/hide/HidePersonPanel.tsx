import { CircleDashed } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import ImageIcon from '@/components/ui/cut-icons/images';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Switch } from '@/components/ui/switch';
import { BadgedName } from '@/components/app/BadgedName';
import { LoadFailed } from '@/components/app/LoadFailed';
import { useDeHubProfile } from '@/hooks/use-dehub-profile';
import { usePersonView } from '@/hooks/use-person-view';
import type { PersonView } from '@/lib/api/dehub/person-view';
import { personName } from '@/lib/person-name';
import { useAuth } from '@/contexts/AuthContext';

/** One person and four switches: what you see of them, and what they see of you. */
export function HidePersonPanel({ address: who, name: known, onChange }: { address: string; name?: string | null; onChange?: (change: Partial<PersonView>) => void }) {
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  const { data: profile, isLoadingError: unknown, refetch } = useDeHubProfile({ userId: who, address: walletAddress || undefined });
  // Some menus only know the handle.
  const address = /^0x[0-9a-f]{40}$/i.test(who) ? who : profile?.walletAddress ?? '';
  const { view, failed, retry, change, saving } = usePersonView(address, onChange);
  const name = profile ? personName(profile) : known || '';
  const handle = profile?.handle?.replace(/^@+/, '');

  const row = (key: keyof PersonView, label: string) => (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 py-1.5 text-[15px] font-medium">
      {key.endsWith('Stories') ? <CircleDashed className="size-5 shrink-0" /> : <ImageIcon className="size-5 shrink-0" />}
      <span className="min-w-0 flex-1">{label}</span>
      <Switch checked={view?.[key] ?? true} disabled={!view || saving} onCheckedChange={(on) => change({ [key]: on })} aria-label={label} />
    </label>
  );

  return (
    <div data-hide-person>
      <div className="flex items-center gap-3 pr-10">
        <Avatar className="size-11 shrink-0">
          <AvatarImage src={profile?.avatarUrl} />
          <AvatarFallback className="bg-zinc-700 text-sm text-white">{name[0]?.toUpperCase() || '?'}</AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <BadgedName address={address} lookupId={address} username={handle} className="text-base font-semibold">{name}</BadgedName>
          <p className="h-5 truncate text-sm opacity-70">{handle ? `@${handle}` : ''}</p>
        </div>
      </div>
      {failed || (!address && unknown) ? <LoadFailed onRetry={address ? retry : () => void refetch()} className="py-6" /> : (
        <>
          <h3 className="mt-5 text-sm opacity-70">{t('hidePerson.youSee', { defaultValue: 'What you see' })}</h3>
          {row('theirStories', t('hidePerson.theirStories', { defaultValue: 'Their stories' }))}
          {row('theirPosts', t('hidePerson.theirPosts', { defaultValue: 'Their posts' }))}
          <h3 className="mt-4 text-sm opacity-70">{t('hidePerson.theySee', { defaultValue: 'What they see' })}</h3>
          {row('myStories', t('hidePerson.myStories', { defaultValue: 'Your stories' }))}
          {row('myPosts', t('hidePerson.myPosts', { defaultValue: 'Your posts' }))}
        </>
      )}
    </div>
  );
}
