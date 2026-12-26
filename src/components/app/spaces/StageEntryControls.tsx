import { ensureWalletSession } from '@/lib/wallet-session';
import { newStageChannelName } from '@/lib/stage-radio-show';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { stageRoomLabel, stageTopicLabel } from '@/i18n/stage-room-copy';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { getAccountSummaries } from '@/lib/api/dehub/users';
import { withWalletHeader } from '@/lib/supabase-wallet-client';
import { personName } from '@/lib/person-name';
import { formatCount } from '@/lib/format-count';
import { supabase } from '@/integrations/supabase/client';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';

import { STAGE_TOPICS, type StageTopic } from '@/lib/stage-topics';

export function StageEntryControls({ spaceId, wallet, refreshSpaces }: { spaceId: string; wallet: string; refreshSpaces: () => Promise<void> }) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [title, setTitle] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const lockKey = ['stage-entry-lock', spaceId] as const;
  const requestsKey = ['stage-entry-requests', spaceId, wallet] as const;
  const lock = useQuery({
    queryKey: lockKey,
    queryFn: async () => {
      const { data, error } = await supabase.from('audio_spaces').select('entry_locked, title, topic').eq('id', spaceId).single();
      if (error) throw error;
      return data;
    },
  });
  const entryGate = useQuery({
    queryKey: ['stage-entry-gate'],
    enabled: expanded,
    staleTime: 60_000,
    queryFn: async () => {
      // A recognised Stage channel must exist before the new token gate issues a token.
      const { error } = await supabase.functions.invoke('agora-token', {
        body: { channelName: newStageChannelName(), role: 'subscriber' },
      });
      if (!(error instanceof FunctionsHttpError) || error.context.status !== 404) return false;
      const result = await error.context.json();
      return result?.error === 'Stage not found.';
    },
  });
  const pending = useQuery({
    queryKey: requestsKey,
    // Watched whether or not the panel is open: a request to join a locked
    // room used to arrive only while the host happened to have settings up.
    enabled: lock.data?.entry_locked === true,
    refetchInterval: lock.data?.entry_locked === true ? 10_000 : false,
    queryFn: async () => {
      const { data, error } = await withWalletHeader(supabase.from('stage_entry_requests')
        .select('wallet_address').eq('space_id', spaceId).is('approved_at', null)
        .order('requested_at').limit(20), wallet);
      if (error) throw error;
      return data.map((request) => request.wallet_address);
    },
  });
  const addresses = pending.data ?? [];
  const { data: profiles } = useQuery({
    queryKey: ['stage-entry-profiles', addresses],
    enabled: lock.data?.entry_locked === true && addresses.length > 0,
    queryFn: () => getAccountSummaries(addresses),
    staleTime: 5 * 60_000,
  });
  const toggle = useMutation({
    mutationFn: async (patch: { entry_locked?: boolean; title?: string; topic?: StageTopic | null }) => {
      if (patch.entry_locked === true && entryGate.data !== true) throw new Error('Stage entry gate is unavailable');
      if (!await ensureWalletSession(wallet)) throw new Error('Stage host session unavailable');
      const { data, error } = await withWalletHeader(supabase.from('audio_spaces').update(patch)
        .eq('id', spaceId).eq('status', 'live').select('entry_locked, title, topic').maybeSingle(), wallet);
      if (error || !data) throw error ?? new Error('Stage is no longer live');
      return data;
    },
    onSuccess: async (room, patch) => {
      // A read started when the panel opened can finish after the update.
      await queryClient.cancelQueries({ queryKey: lockKey, exact: true });
      queryClient.setQueryData(lockKey, room);
      // Broadcast updates can be missed while the host reconnects.
      void refreshSpaces().catch(() => undefined);
      if (patch.title !== undefined) setTitle(null);
    },
    onError: () => toast.error(stageRoomLabel(t, 'entryUnavailable')),
  });
  const approve = useMutation({
    mutationFn: async (address: string) => {
      const { data, error } = await withWalletHeader(supabase.rpc('approve_stage_entry', {
        p_space_id: spaceId,
        p_wallet: address,
      }), wallet);
      if (error || !data) throw error ?? new Error('Entry request is no longer pending');
    },
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: requestsKey }); },
    onError: () => toast.error(stageRoomLabel(t, 'entryUnavailable')),
  });

  return (
    <div className="mt-3">
      <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}
        className="inline-flex items-center gap-2 rounded-lg border border-white/20 px-3 py-2 text-sm text-white [@media(hover:hover)]:hover:bg-white/10">
        {stageRoomLabel(t, 'entrySettings')}
        {addresses.length > 0 && (
          <span className="min-w-5 h-5 px-1.5 rounded-full bg-white text-[#111114] text-[11px] font-bold leading-5 text-center tabular-nums">
            {formatCount(addresses.length)}
          </span>
        )}
      </button>
      {expanded && (
        <section className="mt-3 space-y-3 text-sm text-white">
          {lock.isError && <p role="alert">{stageRoomLabel(t, 'entryUnavailable')}</p>}
          {lock.isLoading && <PageRowsLoading rows={2} bare label={t('common.loading')} />}
          {lock.data && (
            <>
              <form className="space-y-2" onSubmit={(event) => {
                event.preventDefault();
                if (title?.trim()) toggle.mutate({ title: title.trim() });
              }}>
                <label className="block">
                  {stageRoomLabel(t, 'editRoomTitle')}
                  <input value={title ?? lock.data.title} maxLength={100} onChange={(event) => setTitle(event.target.value)}
                    className="mt-1 block w-full rounded-lg border border-white/20 bg-transparent px-2 py-1.5" />
                </label>
                <KitButton type="submit" variant="quiet" disabled={toggle.isPending || !title?.trim() || title.trim() === lock.data.title}>
                  {t('common.save')}
                </KitButton>
              </form>
              <label className="block">
                {stageRoomLabel(t, 'roomTopic')}
                <select value={lock.data.topic ?? ''} disabled={toggle.isPending}
                  onChange={(event) => toggle.mutate({ topic: STAGE_TOPICS.find((topic) => topic === event.target.value) ?? null })}
                  className="mt-1 block w-full rounded-lg border border-white/20 bg-zinc-900 px-2 py-1.5">
                  <option value="">{stageRoomLabel(t, 'topicNone')}</option>
                  {STAGE_TOPICS.map((topic) => <option key={topic} value={topic}>{stageTopicLabel(t, topic)}</option>)}
                </select>
              </label>
              {(entryGate.data === true || lock.data.entry_locked) && (
                <>
                  <p className="text-white/75">{stageRoomLabel(t, 'entryHelp')}</p>
                  <KitButton variant="quiet" disabled={toggle.isPending} onClick={() => toggle.mutate({ entry_locked: !lock.data?.entry_locked })}>
                    {lock.data.entry_locked ? stageRoomLabel(t, 'unlockEntry') : stageRoomLabel(t, 'lockEntry')}
                  </KitButton>
                </>
              )}
            </>
          )}
          {lock.data?.entry_locked === true && (
            <div className="max-h-56 space-y-2 overflow-y-auto">
              {pending.isError && <p role="alert">{stageRoomLabel(t, 'entryUnavailable')}</p>}
              {pending.isSuccess && addresses.length === 0 && <p>{stageRoomLabel(t, 'noEntryRequests')}</p>}
              {addresses.map((address) => {
                const profile = profiles?.find((item) => item.address.toLowerCase() === address);
                const name = personName(profile);
                return (
                  <div key={address} className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate">{name}</span>
                    <KitButton variant="quiet" disabled={approve.isPending} onClick={() => approve.mutate(address)}>
                      {stageRoomLabel(t, 'approveEntry')}
                    </KitButton>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
