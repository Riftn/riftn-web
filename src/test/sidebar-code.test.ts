import { afterEach, expect, it, vi } from 'vitest';
import { AppSidebar, DesktopSidebar, ImmersiveNavigation, loadLayoutWithSidebar } from '@/lib/sidebar-code';

vi.mock('@/components/app/AppLayout', () => ({ AppLayout: () => null }));

afterEach(() => {
  delete document.documentElement.dataset.phoneWelcome;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('keeps the rail off a first phone visit and prepares it for ordinary visits', async () => {
  const rail = vi.spyOn(AppSidebar, 'preload').mockResolvedValue({ default: () => null });
  vi.stubGlobal('IntersectionObserver', class {});
  const width = vi.fn(() => 390);
  vi.stubGlobal('innerWidth', 390);
  Object.defineProperty(window, 'innerWidth', { configurable: true, get: width });
  document.documentElement.dataset.phoneWelcome = 'on';
  expect((await loadLayoutWithSidebar()).AppLayout).toBeDefined();
  expect(rail).not.toHaveBeenCalled();
  expect(width).not.toHaveBeenCalled();
  delete document.documentElement.dataset.phoneWelcome;
  width.mockReturnValue(1440);
  await loadLayoutWithSidebar();
  expect(rail).toHaveBeenCalledOnce();
  width.mockReturnValue(390);
  await loadLayoutWithSidebar();
  expect(rail).toHaveBeenCalledTimes(2);
});

it('leaves the computer menus off phones and has them ready on computers', async () => {
  vi.spyOn(AppSidebar, 'preload').mockResolvedValue({ default: () => null });
  const menus = [DesktopSidebar, ImmersiveNavigation].map(menu => vi.spyOn(menu, 'preload').mockResolvedValue({ default: () => null } as never));
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 412 });
  await loadLayoutWithSidebar();
  for (const menu of menus) expect(menu).not.toHaveBeenCalled();
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 });
  await loadLayoutWithSidebar();
  for (const menu of menus) expect(menu).toHaveBeenCalledOnce();
});
