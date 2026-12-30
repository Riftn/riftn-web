/** Opening a store: the real store, filled in on the picture, with what it can sell under it. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KitButton } from '@/components/app/page-kit/PageKit';
import ArrowLeft from '@/components/ui/cut-icons/back';
import { useCreateStore } from '@/hooks/use-stores';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
import { StoreLook } from './StoreLook';

interface SetupStoreFlowProps {
  onComplete?: (id: string) => void;
  onCancel?: () => void;
}

const SHELF = [
  { icon: 'gift', label: 'stores.catMerch' },
  { icon: 'camera', label: 'stores.catArt' },
  { icon: 'gamepad', label: 'stores.catDigital' },
  { icon: 'suitcase', label: 'stores.catServices' },
];

export function SetupStoreFlow({ onComplete, onCancel }: SetupStoreFlowProps) {
  const { t } = useTranslation();
  // Known before the store exists, so the link shown while typing is the real one.
  const [id] = useState(() => crypto.randomUUID());
  const [name, setName] = useSurfaceDraft('components/app/stores/SetupStoreFlow.tsx:name', '');
  const [description, setDescription] = useSurfaceDraft('components/app/stores/SetupStoreFlow.tsx:description', '');
  const [pictures, setPictures] = useState({ avatarUrl: '', bannerUrl: '' });
  const [busy, setBusy] = useState(false);
  const createStore = useCreateStore();

  const open = () => {
    if (!name.trim()) return;
    createStore.mutate(
      { id, name: name.trim(), description: description.trim(), avatar_url: pictures.avatarUrl || undefined, banner_url: pictures.bannerUrl || undefined },
      { onSuccess: (store) => onComplete?.(store.id) },
    );
  };

  return (
    <div className="mx-auto grid w-full max-w-2xl grid-cols-1 gap-5 pt-1">
      {onCancel && (
        <button type="button" onClick={onCancel} aria-label={t('stores.goBack')} title={t('stores.goBack')} className="grid h-11 w-11 place-items-center justify-self-start">
          <ArrowLeft className="h-5 w-5" />
        </button>
      )}
      <StoreLook
        store={{ id, name, description, ...pictures }}
        onName={setName}
        onDescription={setDescription}
        onPicture={(which, url) => setPictures((now) => ({ ...now, [which]: url }))}
        onBusy={setBusy}
      />
      <KitButton className="w-full" disabled={!name.trim() || busy || createStore.isPending} onClick={open}>
        {createStore.isPending ? t('stores.creating') : t('stores.openStore')}
      </KitButton>
      <div className="store-shelf pt-3">
        {SHELF.map(({ icon, label }) => (
          <div key={icon}>
            <div className="store-shelf-art"><img src={`/brand-kit/icons/${icon}-480.webp`} alt="" loading="lazy" /></div>
            <p>{t(label)}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
