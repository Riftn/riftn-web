import { useDrawerPullDismiss } from './use-drawer-pull-dismiss';

/** The split view already animates its own entrance and exit. */
export function useCommentsPullDismiss(onClose: () => void) {
  const ref = useDrawerPullDismiss<HTMLDivElement>(onClose, 'comments');
  return { ref };
}
