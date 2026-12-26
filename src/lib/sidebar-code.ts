import { lazyWithRetry } from './lazy-with-retry';
import { isPhoneWelcome } from '@/hooks/use-welcome-focus';

export const AppSidebar = lazyWithRetry(() =>
  import('@/components/app/AppSidebar').then(({ AppSidebar }) => ({ default: AppSidebar })),
);

// Only drawn from 1024px up: phones start without this code.
const loadComputerMenus = () => import('@/components/app/navigation/ComputerMenus');
export const DesktopSidebar = lazyWithRetry(() => loadComputerMenus().then(({ DesktopSidebar }) => ({ default: DesktopSidebar })));
export const ImmersiveNavigation = lazyWithRetry(() => loadComputerMenus().then(({ ImmersiveNavigation }) => ({ default: ImmersiveNavigation })));

export async function loadLayoutWithSidebar() {
  const layout = import('@/components/app/AppLayout');
  if (isPhoneWelcome()) return layout;
  const menus = window.innerWidth >= 1024 ? [DesktopSidebar.preload(), ImmersiveNavigation.preload()] : [];
  const [ready] = await Promise.all([layout, AppSidebar.preload(), ...menus]);
  return ready;
}
