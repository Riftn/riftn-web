import { Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PageIsland, PageBody, PageEmpty, KitButton } from '@/components/app/page-kit/PageKit';
import { FollowersListDrawer } from '@/components/app/profile/FollowersListDrawer';
import { useAuth } from '@/contexts/AuthContext';
import { useKidsModeLock } from '@/hooks/use-kids-mode';

export default function FriendsPage() {
  const { t } = useTranslation();
  const { walletAddress, isAuthenticated, isLoading, openLoginModal } = useAuth();
  const locked = useKidsModeLock();
  if (locked) return <Navigate to="/app" replace />;

  return (
    <div className="mx-auto max-w-3xl">
      <PageIsland back backFallback="/app" icon="accounts" title={t('network.friends', 'Friends')} />
      <PageBody className="pb-0">
        {isAuthenticated && walletAddress ? (
          <FollowersListDrawer
            key={walletAddress}
            inline
            open
            onOpenChange={() => {}}
            profileAddress={walletAddress}
            listType="friends"
          />
        ) : !isLoading && (
          <PageEmpty
            icon="accounts"
            title={t('network.title', 'My Network')}
            action={<KitButton onClick={() => openLoginModal()}>{t('myWeek.signInAction', 'Sign in')}</KitButton>}
          />
        )}
      </PageBody>
    </div>
  );
}
