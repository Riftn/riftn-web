import { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import SignOut from '@/components/ui/cut-icons/sign-out';
import SwitchAccounts from '@/components/ui/cut-icons/switch-accounts';
import { Sheet } from '@/components/ui/sheet';
import { useAuth } from '@/contexts/AuthContext';
import { OverlayContentPresent } from '@/hooks/use-overlay-lifetime';
import { DrawerRows } from '../profile/ScrollerProfileMenu';
import { useAccountSignOut } from '../AccountSignOut';

const MenuAccountSwitcher = lazy(() => import('./MenuAccountSwitcher').then(m => ({ default: m.MenuAccountSwitcher })));

/** Every other page, from the menu's More row: the same list the phone profile menu shows. */
export function ScrollerMoreMenu({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation();
  const { isAuthenticated } = useAuth();
  const close = () => onOpenChange(false);
  const { requestSignOut, signOutDialog } = useAccountSignOut({ onStart: close });
  return <>
    <Sheet open={open} onOpenChange={onOpenChange}>
      <OverlayContentPresent.Consumer>
        {present => present ? <DrawerRows menu close={close}>
          {isAuthenticated && <div className="scroller-more-account">
            <Suspense fallback={null}>
              <MenuAccountSwitcher side="right" align="end" onNavigate={close}
                trigger={<button type="button"><SwitchAccounts /><span>{t('sidebar.switchAccount', { defaultValue: 'Switch account' })}</span></button>} />
            </Suspense>
            <button type="button" onClick={requestSignOut}><SignOut /><span>{t('sidebar.logOut', { defaultValue: 'Log out' })}</span></button>
          </div>}
        </DrawerRows> : null}
      </OverlayContentPresent.Consumer>
    </Sheet>
    {signOutDialog}
  </>;
}
