import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Share from '@/components/ui/cut-icons/postshare';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { formatCount } from '@/lib/format-count';
import { CrossPostPicker, useCrossPostAccountCount } from '../components/CrossPostPicker';
import { Tile } from './Tile';

/** Your other accounts this post also goes to. */
export function CrossPostTile() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const chosen = useCrossPostAccountCount(true);
  return (
    <>
      <Tile
        icon={<Share />}
        label={t('multiPost.alsoPostTo')}
        value={chosen > 0 ? t('createPage.accounts', { defaultValue: '{{total}} accounts', total: formatCount(chosen) }) : t('createPage.none', { defaultValue: 'None' })}
        on={chosen > 0}
        onClick={() => setOpen(true)}
      />
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent column glass className="max-h-[80dvh]">
          <DrawerHeader><DrawerTitle>{t('multiPost.title')}</DrawerTitle></DrawerHeader>
          <div className="overflow-y-auto pb-4"><CrossPostPicker /></div>
        </DrawerContent>
      </Drawer>
    </>
  );
}
