import { useTranslation } from 'react-i18next';
import type { Community, CommunityMember } from '@/hooks/use-communities';
import { MEMBER_RIGHTS, resolvePermission } from '@/hooks/use-community-admin';
import { previewAvailable, rightSource, rightsCopy, rosterCopy } from '@/lib/community-rights-reason';

export function MemberRightsPreview({ community, member, canRestrict }: {
  community: Community; member: CommunityMember; canRestrict: boolean;
}) {
  const { i18n } = useTranslation();
  if (!previewAvailable(canRestrict, community.id, member)) return null;
  const copy = rightsCopy(i18n?.language);
  const notice = community.kind === 'channel' && member.role === 'member'
    ? rosterCopy(i18n?.language).channel : copy.note;
  return (
    <details className="rounded-xl border border-white/10 bg-white/[0.04] text-sm">
      <summary className="cursor-pointer p-3 font-medium text-white">{copy.title}</summary>
      <div className="max-h-[36vh] overflow-y-auto px-3 pb-3" tabIndex={0}>
        <p className="mb-2 text-xs text-zinc-400">{notice}</p>
        <dl className="divide-y divide-white/10">
          {MEMBER_RIGHTS.map(right => (
            <div key={right.key} className="flex items-center justify-between gap-3 py-2">
              <dt className="text-zinc-200">{right.label}</dt>
              <dd className="text-end text-sm font-medium text-white">
                {resolvePermission(community, member, right.key) ? copy.yes : copy.no}
                <span className="block text-xs font-normal text-zinc-400">{copy[rightSource(member, right.key)]}</span>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </details>
  );
}
