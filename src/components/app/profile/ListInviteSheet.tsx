import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import CopyIcon from '@/components/ui/cut-icons/copy';
import ShareIcon from '@/components/ui/cut-icons/share';
import { Button } from '@/components/ui/button';
import { LoadFailed } from '@/components/app/LoadFailed';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { PanelSheet } from '@/components/app/page-kit/PanelSheet';
import { MAX_GROUP_NAME, type FollowGroup } from '@/hooks/use-follow-groups';
import { listInvitesKey, useListInvites } from '@/hooks/use-list-invites';
import { closeListInvite, saveListInvite } from '@/lib/api/dehub/list-invites';
import { dehubLinkFor } from '@/lib/dehub-links';
import { errorLine } from '@/lib/error-line';
import type { ListLook } from '@/lib/follow-group-looks';

interface Props {
  group: FollowGroup;
  name: string;
  me: string;
  look?: ListLook;
  onClose: () => void;
}

/** A link to one list. Whoever opens it decides themselves whether to join. */
export function ListInviteSheet({ group, name, me, look, onClose }: Props) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const invites = useListInvites(true);
  const link = invites.data?.links.find(l => l.listId === group.id);
  const [draft, setDraft] = useState<string>();
  const shown = draft ?? link?.title ?? name;
  const refresh = () => queryClient.invalidateQueries({ queryKey: listInvitesKey(me) });
  const failed = (error: unknown) => { toast.error(errorLine(error)); };
  const save = useMutation({ mutationFn: () => saveListInvite(group.id, shown.trim(), look), onSuccess: refresh, onError: failed });
  const close = useMutation({
    mutationFn: () => closeListInvite(group.id),
    onSuccess: async () => { await refresh(); toast.success(t('network.invite.closed')); },
    onError: failed,
  });
  const url = link ? dehubLinkFor.listInvite(link.token) : '';
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const copy = () => navigator.clipboard.writeText(url).then(() => { toast.success(t('communities.linkCopied')); }, failed);
  const renamed = !!link && shown.trim() !== link.title;

  return (
    <PanelSheet data-network-sheet="" title={t('network.invite.title', { name })} onClose={onClose}>
      {invites.isError && !invites.data ? <LoadFailed icon="accounts" size="drawer" onRetry={() => void invites.refetch()} busy={invites.isFetching} />
        : !invites.data ? <PageRowsLoading rows={2} />
        : (
          <div data-list-invite className="flex flex-col gap-3 px-2 pb-2">
            <p className="text-[13px] leading-[18px] text-zinc-400">{t('network.invite.hint')}</p>
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-white">{t('network.invite.nameLabel')}</span>
              <span className="flex gap-2">
                <input
                  type="text"
                  value={shown}
                  onChange={(e) => setDraft(e.target.value)}
                  maxLength={MAX_GROUP_NAME}
                  className="h-10 min-w-0 flex-1 rounded-xl border border-white/10 bg-white/[0.05] px-3 text-[16px] text-white focus:outline-none focus-visible:ring-1 focus-visible:ring-white/30 md:text-sm"
                />
                {renamed && <Button size="sm" loading={save.isPending} disabled={!shown.trim()} onClick={() => save.mutate()} className="h-10 shrink-0 px-4">{t('common.save')}</Button>}
              </span>
              <span className="text-[12px] leading-4 text-zinc-400">{t('network.invite.nameHint')}</span>
            </label>
            {link ? (
              <>
                <p data-invite-url className="truncate rounded-xl border border-white/10 px-3 py-2.5 text-[13px] text-white">{url.replace(/^https?:\/\//, '')}</p>
                <div className="flex gap-2">
                  <Button onClick={copy} className="h-[42px] flex-1 text-[14px]"><CopyIcon className="h-4 w-4" />{t('communities.copyLink')}</Button>
                  {canShare && (
                    <Button variant="secondary" onClick={() => void navigator.share({ title: link.title, url }).catch(() => { /* closed without sharing */ })} className="h-[42px] flex-1 text-[14px]">
                      <ShareIcon className="h-4 w-4" />{t('communities.shareLink')}
                    </Button>
                  )}
                </div>
                <Button variant="ghost" loading={close.isPending} onClick={() => close.mutate()} className="h-10 text-[13px]">{t('network.invite.close')}</Button>
              </>
            ) : (
              <Button loading={save.isPending} disabled={!shown.trim()} onClick={() => save.mutate()} className="h-[42px] w-full text-[14px]">{t('network.invite.create')}</Button>
            )}
          </div>
        )}
    </PanelSheet>
  );
}
