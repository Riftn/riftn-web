import { lazyWithRetry } from '@/lib/lazy-with-retry';

// The phone route and its first visible row share the same resolved import.
export const PhoneWelcomeShelf = lazyWithRetry(() => import('@/components/app/feeds/PhoneWelcomeShelf'));
