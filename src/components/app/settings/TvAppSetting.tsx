/**
 * Settings entry for the Riftn TV app (Android TV, Google TV, Fire TV).
 * Opens /tv-app, which has the download and the install steps.
 *
 * @module components/app/settings/TvAppSetting
 */

import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Tv } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { SETTINGS_CONTROL_CLASS, SettingsRow } from '@/components/app/settings/SettingsRow';
import { TV_APP_COPY } from '@/lib/tv-app-copy';
import { TV_APP_PAGE } from '@/lib/tv-app';

export function TvAppSetting() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <SettingsRow
      icon={<Tv />}
      anchor="tv-app"
      title={t('tvAppPage.settingsTitle', { defaultValue: TV_APP_COPY.settingsTitle })}
      description={t('tvAppPage.settingsDesc', { defaultValue: TV_APP_COPY.settingsDesc })}
      action={
        <Button className={SETTINGS_CONTROL_CLASS} onClick={() => navigate(TV_APP_PAGE)}>
          {t('tvAppPage.settingsButton', { defaultValue: TV_APP_COPY.settingsButton })}
        </Button>
      }
    />
  );
}
