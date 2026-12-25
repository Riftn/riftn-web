import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useAuth } from '@/contexts/AuthContext';
import { getPremiumInsights, type PremiumPerson } from '@/lib/api/dehub/premium';
import { formatCount } from '@/lib/format-count';
import { buildAvatarUrl } from '@/lib/media-url';
import { personName, personUsername } from '@/lib/person-name';
import { profilePath } from '@/lib/profile-path';
import { ProfileFaceLink } from '@/components/app/ProfileFaceLink';

const SUB = 'text-[13px] leading-snug text-zinc-400';

function PersonRow({ person, detail }: { person: PremiumPerson; detail: string }) {
  const name = personName(person);
  const username = personUsername(person);
  const avatar = buildAvatarUrl(person.address, person.avatarImageUrl || undefined);
  return (
    <li className="flex items-center gap-3 border-t border-white/10 py-2.5 first:border-t-0">
      <ProfileFaceLink person={person} name={name}>
        <Avatar className="h-10 w-10 shrink-0">
          {avatar ? <AvatarImage src={avatar} alt="" /> : null}
          <AvatarFallback>{name.slice(0, 1).toUpperCase()}</AvatarFallback>
        </Avatar>
      </ProfileFaceLink>
      <span className="min-w-0 flex-1">
        {username
          ? <Link to={profilePath(username)} className="block truncate text-sm font-semibold text-white">{name}</Link>
          : <span className="block truncate text-sm font-semibold text-white">{name}</span>}
        <span className={`block truncate ${SUB}`}>{detail}</span>
      </span>
    </li>
  );
}

function Panel({ title, sub, children }: { title: string; sub: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-black/60 p-5">
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-semibold text-white">{title}</h2>
        <span className={`shrink-0 whitespace-nowrap ${SUB}`}>{sub}</span>
      </div>
      {children}
    </div>
  );
}

/** Who opened your profile, and the followers who do the most with your posts. */
export default function PremiumInsights() {
  const { t, i18n } = useTranslation();
  const { walletAddress } = useAuth();
  const { data } = useQuery({
    queryKey: ['premium-insights', walletAddress?.toLowerCase()], queryFn: getPremiumInsights, enabled: !!walletAddress, staleTime: 5 * 60_000, retry: 1,
  });
  if (!data) return null;
  const { visitors, engagers } = data;
  const period = t('premiumPlan.lastDays', { defaultValue: 'Last {{days}} days', days: data.period });
  const most = Math.max(1, ...visitors.days.map((d) => d.visitors));

  return (
    <section data-premium-insights className="mx-auto max-w-2xl space-y-3 px-4 pb-8 text-start sm:px-6">
      <Panel title={t('premiumPlan.visitors', 'Profile visitors')} sub={period}>
        <p className="text-3xl font-bold tabular-nums text-white">{formatCount(visitors.total)}</p>
        <div className="mt-3 flex h-20 items-end gap-[3px]" aria-hidden>
          {visitors.days.map((d) => (
            <span key={d.date} title={`${new Date(d.date).toLocaleDateString(i18n.language, { day: 'numeric', month: 'short', timeZone: 'UTC' })}: ${formatCount(d.visitors)}`}
              className="min-w-0 flex-1 rounded-[2px] bg-white" style={{ height: `${Math.max(3, (d.visitors / most) * 100)}%`, opacity: d.visitors ? 0.9 : 0.15 }} />
          ))}
        </div>
        {visitors.people.length > 0 && (
          <ul className="mt-4">
            {visitors.people.map((p) => <PersonRow key={p.address} person={p} detail={new Date(p.lastAt).toLocaleDateString(i18n.language, { day: 'numeric', month: 'short' })} />)}
          </ul>
        )}
        <p className={`mt-3 ${SUB}`}>{t('premiumPlan.visitorsNote', 'Everyone signed in is counted. Names show only for people who allow it in Privacy settings.')}</p>
      </Panel>
      <Panel title={t('premiumPlan.engagers', 'Followers who engage most')} sub={period}>
        {engagers.length ? (
          <ul>
            {engagers.map((p) => (
              <PersonRow key={p.address} person={p} detail={([
                [t('earningsInsights.tips', 'Tips'), p.tips],
                [t('earningsInsights.unlocks', 'Unlocks'), p.unlocks],
                [t('earningsInsights.reposts', 'Reposts'), p.reposts],
                [t('earningsInsights.comments', 'Comments'), p.comments],
                [t('earningsInsights.likes', 'Likes'), p.likes],
              ] as Array<[string, number]>).filter(([, n]) => n > 0).map(([label, n]) => `${label}: ${formatCount(n)}`).join(' · ')} />
            ))}
          </ul>
        ) : <p className={SUB}>{t('premiumPlan.engagersEmpty', 'Followers who like, repost, comment and tip show up here.')}</p>}
      </Panel>
    </section>
  );
}
