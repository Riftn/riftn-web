import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight, EyeOff } from 'lucide-react';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { SettingsRow } from './SettingsRow';
import { MutedUsersSection } from './MutedUsersSection';
import { NotInterestedAccountsSection } from './NotInterestedAccountsSection';

/**
 * Settings > Privacy: one entry for everyone you have hidden or see less of.
 * It opens the three lists together: Muted, Blocked and Not interested.
 * `blocked` is the page's own Blocked list, passed in so it is not duplicated.
 */
export function HiddenAccountsSetting({ blocked }: { blocked: ReactNode }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <SettingsRow
        as="button"
        anchor="hidden-accounts"
        icon={<EyeOff />}
        title={t('hiddenAccounts.title', 'Muted, blocked and not interested')}
        description={t('hiddenAccounts.desc', "People you've muted or blocked, and those you see fewer posts from")}
        onClick={() => setOpen(true)}
        action={<ChevronRight className="size-5 text-zinc-500" />}
      />
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent column glass className="max-h-[90vh] max-h-[90dvh]">
          <DrawerHeader>
            <DrawerTitle className="flex items-center gap-2">
              <EyeOff className="size-4" />
              {t('hiddenAccounts.title', 'Muted, blocked and not interested')}
            </DrawerTitle>
          </DrawerHeader>
          <div className="space-y-8 overflow-y-auto px-4 pb-8">
            <MutedUsersSection />
            {blocked}
            <NotInterestedAccountsSection />
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}
