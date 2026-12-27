/**
 * The app a banned account gets: its wallet, and nothing else.
 *
 * It is drawn INSTEAD of the normal app (App.tsx), so no feed, chat, menu or
 * link can lead anywhere but here. The API enforces the same list on its own.
 * Open: the wallet, unstaking, the exchange (to take money out of a pool),
 * the ban appeal and deleting the account.
 */
import type { ComponentType, ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import SignOut from '@/components/ui/cut-icons/sign-out';
import { Button } from '@/components/ui/button';
import { PageBody, PageIsland } from '@/components/app/page-kit/PageKit';
import { AppTokenStaking } from '@/components/app/wallet/AppTokenStaking';
import { useAuth } from '@/contexts/AuthContext';
import { useAppTheme } from '@/contexts/ThemeContext';
import { SidebarCollapseProvider } from '@/contexts/SidebarCollapseContext';
import { cn } from '@/lib/utils';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import wordmark from '@/assets/riftn-wordmark-flat-white.png';

const FullWalletPage = lazyWithRetry(() => import('@/pages/app/FullWalletPage'));
const ModerationPage = lazyWithRetry(() => import('@/pages/app/ModerationPage'));
const DexPage = lazyWithRetry(() => import('@/pages/app/DexPage'));
const DexPoolPage = lazyWithRetry(() => import('@/pages/app/DexPoolPage'));
const DeleteAccount = lazyWithRetry(() => import('@/pages/DeleteAccount'));
const AuthConfirm = lazyWithRetry(() => import('@/pages/AuthConfirm'));

const WALLET = '/app/wallet';

function UnstakePage() {
  const { t } = useTranslation();
  return (
    <div className="min-h-screen">
      <PageIsland icon="staking" title={t('staking.appUnstake', 'Unstake')} back backFallback={WALLET} />
      <PageBody><AppTokenStaking /></PageBody>
    </div>
  );
}

export default function BannedApp({ Page }: { Page: ComponentType<{ children: ReactNode }> }) {
  const { t } = useTranslation();
  const { disconnect } = useAuth();
  const { theme } = useAppTheme();
  // These two pin the page heading to the very top, so this bar scrolls away.
  const ownHeading = theme === 'immersive' || theme === 'scroller';
  return (
    <SidebarCollapseProvider>
      <div id="app-root" data-banned-app className="min-h-screen overflow-x-clip bg-black text-white">
        <header data-mobile-header data-clear-top-bar={theme === 'system' ? undefined : ''}
          className={cn('inset-x-0 top-0 z-[60] bg-black', ownHeading ? 'absolute' : 'fixed lg:absolute')}>
          <div className="mx-auto flex h-11 max-w-3xl items-center justify-between px-3">
            <span data-entry-logo><img src={wordmark} alt="Riftn" className="h-6 object-contain" /></span>
            <Button variant="ghost" size="sm" className="gap-2 text-white" onClick={() => void disconnect()}>
              <SignOut className="h-4 w-4" />
              {t('settings.logOut')}
            </Button>
          </div>
        </header>
        <main data-main-panel className="relative mx-auto min-h-screen w-full max-w-3xl pt-11">
          <Routes>
            <Route path={WALLET} element={<Page><FullWalletPage /></Page>} />
            <Route path="/app/stake" element={<UnstakePage />} />
            <Route path="/moderation" element={<Page><ModerationPage /></Page>} />
            <Route path="/dex" element={<Page><DexPage /></Page>} />
            <Route path="/dex/:chain/:address" element={<Page><DexPoolPage /></Page>} />
            <Route path="/delete-account" element={<Page><DeleteAccount /></Page>} />
            <Route path="/auth/confirm" element={<Page><AuthConfirm /></Page>} />
            <Route path="*" element={<Navigate to={WALLET} replace />} />
          </Routes>
        </main>
      </div>
    </SidebarCollapseProvider>
  );
}
