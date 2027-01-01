import { Navigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PageIsland, PageBody, PageEmpty, KitButton } from '@/components/app/page-kit/PageKit';
import { FollowersListDrawer } from '@/components/app/profile/FollowersListDrawer';
import { useAuth } from '@/contexts/AuthContext';
import { useKidsModeLock } from '@/hooks/use-kids-mode';

export default function FriendsPage() {
  const { t } = useTranslation();
  const { walletAddress, isAuthenticated, isLoading, openLoginModal } = useAuth();
  const locked = useKidsModeLock();
  const [params] = useSearchParams();
  if (locked) return <Navigate to="/app" replace />;

  return (
    // The panel is as tall as a phone screen and runs on under the bottom bar.
    <div className="mx-auto max-w-3xl max-md:-mb-16">
      <PageIsland back backFallback="/app" icon="accounts" title={t('network.friends', 'Friends')} />
      <PageBody className="pb-0">
        {isAuthenticated && walletAddress ? (
          <FollowersListDrawer
            key={walletAddress}
            inline
            open
            onOpenChange={() => {}}
            profileAddress={walletAddress}
            listType={params.get('tab') === 'lists' ? 'lists' : 'friends'}
          />
        ) : !isLoading && (
          <PageEmpty
            icon="accounts"
            title={t('network.signIn', 'Sign in to see your friends')}
            action={<KitButton onClick={() => openLoginModal()}>{t('myWeek.signInAction', 'Sign in')}</KitButton>}
          />
        )}
      </PageBody>
    </div>
  );
}
