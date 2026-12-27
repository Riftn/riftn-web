import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { useTranslation as _useCopy } from 'react-i18next';
import { personMenu } from '@/lib/item-menu';
import { useAuth } from '@/contexts/AuthContext';
import { recordAcceptedFollow } from '@/lib/accepted-follow-requests';
import { useState } from 'react';
import { Loader2, CheckCheck, XCircle } from "lucide-react";
import Check from "@/components/ui/cut-icons/check";
import UserPlus from "@/components/ui/cut-icons/add-account";

import X from "@/components/ui/cut-icons/close";

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getFollowRequests,
  approveFollowRequest,
  rejectFollowRequest,
  acceptAllFollowRequests,
  rejectAllFollowRequests,
  type FollowRequestItem,
} from '@/lib/api/dehub';
import { buildAvatarUrl } from '@/lib/media-url';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import { formatDistanceToNow } from 'date-fns';
import { AppState } from '@/components/app/AppState';
import { BadgedName } from '@/components/app/BadgedName';
import { profilePath } from '@/lib/profile-path';
import { personName } from '@/lib/person-name';
import { formatCount } from '@/lib/format-count';
import { LoadFailed } from '@/components/app/LoadFailed';

interface FollowRequestsDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function FollowRequestsDrawer({ open, onOpenChange }: FollowRequestsDrawerProps) {
  const { t: _copy } = _useCopy();
  const queryClient = useQueryClient();
  const { walletAddress } = useAuth();
  const navigate = useNavigate();
  const [processingIds, setProcessingIds] = useState<Map<string, 'accept' | 'reject'>>(new Map());
  const [bulkProcessing, setBulkProcessing] = useState<'accept' | 'reject' | null>(null);

  const { data: requests = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['follow-requests'],
    queryFn: getFollowRequests,
    enabled: open,
    staleTime: 1000 * 30,
  });

  const invalidateRequests = () => {
    queryClient.invalidateQueries({ queryKey: ['follow-requests'] });
    queryClient.invalidateQueries({ queryKey: ['dehub-profile'] });
  };

  const settle = (requestId: string) => setProcessingIds(prev => {
    const next = new Map(prev);
    next.delete(requestId);
    return next;
  });
  // Answered: the row goes at once, the list is read again behind it.
  const answered = (requestId: string) => {
    queryClient.setQueryData<FollowRequestItem[]>(['follow-requests'], (rows) => rows?.filter((row) => (row.id || row.address) !== requestId));
    invalidateRequests();
    settle(requestId);
  };

  const approveMutation = useMutation({
    mutationFn: async (requestId: string) => {
      const { result } = await approveFollowRequest(requestId);
      if (result !== true) throw new Error('Follow request was not approved');
      recordAcceptedFollow(walletAddress, requestId);
    },
    onMutate: (requestId) => {
      setProcessingIds(prev => new Map(prev).set(requestId, 'accept'));
    },
    onSuccess: (_, requestId) => answered(requestId),
    onError: (_, requestId) => {
      toast.error(_copy("copy.c97583fe9025", { defaultValue: "Couldn't approve request" }));
      settle(requestId);
    },
  });

  const rejectMutation = useMutation({
    mutationFn: (requestId: string) => rejectFollowRequest(requestId),
    onMutate: (requestId) => {
      setProcessingIds(prev => new Map(prev).set(requestId, 'reject'));
    },
    onSuccess: (_, requestId) => answered(requestId),
    onError: (_, requestId) => {
      toast.error(_copy("copy.ba4a26dec014", { defaultValue: "Couldn't reject request" }));
      settle(requestId);
    },
  });

  const acceptAllMutation = useMutation({
    mutationFn: acceptAllFollowRequests,
    onMutate: () => setBulkProcessing('accept'),
    onSuccess: () => {
      invalidateRequests();
      toast.success(_copy("copy.d61764a4d479", { defaultValue: "All follow requests accepted" }));
      setBulkProcessing(null);
    },
    onError: () => {
      toast.error(_copy("copy.ad46eff2b5c5", { defaultValue: "Couldn't accept all requests" }));
      setBulkProcessing(null);
    },
  });

  const rejectAllMutation = useMutation({
    mutationFn: rejectAllFollowRequests,
    onMutate: () => setBulkProcessing('reject'),
    onSuccess: () => {
      invalidateRequests();
      toast.success(_copy("copy.e70a680fa824", { defaultValue: "All follow requests rejected" }));
      setBulkProcessing(null);
    },
    onError: () => {
      toast.error(_copy("copy.b15062e529ef", { defaultValue: "Couldn't reject all requests" }));
      setBulkProcessing(null);
    },
  });

  const handleNavigateToProfile = (request: FollowRequestItem) => {
    const target = request.username || request.address;
    if (target) {
      onOpenChange(false);
      navigate(profilePath(target));
    }
  };

  const isBulkProcessing = bulkProcessing !== null;

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent column glass className="px-4 pb-8 max-h-[85dvh]">
        <DrawerHeader className="px-0">
          <DrawerTitle className="text-white text-lg font-bold flex items-center gap-2">
            <UserPlus className="w-5 h-5" />{_copy("copy.da8adbe77105", { defaultValue: "Follow requests" })}{requests.length > 0 && (
              <span className="px-2 py-0.5 text-xs font-medium bg-white/10 text-white rounded-lg">
                {formatCount(requests.length)}
              </span>
            )}
          </DrawerTitle>
        </DrawerHeader>

        {/* Bulk actions */}
        {requests.length > 1 && (
          <div className="flex items-center gap-2 mb-3">
            <Button
              size="sm"
              onClick={() => acceptAllMutation.mutate()}
              disabled={isBulkProcessing}
              className="rounded-xl h-8 px-3 gap-1.5 flex-1"
              variant="glass"
            >
              {bulkProcessing === 'accept' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CheckCheck className="w-3.5 h-3.5" />
              )}
              <span className="text-xs">{_copy("copy.3e86b1723088", { defaultValue: "Accept all" })}</span>
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => rejectAllMutation.mutate()}
              disabled={isBulkProcessing}
              className="rounded-xl border-zinc-700 text-white hover:bg-zinc-800 bg-transparent h-8 px-3 gap-1.5 flex-1"
            >
              {bulkProcessing === 'reject' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <XCircle className="w-3.5 h-3.5" />
              )}
              <span className="text-xs">{_copy("copy.9c4f23ca0026", { defaultValue: "Reject all" })}</span>
            </Button>
          </div>
        )}

        <div className="overflow-y-auto max-h-[60vh] space-y-2">
          {isLoading ? (
            <PageRowsLoading rows={5} round className="py-3" />
          ) : isError && !requests.length ? (
            <LoadFailed onRetry={refetch} size="drawer" />
          ) : requests.length === 0 ? (
            <AppState
              icon="accounts"
              title={_copy("copy.883a9f47c79e", { defaultValue: "No pending requests" })}
              size="drawer"
            />
          ) : (
            requests.map((request) => {
              const requestId = request.id || request.address;
              const isProcessing = processingIds.has(requestId) || isBulkProcessing;
              const avatarUrl = buildAvatarUrl(request.address, request.avatarImageUrl || request.avatarUrl);
              const displayName = personName(request);

              return (
                <div
                  key={requestId}
                  className="flex items-center gap-3 rounded-[10px] px-2 py-2"
                >
                  <button
                    {...personMenu(request.username, request.address)} onClick={() => handleNavigateToProfile(request)}
                    className="flex-shrink-0"
                  >
                    <Avatar className="w-12 h-12">
                      <AvatarImage src={avatarUrl} />
                      <AvatarFallback className="bg-zinc-700 text-white">
                        {displayName[0]?.toUpperCase() || 'U'}
                      </AvatarFallback>
                    </Avatar>
                  </button>

                  <div className="flex-1 min-w-0">
                    <button
                      {...personMenu(request.username, request.address)} onClick={() => handleNavigateToProfile(request)}
                      className="text-left"
                    >
                      {/* A request row carries no balance, so the badge is looked up by
                          name — the same path stage hosts and community owners use. */}
                      <BadgedName
                        address={request.address}
                        lookupId={request.username || request.address}
                        username={request.username}
                        className="text-white font-medium text-sm truncate"
                      >
                        {displayName}
                      </BadgedName>
                      <p className="truncate text-xs text-zinc-500">
                        {[request.username && `@${request.username.replace('@', '')}`, request.createdAt && formatDistanceToNow(new Date(request.createdAt), { addSuffix: true })].filter(Boolean).join(' · ')}
                      </p>
                    </button>
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    <Button
                      size="sm"
                      onClick={() => approveMutation.mutate(requestId)}
                      disabled={isProcessing}
                      className="rounded-xl h-8 px-3 gap-1"
                      variant="glass"
                    >
                      {processingIds.get(requestId) === 'accept' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Check className="w-3.5 h-3.5" />
                      )}
                      <span className="text-xs">{_copy("copy.89713b9c9c1b", { defaultValue: "Accept" })}</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => rejectMutation.mutate(requestId)}
                      disabled={isProcessing}
                      className="rounded-xl border-zinc-700 text-white hover:bg-zinc-800 bg-transparent h-8 px-3 gap-1"
                    >
                      {processingIds.get(requestId) === 'reject' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <X className="w-3.5 h-3.5" />}
                      <span className="text-xs">{_copy("copy.ab604a360777", { defaultValue: "Reject" })}</span>
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
