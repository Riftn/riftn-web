import { useMemo } from 'react';
import { personMenu } from '@/lib/item-menu';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Crown, Shield } from 'lucide-react';
import User from '@/components/ui/cut-icons/profile';
import type { Community, CommunityMember } from '@/hooks/use-communities';
import { useEvents } from '@/hooks/use-events';
import { useDeHubProfile } from '@/hooks/use-dehub-profile';
import { OnlineDot } from '@/components/app/chat/OnlineDot';
import { profilePath } from '@/lib/profile-path';
import { personName, shortWallet } from '@/lib/person-name';
import { formatCount } from '@/lib/format-count';

/*
 * Desktop side panel of the community page (Club layout): the info card on
 * top, then the next event and the people here. Phones get the same info card
 * at the top of the About tab instead.
 */

const SHOWN_PEOPLE = 6;

function PersonRow({ member }: { member: CommunityMember }) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { data: profile, isPending } = useDeHubProfile({ userId: member.wallet_address });
  const handle = profile?.handle;
  const title = member.role === 'owner'
    ? t('communities.owner')
    : member.role === 'admin'
    ? (member.custom_title || t('communities.admin', { defaultValue: 'Admin' }))
    : null;
  return (
    <button
      type="button"
      data-community-person
      {...personMenu(handle)} onClick={() => { if (handle) navigate(profilePath(handle.replace('@', ''))); }}
      className="flex w-full items-center gap-3 rounded-[10px] px-2 py-1.5 text-left [@media(hover:hover)]:hover:bg-white/[0.05]"
    >
      <span className="relative shrink-0">
        <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-avatar bg-white/[0.08]">
          {profile?.avatarUrl
            ? <img src={profile.avatarUrl} alt="" className="h-full w-full object-cover" />
            : <User className="h-4 w-4 text-zinc-500" />}
        </span>
        <OnlineDot address={member.wallet_address} className="!absolute -bottom-0.5 -right-0.5" />
      </span>
      <span className="min-w-0 flex-1 truncate text-sm font-semibold text-white">
        {isPending ? <span className="my-[3px] block h-3.5 w-28 rounded theme-skeleton" /> : personName(profile, shortWallet(member.wallet_address))}
      </span>
      {title && (
        <span className="flex shrink-0 items-center gap-1 text-xs text-zinc-400">
          {member.role === 'owner' ? <Crown className="h-3 w-3" /> : <Shield className="h-3 w-3" />}
          {title}
        </span>
      )}
    </button>
  );
}

interface CommunitySidePanelProps {
  community: Community;
  members: CommunityMember[];
  card: React.ReactNode;
  onOpenEvents: () => void;
  onOpenMembers: () => void;
}

export function CommunitySidePanel({ community, members, card, onOpenEvents, onOpenMembers }: CommunitySidePanelProps) {
  const { t, i18n } = useTranslation();
  const { data: events = [] } = useEvents(community.id);
  const next = useMemo(() => {
    const now = Date.now();
    return events
      .filter(e => new Date(e.ends_at ?? e.starts_at).getTime() >= now)
      .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime())[0];
  }, [events]);
  const people = useMemo(() => {
    const order: Record<string, number> = { owner: 0, admin: 1, member: 2 };
    return [...members].sort((a, b) => (order[a.role] ?? 3) - (order[b.role] ?? 3)).slice(0, SHOWN_PEOPLE);
  }, [members]);

  const when = next ? new Date(next.starts_at) : null;
  const month = when?.toLocaleDateString(i18n.language, { month: 'short' });
  const day = when?.getDate();
  const time = when?.toLocaleString(i18n.language, { weekday: 'short', hour: '2-digit', minute: '2-digit' });

  return (
    <aside data-community-side-panel className="flex min-h-0 w-[340px] shrink-0 flex-col overflow-y-auto border-l border-white/[0.08]">
      {card}
      <div className="mx-4 h-px shrink-0 bg-white/[0.08]" />
      {next && when && (
        <>
          <section className="px-4 py-4">
            <div className="text-xs font-bold tracking-wide text-zinc-400">{t('communities.club.nextEvent', { defaultValue: 'Next event' })}</div>
            <button type="button" data-community-next-event onClick={onOpenEvents} className="mt-3 flex w-full items-center gap-3 text-left">
              <span className="flex h-12 w-11 shrink-0 flex-col items-center justify-center rounded-[10px] border border-white/[0.1] bg-white/[0.05]">
                <span className="text-xs font-bold leading-none text-red-400">{month}</span>
                <span className="mt-0.5 text-lg font-extrabold leading-none text-white tabular-nums">{day}</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-white">{next.title}</span>
                <span className="mt-0.5 block truncate text-xs text-zinc-400">
                  {time}
                  {next.going_count > 0 && <> · {t('communities.club.going', { defaultValue: '{{value}} going', value: formatCount(next.going_count) })}</>}
                </span>
              </span>
            </button>
          </section>
          <div className="mx-4 h-px shrink-0 bg-white/[0.08]" />
        </>
      )}
      {people.length > 0 && (
        <section className="px-2 py-4">
          <div className="flex items-center justify-between px-2 pb-2">
            <span className="text-xs font-bold tracking-wide text-zinc-400">{t('communities.club.people', { defaultValue: 'People' })}</span>
            <button type="button" onClick={onOpenMembers} className="text-xs font-semibold text-zinc-400 [@media(hover:hover)]:hover:text-white">
              {t('communities.club.seeAll', { defaultValue: 'See all {{value}}', value: formatCount(community.member_count) })}
            </button>
          </div>
          {people.map(m => <PersonRow key={m.wallet_address} member={m} />)}
        </section>
      )}
    </aside>
  );
}
