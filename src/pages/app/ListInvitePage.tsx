/**
 * Where a list's invite link opens: who asks, what joining means, and the
 * choice. The same link lets you leave again.
 */
import type { ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Check from '@/components/ui/cut-icons/check';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { LoadFailed } from '@/components/app/LoadFailed';
import { PageBody, PageEmpty, PageIsland, PageRowsLoading, PageSection, KitButton } from '@/components/app/page-kit/PageKit';
import { ListTile } from '@/components/app/profile/ListManageSheets';
import { SEOHead } from '@/components/SEOHead';
import { useAuth } from '@/contexts/AuthContext';
import { answerListInvite, getListInvite, type ListInvitePage as Invite } from '@/lib/api/dehub/list-invites';
import { errorLine } from '@/lib/error-line';
import { sanitiseListLooks } from '@/lib/follow-group-looks';
import { buildAvatarUrl, deviceWidth, storageImage } from '@/lib/media-url';
import { personHandle, personName } from '@/lib/person-name';
import { personPath } from '@/lib/profile-path';

const isGone = (error: unknown) => /no longer open/i.test((error as Error | null)?.message ?? '');

export default function ListInvitePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { token = '' } = useParams<{ token: string }>();
  const { walletAddress, isAuthenticated, isLoading: signingIn, openLoginModal } = useAuth();
  const key = ['list-invite', token, walletAddress?.toLowerCase()];
  const invite = useQuery({ queryKey: key, queryFn: () => getListInvite(token), enabled: !signingIn, retry: (n, error) => n < 1 && !isGone(error) });
  const answer = useMutation({
    mutationFn: (yes: boolean) => answerListInvite(token, yes),
    onSuccess: ({ joined }) => {
      queryClient.setQueryData<Invite>(key, page => page && { ...page, joined });
      if (!joined) toast.success(t('network.invite.left'));
    },
    onError: (error) => { toast.error(errorLine(error)); if (isGone(error)) void invite.refetch(); },
  });

  const page = invite.data;
  const name = personName(page?.owner);
  const title = page ? t('network.invite.asks', { name }) : t('network.invite.pageTitle');
  const frame = (children: ReactNode) => (
    <div className="mx-auto max-w-2xl pb-6">
      <SEOHead title={page ? `${title}: ${page.title}` : title} description={t('network.invite.hint')} noindex />
      <PageIsland back backFallback="/app" icon="accounts" title={t('network.invite.pageTitle')} />
      <PageBody>{children}</PageBody>
    </div>
  );

  if (!page || (page.closed && !page.joined)) {
    if (page || isGone(invite.error)) {
      return frame(<PageEmpty icon="accounts" title={t('network.invite.gone')} body={t('network.invite.goneHint')} />);
    }
    if (invite.isError) return frame(<LoadFailed icon="accounts" size="section" onRetry={() => void invite.refetch()} busy={invite.isFetching} />);
    return frame(<PageRowsLoading rows={3} />);
  }

  // Colour, icon and cover come from someone else: only the known ones are drawn.
  const look = sanitiseListLooks({ list: page })['list'];
  const avatar = buildAvatarUrl(page.owner.address, page.owner.avatarImageUrl, deviceWidth(56));
  return frame(
    <PageSection as="div" flush data-list-invite-page className="overflow-hidden">
      {look?.cover && <img src={storageImage(look.cover, 960)} alt="" className="h-28 w-full object-cover" />}
      <div className="flex flex-col gap-4 p-4">
        <button type="button" onClick={() => navigate(personPath(page.owner) ?? '/app')} className="flex items-center gap-3 text-left">
          <Avatar className="h-12 w-12 shrink-0">
            {avatar ? <AvatarImage src={avatar} alt="" /> : null}
            <AvatarFallback className="bg-zinc-800 text-white">{(name || '?')[0].toUpperCase()}</AvatarFallback>
          </Avatar>
          <span className="min-w-0">
            <span className="block text-[14px] leading-5 text-white">{title}</span>
            <span className="block truncate text-[13px] leading-5 text-zinc-400">{personHandle(page.owner)}</span>
          </span>
        </button>
        <div className="flex items-center gap-3">
          <ListTile id="invite" look={look && { ...look, cover: undefined }} />
          <h1 className="min-w-0 break-words text-[20px] font-semibold leading-7 text-white">{page.title}</h1>
        </div>
        <ul className="flex flex-col gap-2 text-[14px] leading-5 text-zinc-300">
          {['means1', 'means2', 'means3'].map(line => (
            <li key={line} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-white" /><span>{t(`network.invite.${line}`, { name })}</span></li>
          ))}
        </ul>
        {page.mine ? (
          <KitButton onClick={() => navigate('/app/friends?tab=lists')}>{t('network.invite.own')}</KitButton>
        ) : page.joined ? (
          <div className="flex items-center gap-3">
            <p role="status" className="min-w-0 flex-1 text-[14px] font-semibold text-white">{t('network.invite.on')}</p>
            <KitButton variant="quiet" disabled={answer.isPending} onClick={() => answer.mutate(false)}>{t('network.invite.leave')}</KitButton>
          </div>
        ) : (
          <Button loading={answer.isPending} onClick={() => (isAuthenticated ? answer.mutate(true) : openLoginModal())} className="h-[42px] w-full text-[14px]">
            {isAuthenticated ? t('network.invite.join') : t('communities.invite.connect')}
          </Button>
        )}
      </div>
    </PageSection>,
  );
}
