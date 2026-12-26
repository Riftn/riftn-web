import { useTranslation as _useCopy } from 'react-i18next';
/**
 * Community Invite Landing
 * ========================
 * What somebody sees when they open /app/communities/join/:code. The preview
 * RPC is public — it answers for signed-out visitors too — so the page can
 * show the community before asking anyone to sign in.
 */

import type { ReactNode } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Loader2 } from "lucide-react";
import { EntityCover } from '@/components/app/covers/EntityCover';
import Users from "@/components/ui/cut-icons/communities";
import { KitButton, PageBody, PageEmpty, PageIsland, PageSection } from '@/components/app/page-kit/PageKit';
import { Button } from '@/components/ui/button';
import { formatCount } from '@/lib/format-count';
import { SEOHead } from '@/components/SEOHead';
import { useAuth } from '@/contexts/AuthContext';
import { useInvitePreview, useJoinViaInvite } from '@/hooks/use-community-admin';
import { storageImage, deviceWidth } from '@/lib/media-url';
import { DescriptionWithLinks } from '@/components/app/communities/DescriptionWithLinks';

export default function CommunityInvitePage() {
  const { t: _copy } = _useCopy();
  const { code } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const { isAuthenticated, openLoginModal } = useAuth();
  const { t } = useTranslation();

  const { data: preview, isLoading, isError, isFetching, refetch } = useInvitePreview(code);
  const joinMutation = useJoinViaInvite();

  const frame = (children: ReactNode) => (
    <div className="mx-auto max-w-2xl pb-6">
      <PageIsland back backFallback="/app/communities" icon="communities" title={t('communities.title')} />
      <PageBody>{children}</PageBody>
    </div>
  );

  if (isLoading) {
    return frame(
      <PageSection as="div" flush className="overflow-hidden" aria-hidden>
        <div className="h-24 theme-skeleton animate-pulse" />
        <div className="p-3.5 space-y-3">
          <div className="flex items-center gap-3">
            <div className="relative -mt-10 h-14 w-14 rounded-lg theme-skeleton animate-pulse" />
            <div className="flex-1 space-y-2">
              <div className="h-3.5 w-2/5 rounded theme-skeleton animate-pulse" />
              <div className="h-3 w-1/4 rounded theme-skeleton animate-pulse" />
            </div>
          </div>
          <div className="h-10 rounded-[10px] theme-skeleton animate-pulse" />
        </div>
      </PageSection>,
    );
  }

  // The preview RPC answers a bad code with is_valid:false, so a thrown error
  // is always the lookup failing (offline, timeout, server) -- never proof the
  // link is dead. Offer a retry instead of calling the invite invalid.
  if (isError && !preview) {
    return frame(
      <>
        <SEOHead title={_copy("copy.62918f8e0390", { defaultValue: "{{value1}} - Riftn Community", value1: t('common.somethingWentWrong') })} description={t('common.somethingWentWrong')} noindex />
        <PageEmpty
          icon="communities"
          title={t('common.somethingWentWrong')}
          action={<KitButton onClick={() => void refetch()} disabled={isFetching}>{t('common.retry')}</KitButton>}
        />
      </>,
    );
  }

  if (!preview || !preview.is_valid) {
    const reason = preview?.reason ?? 'not_found';
    const message =
      reason === 'revoked'
        ? t('communities.invite.revoked', { defaultValue: 'This invite link was revoked.' })
        : reason === 'expired'
        ? t('communities.invite.expired', { defaultValue: 'This invite link has expired.' })
        : reason === 'exhausted'
        ? t('communities.invite.exhausted', {
            defaultValue: 'This invite link has reached its member limit.',
          })
        : t('communities.invite.notFound', { defaultValue: 'This invite link is not valid.' });

    return frame(
      <>
        <SEOHead
          title={t('communities.invite.invalidTitle', { defaultValue: 'Invite link - Riftn Community' })}
          description={message}
        />
        <PageEmpty
          icon="communities"
          title={message}
          action={<KitButton onClick={() => navigate('/app/communities')}>{t('communities.invite.browse', { defaultValue: 'Browse communities' })}</KitButton>}
        />
      </>,
    );
  }

  const communityName = preview.name || t('communities.invite.fallbackName', { defaultValue: 'this community' });
  const requiresApproval = !!preview.requires_approval;

  const handleJoin = () => {
    if (!isAuthenticated) {
      openLoginModal();
      return;
    }
    if (!code) return;
    joinMutation.mutate(code, {
      onSuccess: () => {
        if (preview.slug) navigate(`/app/communities/${preview.slug}`);
      },
    });
  };

  const joinLabel = !isAuthenticated
    ? t('communities.invite.connect', { defaultValue: 'Sign in to join' })
    : requiresApproval
    ? t('communities.invite.requestToJoin', { defaultValue: 'Request to join' })
    : t('communities.invite.join', { defaultValue: 'Join' });

  return frame(
    <>
      <SEOHead
        title={_copy("copy.62918f8e0390", { defaultValue: "{{value1}} - Riftn Community", value1: communityName })}
        description={preview.description || _copy("copy.2dc2e3027208", { defaultValue: "Join {{value1}} on Riftn", value1: communityName })}
      />

      <PageSection as="div" flush className="overflow-hidden">
        <div className="h-24 bg-white/[0.06]">
          {preview.banner_url ? (
            <img src={storageImage(preview.banner_url, deviceWidth(480))} alt="" className="w-full h-full object-cover" />
          ) : <EntityCover kind="community" source={{ id: code, title: preview.name }} variant="scene" />}
        </div>

        <div className="p-3.5 space-y-3">
          <div className="flex items-center gap-3">
            <div className="relative w-14 h-14 rounded-lg bg-zinc-900 flex items-center justify-center overflow-hidden flex-shrink-0 -mt-10 border border-white/10">
              {preview.avatar_url ? (
                <img src={storageImage(preview.avatar_url, deviceWidth(56))} alt="" className="w-full h-full object-cover" />
              ) : (
                <Users className="w-5 h-5 text-white" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <h1 className="text-white font-medium text-sm truncate">{communityName}</h1>
              {!!preview.member_count && preview.member_count > 1 && (
                <p className="text-zinc-500 text-xs">
                  {t('communities.invite.memberCount', {
                    defaultValue: '{{n}} members',
                    n: formatCount(preview.member_count),
                  })}
                </p>
              )}
            </div>
          </div>

          {preview.description && (
            <DescriptionWithLinks text={preview.description} className="text-zinc-400" />
          )}

          <Button
            onClick={handleJoin}
            disabled={joinMutation.isPending}
            className="w-full"
          >
            {joinMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {joinLabel}
          </Button>

          {requiresApproval && (
            <p className="text-zinc-500 text-xs text-center">
              {t('communities.invite.approvalNote', {
                defaultValue: 'An admin has to approve your request before you can join.',
              })}
            </p>
          )}
        </div>
      </PageSection>
    </>,
  );
}
