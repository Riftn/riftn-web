import { lazyWithRetry } from './lazy-with-retry';
import { isPhoneWelcome } from '@/hooks/use-welcome-focus';

export const AppSidebar = lazyWithRetry(() =>
  import('@/components/app/AppSidebar').then(({ AppSidebar }) => ({ default: AppSidebar })),
);

export async function loadLayoutWithSidebar() {
  const layout = import('@/components/app/AppLayout');
  if (isPhoneWelcome()) return layout;
  const [ready] = await Promise.all([layout, AppSidebar.preload()]);
  return ready;
}
