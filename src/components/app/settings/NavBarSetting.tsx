/**
 * Settings → Appearance → Layout: the phone bottom bar's colour (your theme,
 * or gold) and its middle button (+ or a camera). Personal choices, off by
 * default (lib/nav-bar-style).
 */

import { useState } from 'react';
import { useHomeSwipeCreate, setHomeSwipeCreate } from '@/lib/nav-bar-style';
import { useAuth } from '@/contexts/AuthContext';
import { useTranslation } from 'react-i18next';
import Camera from '@/components/ui/cut-icons/camera';
import Plus from '@/components/ui/cut-icons/add';
import { Switch } from '@/components/ui/switch';
import { ArrowLeftRight, Grip, House, Palette } from 'lucide-react';

import { NavIconsSheet } from '@/components/app/settings/NavIconsSheet';
import { SettingsButton, SettingsRow } from '@/components/app/settings/SettingsRow';
import { SettingDrawerSelect } from '@/components/app/settings/SettingDrawerSelect';
import {
  isNavBarColour, isNavCentre, setNavBarColour, setNavCentre, useNavBarColour, useNavCentre, setNavShrink, useNavShrink, setNavFives, useNavFives,
} from '@/lib/nav-bar-style';
import riftnMark from '@/assets/dehub-mark-tight.png';
import { useAppTheme } from '@/contexts/ThemeContext';

export function NavBarColourSetting() {
  const { t } = useTranslation();
  const value = useNavBarColour();
  const title = t('settings.navBarColour', 'Bottom bar colour');
  return (
    <SettingsRow
      as="label"
      icon={<Palette />}
      anchor="bottom-bar-colour"
      title={title}
      action={
        <SettingDrawerSelect
          value={value}
          onValueChange={(next) => { if (isNavBarColour(next)) setNavBarColour(next); }}
          title={title}
          options={[
            { value: 'theme', label: t('settings.navBarTheme', 'Theme') },
            { value: 'gold', label: t('settings.navBarGold', 'Gold') },
            { value: 'badge', label: t('settings.navBarBadge', 'My badge colour') },
          ]}
        />
      }
    />
  );
}

export function NavShrinkSetting() {
  const { t } = useTranslation();
  const checked = useNavShrink();
  const title = t('settings.navShrink', 'Shrink bottom bar on scroll');
  return (
    <SettingsRow
      as="label"
      icon={<House />}
      anchor="bottom-bar-shrink"
      title={title}
      action={<Switch aria-label={title} checked={checked} onCheckedChange={setNavShrink} />}
    />
  );
}

/** Scroller and Immersive always move by five, so there it shows on and locked. */
export function NavFivesSetting() {
  const { isAuthenticated } = useAuth();
  const swipeCreate = useHomeSwipeCreate();
  const { t } = useTranslation();
  const { theme } = useAppTheme();
  const always = theme === 'scroller' || theme === 'immersive';
  const checked = useNavFives() || always;
  const title = t('settings.navFives', 'Bottom bar moves five buttons per swipe');
  const swipeLabel = theme === 'scroller' ? t('settings.swipeLive', 'Swipe right on Home for Go Live') : t('settings.swipeCamera', 'Swipe right on Home for Camera');
  return (
    <>
    {isAuthenticated && <SettingsRow as="label" icon={<Camera />} anchor="home-swipe-create" title={swipeLabel}
      action={<Switch aria-label={swipeLabel} checked={swipeCreate} onCheckedChange={setHomeSwipeCreate} />} />}
    <SettingsRow
      as="label"
      icon={<ArrowLeftRight />}
      anchor="bottom-bar-fives"
      title={title}
      action={<Switch aria-label={title} checked={checked} disabled={always} onCheckedChange={setNavFives} />}
    />
    </>
  );
}

export function NavCentreSetting() {
  const { t } = useTranslation();
  const value = useNavCentre(useAppTheme().themeChoice === 'colourful');
  const title = t('settings.navCentre', 'Middle button');
  return (
    <SettingsRow
      as="label"
      icon={value === 'riftn' ? <img src={riftnMark} alt="" className="size-5 object-contain" /> : value === 'camera' ? <Camera /> : <Plus />}
      anchor="bottom-bar-middle"
      title={title}
      action={
        <SettingDrawerSelect
          value={value}
          onValueChange={(next) => { if (isNavCentre(next)) setNavCentre(next); }}
          title={title}
          options={[
            { value: 'riftn', label: t('nav.groups.riftn'), description: title },
            { value: 'plus', label: t('settings.navCentrePlus', 'Plus') },
            { value: 'camera', label: t('settings.navCentreCamera', 'Camera') },
          ]}
        />
      }
    />
  );
}

export function NavIconsSetting() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <SettingsRow
      icon={<Grip />}
      anchor="bottom-bar-icons"
      title={t('settings.navIcons', 'Bottom bar icons')}
      action={
        <>
          <SettingsButton aria-haspopup="dialog" onClick={() => setOpen(true)}>{t('settings.navIconsArrange', 'Arrange')}</SettingsButton>
          <NavIconsSheet open={open} onOpenChange={setOpen} />
        </>
      }
    />
  );
}
