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

import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Monitor } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { SETTINGS_CONTROL_CLASS, SettingsRow } from '@/components/app/settings/SettingsRow';
import { isDesktopDevice } from '@/lib/pwa-install';
import { desktopAppMarker } from '@/lib/device-platform';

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
