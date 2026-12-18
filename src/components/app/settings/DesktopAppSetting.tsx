/**
 * Settings entry for installing Riftn as a desktop app.
 *
 * Opens the download page on this computer's own app (Windows .exe, Mac .dmg,
 * Linux AppImage). Inside the desktop app it reads "Installed". A browser
 * install (the old app window) still offers the download: that is the upgrade. Computers only: phones have the real app, and the
 * phone layout stays as it is.
 *
 * @module components/app/settings/DesktopAppSetting
 */

import { useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { FolderDown, Monitor } from 'lucide-react';
import { Switch } from '@/components/ui/switch';

import { Button } from '@/components/ui/button';
import { SETTINGS_CONTROL_CLASS, SettingsRow } from '@/components/app/settings/SettingsRow';
import { isDesktopDevice } from '@/lib/pwa-install';
import { desktopAppMarker } from '@/lib/device-platform';
import { askWhereToSave, canAskWhereToSave, setAskWhereToSave, subscribeAskWhereToSave } from '@/lib/desktop-save-as';

export function DesktopAppSetting() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  if (!isDesktopDevice()) return null;

  const installed = desktopAppMarker() !== null;
  const handle = () => navigate('/download?for=desktop');

  return (
    <SettingsRow
      icon={<Monitor />}
      anchor="desktop-app"
      title={t('settings.desktopApp')}
      description={t('settings.desktopAppDesc')}
      action={
        <Button className={SETTINGS_CONTROL_CLASS} onClick={handle} disabled={installed}>
          {installed ? t('settings.desktopAppInstalled') : t('settings.desktopAppInstall')}
        </Button>
      }
    />
  );
}

/**
 * Desktop app only: open the computer's Save dialog for every download
 * instead of dropping it in Downloads. On by default; see lib/desktop-save-as.
 */
export function DesktopSaveAsSetting() {
  const { t } = useTranslation();
  const on = useSyncExternalStore(subscribeAskWhereToSave, askWhereToSave, () => true);

  if (!canAskWhereToSave()) return null;

  return (
    <SettingsRow
      icon={<FolderDown />}
      anchor="desktop-downloads"
      title={t('settings.desktopAskSave', 'Ask where to save downloads')}
      description={t('settings.desktopAskSaveDesc', 'Choose a folder each time you save a photo, video or file in the app. Off saves straight to Downloads.')}
      action={(
        <Switch
          checked={on}
          onCheckedChange={setAskWhereToSave}
          aria-label={t('settings.desktopAskSave', 'Ask where to save downloads')}
        />
      )}
    />
  );
}
