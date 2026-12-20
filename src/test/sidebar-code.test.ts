import { afterEach, expect, it, vi } from 'vitest';
import { AppSidebar, loadLayoutWithSidebar } from '@/lib/sidebar-code';

vi.mock('@/components/app/AppLayout', () => ({ AppLayout: () => null }));

afterEach(() => {
  delete document.documentElement.dataset.phoneWelcome;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('keeps the rail off a first phone visit and prepares it for ordinary visits', async () => {
  const rail = vi.spyOn(AppSidebar, 'preload').mockResolvedValue({ default: () => null });
  vi.stubGlobal('IntersectionObserver', class {});
  vi.stubGlobal('innerWidth', 390);
  document.documentElement.dataset.phoneWelcome = 'on';
  expect((await loadLayoutWithSidebar()).AppLayout).toBeDefined();
  expect(rail).not.toHaveBeenCalled();
  vi.stubGlobal('innerWidth', 1440);
  await loadLayoutWithSidebar();
  expect(rail).toHaveBeenCalledOnce();
  vi.stubGlobal('innerWidth', 390);
  delete document.documentElement.dataset.phoneWelcome;
  await loadLayoutWithSidebar();
  expect(rail).toHaveBeenCalledTimes(2);
});
