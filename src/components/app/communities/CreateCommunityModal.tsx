import { useSurfaceDraft } from '@/hooks/use-surface-draft';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Image from "@/components/ui/cut-icons/images";


import { KitButton } from '@/components/app/page-kit/PageKit';
import { Switch } from '@/components/ui/switch';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { useCreateCommunity, uploadCommunityMedia } from '@/hooks/use-communities';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';

interface CreateCommunityModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export async function resolveUniqueSlug(baseSlug: string): Promise<string> {
  const { data } = await supabase
    .from('communities')
    .select('slug')
    .ilike('slug', `${baseSlug}%`);

  if (!data || data.length === 0) return baseSlug;

  const taken = new Set(data.map(d => d.slug.toLowerCase()));
  if (!taken.has(baseSlug)) return baseSlug;

  for (let i = 2; i < 100; i++) {
    const candidate = `${baseSlug}${i}`;
    if (!taken.has(candidate)) return candidate;
  }
  return `${baseSlug}${Date.now()}`;
}

export function CreateCommunityModal({ open, onOpenChange }: CreateCommunityModalProps) {
  const navigate = useNavigate();
  const createMutation = useCreateCommunity();
  const [name, setName] = useSurfaceDraft("components/app/communities/CreateCommunityModal.tsx:name", '');
  const [description, setDescription] = useSurfaceDraft("components/app/communities/CreateCommunityModal.tsx:description", '');
  const [isPrivate, setIsPrivate] = useState(false);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const { t } = useTranslation();

  const baseSlug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const handleSubmit = async () => {
    if (!name.trim() || name.trim().length < 3) {
      toast.error(t('communities.nameMinLength'));
      return;
    }
    if (!baseSlug) {
      toast.error(t('communities.invalidName'));
      return;
    }

    setSubmitting(true);
    try {
      const slug = await resolveUniqueSlug(baseSlug);

      let avatar_url: string | undefined;
      if (avatarFile) {
        avatar_url = await uploadCommunityMedia(avatarFile, slug, 'avatar');
      }

      const community = await createMutation.mutateAsync({
        name: name.trim(),
        slug,
        description: description.trim() || undefined,
        avatar_url,
        is_private: isPrivate,
      });

      onOpenChange(false);
      setName.complete(name, '');
      setDescription.complete(description, '');
      setIsPrivate(false);
      setAvatarFile(null);
      setAvatarPreview(null);
      navigate(`/app/communities/${community.slug}`);
    } catch {
      // error toast is handled by mutation
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent column glass hideHandle>
        <DrawerHeader className="pb-3 pr-12 text-left">
          <DrawerTitle className="text-white text-lg">{t('communities.createCommunity')}</DrawerTitle>
        </DrawerHeader>
        <div className="px-4 pb-6 space-y-4">
          <div className="flex items-center gap-3">
            <label className="w-14 h-14 rounded-xl bg-white/[0.06] border border-white/[0.1] flex items-center justify-center cursor-pointer overflow-hidden hover:bg-white/[0.1] transition-colors">
              {avatarPreview ? (
                <img src={avatarPreview} alt="" className="w-full h-full object-cover" />
              ) : (
                <Image className="w-5 h-5 text-zinc-500" />
              )}
              <input type="file" accept="image/*" className="hidden" onChange={handleAvatarChange} />
            </label>
            <div className="flex-1">
              <input
                type="text"
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder={t('communities.communityName')}
                maxLength={50}
                className="w-full h-10 px-3 bg-white/[0.04] border border-white/[0.08] rounded-xl text-white placeholder:text-zinc-500 outline-none text-sm"
              />
              <p className="mt-1 h-4 truncate pl-1 text-xs text-zinc-500">{baseSlug && `riftn.com/app/communities/${baseSlug}`}</p>
            </div>
          </div>

          <textarea
            value={description}
            onChange={e => setDescription(e.target.value)}
            placeholder={t('communities.whatsItAbout')}
            maxLength={500}
            rows={3}
            className="w-full px-3 py-2 bg-white/[0.04] border border-white/[0.08] rounded-xl text-white placeholder:text-zinc-500 outline-none text-sm resize-none"
          />

          <label className="flex items-center justify-between py-1 cursor-pointer">
            <span className="text-sm text-white">{t('communities.privateCommunity')}</span>
            <Switch checked={isPrivate} onCheckedChange={setIsPrivate} className="data-[state=checked]:bg-white" />
          </label>

          <KitButton className="w-full" onClick={handleSubmit} disabled={submitting || !name.trim()}>
            {submitting ? t('communities.creating') : t('communities.createCommunity')}
          </KitButton>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
