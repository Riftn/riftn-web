import { useSurfaceDraft, draftIdentity } from '@/hooks/use-surface-draft';
/**
 * Edit Listing Drawer
 * ====================
 * Drawer for editing an existing store listing.
 */

import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { ButtonLoader } from '@/components/app/DeHubLoader';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Loader2, ImagePlus } from "lucide-react";
import X from "@/components/ui/cut-icons/close";

import { useUpdateListing, prepareStoreImage, STORE_MEDIA_CACHE_CONTROL } from '@/hooks/use-stores';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { ListingOptionsEditor } from './ListingOptionsEditor';
import { MAX_LISTING_PHOTOS, fromDrafts, toDrafts, type VariantDraft } from '@/lib/store-variants';

const CATEGORIES = [
  { value: 'digital', labelKey: 'stores.catDigital' },
  { value: 'merch', labelKey: 'stores.catMerch' },
  { value: 'art', labelKey: 'stores.catArt' },
  { value: 'service', labelKey: 'stores.catService' },
  { value: 'other', labelKey: 'stores.catOther' },
];

interface Props {
  open: boolean;
  onClose: () => void;
  listing: any;
}

export function EditListingDrawer({ open, onClose, listing }: Props) {
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  const [title, setTitle] = useSurfaceDraft("components/app/stores/EditListingDrawer.tsx:title", '', draftIdentity(listing));
  const [description, setDescription] = useSurfaceDraft("components/app/stores/EditListingDrawer.tsx:description", '', draftIdentity(listing));
  const [price, setPrice] = useSurfaceDraft("components/app/stores/EditListingDrawer.tsx:price", '', draftIdentity(listing));
  const [category, setCategory] = useState('other');
  const [condition, setCondition] = useState('new');
  const [isDigital, setIsDigital] = useState(false);
  const [shippingInfo, setShippingInfo] = useSurfaceDraft("components/app/stores/EditListingDrawer.tsx:shippingInfo", '', draftIdentity(listing));
  const [stockQty, setStockQty] = useSurfaceDraft("components/app/stores/EditListingDrawer.tsx:stockQty", '', draftIdentity(listing));
  const [images, setImages] = useState<string[]>([]);
  const [options, setOptions] = useState<VariantDraft[]>([]);
  const [uploading, setUploading] = useState(false);

  const updateListing = useUpdateListing();

  useEffect(() => {
    if (listing && open) {
      setTitle.initialize(listing.title || '');
      setDescription.initialize(listing.description || '');
      setPrice.initialize(String(listing.price || ''));
      setCategory(listing.category || 'other');
      setCondition(listing.condition || 'new');
      setIsDigital(listing.is_digital || false);
      setShippingInfo.initialize(listing.shipping_info || '');
      setStockQty.initialize(listing.stock_quantity != null ? String(listing.stock_quantity) : '');
      setImages((listing.images as string[]) || []);
      setOptions(toDrafts(listing.variants));
    }
  }, [listing, open, setDescription, setPrice, setShippingInfo, setStockQty, setTitle]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || !walletAddress || images.length >= MAX_LISTING_PHOTOS) return;
    setUploading(true);
    try {
      for (const rawFile of Array.from(files).slice(0, MAX_LISTING_PHOTOS - images.length)) {
        const file = await prepareStoreImage(rawFile);
        const ext = file.name.split('.').pop();
        const path = `${walletAddress.toLowerCase()}/listings/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
        const { error } = await supabase.storage
          .from('store-media')
          .upload(path, file, { cacheControl: STORE_MEDIA_CACHE_CONTROL });
        if (error) throw error;
        const { data: urlData } = supabase.storage.from('store-media').getPublicUrl(path);
        setImages(prev => [...prev, urlData.publicUrl]);
      }
    } catch (err: any) {
      toast.error(t('stores.uploadFailedWith', { message: err.message }));
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = () => {
    if (!title.trim() || !price) {
      toast.error(t('stores.titlePriceRequired'));
      return;
    }
    updateListing.mutate({
      id: listing.id,
      title: title.trim(),
      description: description.trim(),
      price: Number(price),
      category,
      images,
      variants: fromDrafts(options),
      stock_quantity: stockQty ? Number(stockQty) : null,
      is_digital: isDigital,
      condition,
      shipping_info: shippingInfo.trim() || null,
    }, {
      onSuccess: () => {
        toast.success(t('stores.listingUpdated'));
        onClose();
      },
    });
  };

  return (
    <Drawer open={open} onOpenChange={v => !v && onClose()}>
      <DrawerContent column glass className="border-t border-white/10">
        <DrawerHeader className="pr-12 text-left">
          <DrawerTitle className="text-white">{t('stores.editListing')}</DrawerTitle>
        </DrawerHeader>
        <div className="px-4 pb-6 space-y-4 max-h-[70vh] overflow-y-auto">
          <div>
            <Label className="text-zinc-300">{t('stores.titleLabel')}</Label>
            <Input value={title} onChange={e => setTitle(e.target.value)} placeholder={t('stores.titlePlaceholder')} className="bg-white/5 border-white/10 text-white placeholder:text-zinc-500" />
          </div>
          <div>
            <Label className="text-zinc-300">{t('stores.descriptionLabel')}</Label>
            <Textarea value={description} onChange={e => setDescription(e.target.value)} placeholder={t('stores.describePlaceholder')} className="bg-white/5 border-white/10 text-white placeholder:text-zinc-500 min-h-[80px]" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-zinc-300">{t('stores.priceLabel')}</Label>
              <Input type="number" value={price} onChange={e => setPrice(e.target.value)} placeholder={t('stores.pricePlaceholder')} className="bg-white/5 border-white/10 text-white placeholder:text-zinc-500" />
            </div>
            <div>
              <Label className="text-zinc-300">{t('stores.stockLabel')}</Label>
              <Input type="number" value={stockQty} onChange={e => setStockQty(e.target.value)} placeholder={t('stores.stockPlaceholder')} className="bg-white/5 border-white/10 text-white placeholder:text-zinc-500" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-zinc-300">{t('stores.categoryLabel')}</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger className="bg-white/5 border-white/10 text-white"><SelectValue /></SelectTrigger>
                <SelectContent className="bg-zinc-900 border-white/10">
                  {CATEGORIES.map(c => <SelectItem key={c.value} value={c.value} className="text-white hover:bg-white/10">{t(c.labelKey)}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-zinc-300">{t('stores.conditionLabel')}</Label>
              <Select value={condition} onValueChange={setCondition}>
                <SelectTrigger className="bg-white/5 border-white/10 text-white"><SelectValue /></SelectTrigger>
                <SelectContent className="bg-zinc-900 border-white/10">
                  <SelectItem value="new" className="text-white hover:bg-white/10">{t('stores.condNew')}</SelectItem>
                  <SelectItem value="like_new" className="text-white hover:bg-white/10">{t('stores.condLikeNew')}</SelectItem>
                  <SelectItem value="used" className="text-white hover:bg-white/10">{t('stores.condUsed')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <label className="flex min-h-11 items-center justify-between gap-3 cursor-pointer">
            <span className="text-sm text-zinc-300">{t('stores.digitalItem')}</span>
            <Switch checked={isDigital} onCheckedChange={setIsDigital} />
          </label>
          {!isDigital && (
            <div>
              <Label className="text-zinc-300">{t('stores.shippingInfo')}</Label>
              <Input value={shippingInfo} onChange={e => setShippingInfo(e.target.value)} placeholder={t('stores.shippingInfoPlaceholder')} className="bg-white/5 border-white/10 text-white placeholder:text-zinc-500" />
            </div>
          )}

          <ListingOptionsEditor value={options} onChange={setOptions} />

          <div>
            <Label className="text-zinc-300">{t('stores.imagesLabel')}</Label>
            <div className="flex flex-wrap gap-2 mt-1">
              {images.map((url, i) => (
                <div key={i} className="relative w-16 h-16 rounded-lg overflow-hidden border border-white/10">
                  <img src={url} className="w-full h-full object-cover" alt="" />
                  <button onClick={() => setImages(prev => prev.filter((_, j) => j !== i))} aria-label={t('comments.removeImage', 'Remove image')} data-keep-dark className="absolute right-0 top-0 flex h-7 w-7 items-center justify-center rounded-bl-lg bg-black/60">
                    <X className="h-3.5 w-3.5 text-white" />
                  </button>
                </div>
              ))}
              {images.length < MAX_LISTING_PHOTOS && (
                <label className="w-16 h-16 rounded-lg border border-dashed border-white/20 flex items-center justify-center cursor-pointer hover:border-white/40 transition-colors">
                  {uploading ? <Loader2 className="w-4 h-4 animate-spin text-white" /> : <ImagePlus className="w-4 h-4 text-zinc-400" />}
                  <input type="file" accept="image/*" multiple className="hidden" onChange={handleImageUpload} disabled={uploading} />
                </label>
              )}
            </div>
          </div>

          <KitButton className="w-full" onClick={handleSubmit} disabled={updateListing.isPending}>
            {updateListing.isPending ? <ButtonLoader /> : null}
            {t('stores.saveListing')}
          </KitButton>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
