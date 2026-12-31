/** The owner changes their store on the store itself. */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { useSurfaceDraft, draftIdentity } from '@/hooks/use-surface-draft';
import { useUpdateStore } from '@/hooks/use-stores';
import { StoreLook } from './StoreLook';

interface Props {
  store: any;
  open: boolean;
  onClose: () => void;
}

export function EditStoreDrawer({ store, open, onClose }: Props) {
  const { t } = useTranslation();
  const updateStore = useUpdateStore();
  const [name, setName] = useSurfaceDraft('components/app/stores/EditStoreDrawer.tsx:name', '', draftIdentity(store));
  const [description, setDescription] = useSurfaceDraft('components/app/stores/EditStoreDrawer.tsx:description', '', draftIdentity(store));
  const [pictures, setPictures] = useState({ avatarUrl: '', bannerUrl: '' });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (store) {
      setName.initialize(store.name || '');
      setDescription.initialize(store.description || '');
      setPictures({ avatarUrl: store.avatar_url || '', bannerUrl: store.banner_url || '' });
    }
  }, [store, setDescription, setName]);

  if (!store) return null;

  const handleSave = () => {
    if (!name.trim()) { toast.error(t('stores.storeNameRequired')); return; }
    updateStore.mutate({
      id: store.id,
      name: name.trim(),
      description: description.trim(),
      avatar_url: pictures.avatarUrl || null,
      banner_url: pictures.bannerUrl || null,
    } as any, { onSuccess: () => onClose() });
  };

  return (
    <Drawer open={open} onOpenChange={v => !v && onClose()}>
      <DrawerContent column glass>
        <DrawerHeader>
          <DrawerTitle className="text-white">{t('stores.editStore')}</DrawerTitle>
        </DrawerHeader>
        <div className="mx-auto grid max-h-[75vh] w-full max-w-2xl grid-cols-1 gap-5 overflow-y-auto px-4 pb-6 text-white">
          <StoreLook
            store={{ id: store.id, name, description, ...pictures }}
            onName={setName}
            onDescription={setDescription}
            onPicture={(which, url) => setPictures((now) => ({ ...now, [which]: url }))}
            onBusy={setBusy}
          />
          <KitButton className="w-full" disabled={!name.trim() || busy || updateStore.isPending} onClick={handleSave}>
            {updateStore.isPending ? t('copy.dc85af8f2b1d', { defaultValue: 'Saving…' }) : t('stores.saveChanges')}
          </KitButton>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
