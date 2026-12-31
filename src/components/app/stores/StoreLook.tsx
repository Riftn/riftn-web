/** A store as visitors will see it, filled in right on the picture: cover, logo, name, words and link. */
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { uploadStoreMedia } from '@/hooks/use-stores';
import { EntityCover } from '@/components/app/covers/EntityCover';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import Pencil from '@/components/ui/cut-icons/edit';
import { deviceWidth, isMdUp, storageImage } from '@/lib/media-url';
import { storePath } from '@/lib/store-links';
import './store-look.css';

export interface StoreDraft {
  id: string;
  name: string;
  description: string;
  avatarUrl: string;
  bannerUrl: string;
}

type Picture = 'avatarUrl' | 'bannerUrl';

export function StoreLook({ store, onName, onDescription, onPicture, onBusy, autoFocus }: {
  store: StoreDraft;
  onName: (name: string) => void;
  onDescription: (description: string) => void;
  onPicture: (which: Picture, url: string) => void;
  /** True while a picture is still going up. */
  onBusy: (busy: boolean) => void;
  autoFocus?: boolean;
}) {
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  const [sending, setSending] = useState<Record<Picture, boolean>>({ avatarUrl: false, bannerUrl: false });
  const inputs = useRef<Partial<Record<Picture, HTMLInputElement | null>>>({});
  const running = useRef(0);

  const upload = async (which: Picture, file: File | undefined) => {
    if (!file || !walletAddress) return;
    running.current += 1;
    onBusy(true);
    setSending((now) => ({ ...now, [which]: true }));
    try {
      onPicture(which, await uploadStoreMedia(file, walletAddress));
    } catch (error) {
      toast.error((error as Error)?.message || t('stores.uploadFailed'));
    } finally {
      running.current -= 1;
      onBusy(running.current > 0);
      setSending((now) => ({ ...now, [which]: false }));
    }
  };

  const picker = (which: Picture, label: string) => (
    <>
      <button type="button" className="store-look-pick" aria-label={label} title={label} disabled={sending[which]} onClick={() => inputs.current[which]?.click()} data-on-media data-keep-dark>
        <span>{sending[which] ? <Loader2 className="animate-spin" /> : <Pencil />}</span>
      </button>
      <input
        ref={(node) => { inputs.current[which] = node; }}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => {
          void upload(which, event.target.files?.[0]);
          event.target.value = '';
        }}
      />
    </>
  );

  return (
    <div className="store-look">
      <div className="store-look-cover">
        {store.bannerUrl
          ? <img src={storageImage(store.bannerUrl, deviceWidth(isMdUp() ? 760 : 430))} alt="" />
          : <EntityCover kind="store" source={{ id: store.id, title: store.name }} variant="scene" />}
        {picker('bannerUrl', t('stores.bannerImage'))}
      </div>
      <div className="store-look-logo">
        {store.avatarUrl
          ? <img src={store.avatarUrl} alt="" />
          : <ThemedIcon icon="stores" alt="" className="store-look-art" />}
        {picker('avatarUrl', t('stores.avatar'))}
      </div>
      <input
        className="store-look-name"
        value={store.name}
        onChange={(event) => onName(event.target.value)}
        placeholder={t('stores.storeName', { defaultValue: 'Store name' })}
        aria-label={t('stores.storeName', { defaultValue: 'Store name' })}
        maxLength={80}
        autoFocus={autoFocus}
        autoComplete="off"
      />
      <textarea
        className="store-look-about"
        value={store.description}
        onChange={(event) => onDescription(event.target.value)}
        placeholder={t('stores.sellPlaceholder')}
        aria-label={t('stores.descriptionLabel')}
        rows={1}
      />
      <p className="store-look-link">riftn.com{storePath(store)}</p>
    </div>
  );
}
