import { useTranslation as _useCopy } from 'react-i18next';
/**
 * Delete Post Modal
 * =================
 * Confirmation dialog for deleting (soft-deleting) a post.
 * For the post's creator, and for a moderator taking down somebody else's post.
 */

import { useState } from 'react';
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
import { useQueryClient } from '@tanstack/react-query';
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

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      const result = await (moderator ? modDeletePost(tokenId) : deletePost(tokenId));
      if (result.result) {
        markPostDeleted(tokenId);
        void queryClient.invalidateQueries({ queryKey: ['fraction-portfolio'] });
        queryClient.invalidateQueries({ queryKey: ['unified-feed'] });
        queryClient.invalidateQueries({ queryKey: ['dehub-user-content'] });
        toast.success(_copy("copy.4352dab43457", { defaultValue: "Post deleted" }));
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
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent column glass className="max-h-[50dvh]">
        <DrawerHeader className="text-left">
          <DrawerTitle className="flex items-center gap-2 text-white">
            <Trash2 className="w-5 h-5 text-red-500" />{_copy("copy.e139251e4f5b", { defaultValue: "Delete Post" })}</DrawerTitle>
          <DrawerDescription className="text-zinc-400">{moderator
            ? _copy('modDelete.postBody', { defaultValue: "This removes someone else's post for everyone, and they are told about it. You can bring it back from the admin panel." })
            : _copy("copy.b3661ad568df", { defaultValue: "This action cannot be undone. Your post will be permanently removed." })}</DrawerDescription>
        </DrawerHeader>

        <div className="px-4 pb-6 space-y-4">
          <div className="flex gap-3">
            <Button
              variant="ghost"
              onClick={() => onOpenChange(false)}
              disabled={isDeleting}
              className="flex-1 text-zinc-400 hover:text-white hover:bg-white/10"
            >{_copy("copy.19766ed6ccb2", { defaultValue: "Cancel" })}</Button>
            <Button
              onClick={handleDelete}
              disabled={isDeleting}
              aria-busy={isDeleting || undefined}
              data-keep-white
              className={`flex-1 bg-none text-white disabled:opacity-100 active:scale-[0.97] active:bg-red-800 [@media(hover:hover)]:hover:brightness-90 ${isDeleting ? 'bg-red-800' : 'bg-red-600'}`}
            >
              {isDeleting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin mr-2" />{_copy("copy.685ecb984ac2", { defaultValue: "Deleting..." })}</>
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
