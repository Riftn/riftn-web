import { useTranslation as _useCopy } from 'react-i18next';
/**
 * Delete Post Modal
 * =================
 * Confirmation dialog for deleting (soft-deleting) a post.
 * For the post's creator, and for a moderator taking down somebody else's post.
 * When the creator holds all 1,000 of its fractions, a tick offers to delete
 * those too; off, they stay in the wallet.
 */

import { useEffect, useState } from 'react';
import { useOpenedOnce } from '@/hooks/use-opened-once';
import { Loader2 } from "lucide-react";
import Trash2 from "@/components/ui/cut-icons/delete";

import { Button } from '@/components/ui/button';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
} from '@/components/ui/drawer';
import { deletePost, modDeletePost } from '@/lib/api/dehub';
import { toast } from 'sonner';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { DeleteTick } from '@/components/app/fractions/DeleteTick';
import { useAuth } from '@/contexts/AuthContext';
import { markPostDeleted } from '@/lib/deleted-posts-store';

interface DeletePostModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tokenId: number | string;
  onSuccess?: () => void;
  /** A moderator removing somebody else's post. */
  moderator?: boolean;
}

/** Closed in every post card: built the first time it opens. */
export function DeletePostModal(props: DeletePostModalProps) {
  return useOpenedOnce(props.open) ? <DeletePostModalBody {...props} /> : null;
}

function DeletePostModalBody({
  open,
  onOpenChange,
  tokenId,
  onSuccess,
  moderator = false,
}: DeletePostModalProps) {
  const { t: _copy } = _useCopy();
  const [isDeleting, setIsDeleting] = useState(false);
  const queryClient = useQueryClient();
  const { walletAddress: wallet = null } = useAuth();
  const [alsoFractions, setAlsoFractions] = useState(false);
  const [sure, setSure] = useState(false);
  useEffect(() => {
    if (open) return;
    setAlsoFractions(false);
    setSure(false);
  }, [open]);
  const { data: whole = null } = useQuery({
    queryKey: ['whole-post', wallet?.toLowerCase(), String(tokenId)],
    queryFn: async () => (await import('@/lib/delete-fractions')).wholePostOf(wallet!, String(tokenId)),
    enabled: open && !moderator && !!wallet && !!tokenId,
    staleTime: 30_000,
    retry: false,
  });
  const both = !!whole && alsoFractions;

  // The post goes first: once its fractions sit at the burn address they
  // count as held by someone else, and the server would refuse the delete.
  const removeFractions = async () => {
    try {
      await (await import('@/lib/delete-fractions')).deleteFractions(wallet!, whole!);
      return true;
    } catch (err) {
      console.error('[DeletePostModal] fractions:', err);
      return false;
    }
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      if (both) {
        try {
          await (await import('@/lib/delete-fractions')).checkDeletable(wallet!, whole);
        } catch (err) {
          const { deleteFractionsMessage } = await import('@/components/app/fractions/delete-fractions-message');
          const message = deleteFractionsMessage(err, _copy);
          if (message) toast.error(message);
          return;
        }
      }
      const result = await (moderator ? modDeletePost(tokenId) : deletePost(tokenId));
      if (result.result) {
        const cleared = !both || await removeFractions();
        markPostDeleted(tokenId);
        void queryClient.invalidateQueries({ queryKey: ['fraction-portfolio'] });
        queryClient.invalidateQueries({ queryKey: ['unified-feed'] });
        queryClient.invalidateQueries({ queryKey: ['dehub-user-content'] });
        if (both) void import('@/hooks/use-fraction-marketplace').then((m) => m.invalidateFractionQueries(queryClient, String(tokenId)));
        if (cleared) toast.success(_copy("copy.4352dab43457", { defaultValue: "Post deleted" }));
        else toast.error(_copy('fractions.delLater', { defaultValue: 'Post deleted, but its fractions are still yours. You can delete them from your collection.' }));
        onSuccess?.();
        onOpenChange(false);
      } else {
        toast.error(_copy("copy.95ff1729b2c2", { defaultValue: "Failed to delete post" }));
      }
    } catch (error: any) {
      console.error('[DeletePostModal] Error:', error);
      if (error?.errorCode === 'FRACTION_HOLDERS') {
        // People who bought fractions earn from the post for as long as they hold.
        toast.error(_copy("copy.8bee577cd6f5", { defaultValue: "People own fractions of this post, so it can't be deleted." }));
        return;
      }
      toast.error(error.message || _copy("copy.95ff1729b2c2", { defaultValue: "Failed to delete post" }));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Drawer open={open} dismissible={!isDeleting} onOpenChange={onOpenChange}>
      <DrawerContent column glass className="max-h-[80dvh]">
        <DrawerHeader className="text-left">
          <DrawerTitle className="flex items-center gap-2 text-white">
            <Trash2 className="w-5 h-5 text-red-500" />{_copy("copy.e139251e4f5b", { defaultValue: "Delete Post" })}</DrawerTitle>
          <DrawerDescription className="text-zinc-400">{moderator
            ? _copy('modDelete.postBody', { defaultValue: "This removes someone else's post for everyone, and they are told about it. You can bring it back from the admin panel." })
            : _copy("copy.b3661ad568df", { defaultValue: "This action cannot be undone. Your post will be permanently removed." })}</DrawerDescription>
        </DrawerHeader>

        <div className="px-4 pb-6 space-y-4">
          {whole ? (
            <div className="animate-in fade-in duration-200">
              <label data-delete-fractions-too className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-3">
                <DeleteTick className="mt-0.5" checked={alsoFractions} disabled={isDeleting} onCheckedChange={(v) => { setAlsoFractions(v === true); setSure(false); }} />
                <span className="min-w-0">
                  <span className="block text-[14px] font-medium text-white">{_copy('fractions.delAlso', { defaultValue: 'Delete its 1,000 fractions too' })}</span>
                  <span className="block text-[12.5px] text-zinc-400">{_copy('fractions.delAlsoHint', { defaultValue: 'You own all of them. Leave this off to keep them in your collection.' })}</span>
                </span>
              </label>
              {both ? (
                <label className="flex min-h-11 cursor-pointer items-center gap-3 px-[13px] pt-1 text-[14px] text-white animate-in fade-in slide-in-from-top-1 duration-200">
                  <DeleteTick checked={sure} disabled={isDeleting} onCheckedChange={(v) => setSure(v === true)} />
                  <span>{_copy('fractions.delSure', { defaultValue: 'I understand this can’t be undone' })}</span>
                </label>
              ) : null}
            </div>
          ) : null}
          <div className="flex gap-3">
            <Button
              variant="ghost"
              onClick={() => onOpenChange(false)}
              disabled={isDeleting}
              className="flex-1 text-zinc-400 hover:text-white hover:bg-white/10"
            >{_copy("copy.19766ed6ccb2", { defaultValue: "Cancel" })}</Button>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={isDeleting || (both && !sure)}
              aria-busy={isDeleting || undefined}
              data-keep-white
              className={`flex-1 bg-none text-white ${isDeleting ? 'disabled:opacity-100' : ''} active:scale-[0.97] active:bg-red-800 [@media(hover:hover)]:hover:brightness-90 ${isDeleting ? 'bg-red-800' : 'bg-red-600'}`}
            >
              {isDeleting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin mr-2" />{_copy("copy.685ecb984ac2", { defaultValue: "Deleting..." })}</>
              ) : both ? (
                _copy('fractions.delBoth', { defaultValue: 'Delete both' })
              ) : (
                _copy("copy.e139251e4f5b", { defaultValue: "Delete Post" })
              )}
            </Button>
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
