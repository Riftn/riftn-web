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
