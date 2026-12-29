import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Drawer, DrawerContent, DrawerTitle } from '@/components/ui/drawer';
import { closeHidePerson, useHidePersonState } from '@/lib/hide-person';
import { HidePersonPanel } from './HidePersonPanel';

/** The Hide sheet, opened from any menu about a person (lib/hide-person). */
export default function HidePersonSheet() {
  const { t } = useTranslation();
  const open = useHidePersonState();
  // The person stays while the sheet slides away.
  const [person, setPerson] = useState(open);
  useEffect(() => { if (open) setPerson(open); }, [open]);
  return (
    <Drawer open={!!open} onOpenChange={(next) => { if (!next) closeHidePerson(); }}>
      <DrawerContent column glass aria-describedby={undefined} className="max-h-[90vh] max-h-[90dvh]">
        <DrawerTitle className="sr-only">{t('hidePerson.menu', { defaultValue: 'Hide or mute' })}</DrawerTitle>
        <div className="mx-auto w-full max-w-lg overflow-y-auto px-5 pb-8 pt-3 text-white">
          {person && <HidePersonPanel key={person.address} {...person} />}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
