import { LoadFailed } from '@/components/app/LoadFailed';

/** Never say "no ads yet" when they only failed to load. */
export function AdsFailed({ retry }: { retry: () => void }) {
  return <LoadFailed icon="ads" size="section" onRetry={retry} />;
}
