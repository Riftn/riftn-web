import { askConfirm } from '@/lib/ask';
import { dropZeroCounts } from '@/lib/drop-zero-counts';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
/**
 * One pack — /packs/:slug
 *
 * The share link for a pack, like Telegram's addstickers links: anyone can
 * look, anyone signed in can add it to their picker. The owner also edits it
 * here — upload or paste items, remove them, rename, delete. Item caps come
 * from the owner's badge tier and are enforced by the creator-packs function.
 */

import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Loader2 } from "lucide-react";
import Check from "@/components/ui/cut-icons/check";
import Link2 from "@/components/ui/cut-icons/link";
import Pencil from "@/components/ui/cut-icons/edit";
import Trash2 from "@/components/ui/cut-icons/delete";
import Upload from "@/components/ui/cut-icons/upload";

import Plus from "@/components/ui/cut-icons/add";
import X from "@/components/ui/cut-icons/close";

import { cn } from '@/lib/utils';
import { SEOHead } from '@/components/SEOHead';
import { DeHubPageLoader } from '@/components/app/DeHubLoader';
import { useAuth } from '@/contexts/AuthContext';
import {
  PACK_UPLOAD_TYPES,
  addPackItems,
  deletePack,
  fetchPackBySlug,
  packKeys,
  removePackItem,
  renamePack,
  savePack,
  unsavePack,
  uploadPackImage,
  useInvalidatePacks,
  usePackItems,
  usePackStatus,
  useSavedPacks,
  type NewPackItem,
  type PackKind,
} from '@/lib/creator-packs/api';
import { packName } from '@/lib/creator-packs/name';
import { normaliseShortcode, parseEmojiSource, probeImage } from '@/lib/emoji/custom-emoji-import';
import { PackCover } from '@/components/app/packs/PackPickerParts';
import { packErrorMessage } from '@/components/app/packs/PackGate';
import { Skeleton } from '@/components/ui/skeleton';
import { IslandAction, KitButton, PageBody, PageEmpty, PageIsland, PageSection } from '@/components/app/page-kit/PageKit';
import { viewerShareUrl } from '@/lib/share-url';
import { trackShare } from '@/lib/analytics';
import { usePersonName } from '@/hooks/use-person-name';
import { LoadFailed } from '@/components/app/LoadFailed';
import { StatusNote } from '@/components/app/StatusNote';

const KIND_LABEL: Record<PackKind, string> = {
  emoji: 'creatorPacks.kind.emoji',
  sticker: 'creatorPacks.kind.sticker',
  gif: 'creatorPacks.kind.gif',
};

/** The packs list, open on this kind's tab. */
const packsOf = (kind: PackKind) => kind === 'emoji' ? '/packs' : `/packs?kind=${kind}`;

export default function PackPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { walletAddress, isAuthenticated, openLoginModal } = useAuth();
  const invalidate = useInvalidatePacks();

  const { data: pack, isLoading, isLoadingError, refetch } = useQuery({
    queryKey: packKeys.slug(slug),
    queryFn: () => fetchPackBySlug(slug),
    enabled: !!slug,
  });
  const ownerName = usePersonName(pack?.owner);
  const items = usePackItems(pack ? [pack] : undefined);
  const saved = useSavedPacks(walletAddress);
  const isOwner = !!pack && !!walletAddress && pack.owner === walletAddress.toLowerCase();
  const status = usePackStatus(isOwner ? walletAddress : null);
  const isSaved = !!pack && (saved.data ?? []).some((p) => p.id === pack.id);

  const [busy, setBusy] = useState(false);
  const [editingName, setEditingName] = useSurfaceDraft<string | null>("src/pages/app/PackPage.tsx:editingName", null, slug);
  const [link, setLink] = useSurfaceDraft("pages/app/PackPage.tsx:link", '');
  const [label, setLabel] = useSurfaceDraft("pages/app/PackPage.tsx:label", '');
  const fileRef = useRef<HTMLInputElement>(null);

  if (isLoading) return <DeHubPageLoader />;
  if (!pack) {
    return (
      <div className="min-h-screen">
        <SEOHead title={t('creatorPacks.notFound')} noindex />
        <PageIsland className="max-w-2xl mx-auto" back backFallback="/packs" title={t('creatorPacks.title')} />
        <PageBody measure className="mx-auto">
          {isLoadingError ? <LoadFailed icon="images" onRetry={refetch} size="section" /> : <PageEmpty
            icon="images"
            title={t('creatorPacks.notFound')}
            action={
              <Link to="/packs" data-kit-button="quiet">{t('creatorPacks.browse')}</Link>
            }
          />}
        </PageBody>
      </div>
    );
  }

  const list = items.data?.[pack.id] ?? [];
  const cap = status.data?.limits.items[pack.kind];
  const room = cap === undefined ? Infinity : Math.max(0, cap - list.length);
  const shareUrl = `https://riftn.com/packs/${pack.slug}`;
  const kindLabel = t(KIND_LABEL[pack.kind]);
  const shownName = packName(t, pack);
  const description = t('creatorPacks.seoPackDescription', { name: shownName, kind: kindLabel, count: pack.item_count });

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      console.error('[creator-packs]', err);
      toast.error(packErrorMessage(err, t, pack.kind));
    } finally {
      setBusy(false);
    }
  };

  const refresh = async () => {
    await invalidate();
  };

  const toggleSave = () => {
    if (!walletAddress) return openLoginModal();
    return run(async () => {
      if (isSaved) {
        await unsavePack(walletAddress, pack.id);
        toast.success(t('creatorPacks.removedFromPicker'));
      } else {
        await savePack(walletAddress, pack.id);
        toast.success(t('creatorPacks.addedToPicker'));
      }
      await refresh();
    });
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(viewerShareUrl(shareUrl));
      trackShare('copy_link', { kind: 'pack' });
      toast.success(t('creatorPacks.linkCopied'));
    } catch {
      toast.error(t('creatorPacks.errors.generic'));
    }
  };

  const nameFor = (raw: string, i: number) =>
    normaliseShortcode(label && i === 0 ? label : raw) || `${normaliseShortcode(pack.name) || 'emoji'}_${list.length + i + 1}`;

  const submit = (entries: NewPackItem[]) =>
    run(async () => {
      const { added, skipped } = await addPackItems(pack.id, entries);
      await refresh();
      toast.success(dropZeroCounts(t('creatorPacks.itemsAdded', { count: added, skipped })));
      setLink.complete(link, '');
      setLabel.complete(label, '');
    });

  const onFiles = (files: FileList | null) => {
    if (!files?.length || !walletAddress) return;
    const chosen = Array.from(files).slice(0, Math.min(room, 50));
    void run(async () => {
      const entries: NewPackItem[] = [];
      for (const [i, f] of chosen.entries()) {
        const imageUrl = await uploadPackImage(f, walletAddress, pack.kind);
        entries.push({
          imageUrl,
          animated: f.type === 'image/gif',
          shortcode: pack.kind === 'emoji' ? nameFor(f.name.replace(/\.\w+$/, ''), i) : undefined,
          emoji: pack.kind === 'sticker' ? label.trim() || undefined : undefined,
        });
      }
      const { added, skipped } = await addPackItems(pack.id, entries);
      await refresh();
      toast.success(dropZeroCounts(t('creatorPacks.itemsAdded', { count: added, skipped })));
      setLabel.complete(label, '');
    });
  };

  const onLink = async () => {
    const parsed = parseEmojiSource(link);
    if (!parsed) return toast.error(t('emojiPicker.errors.badImage'));
    if (!(await probeImage(parsed.imageUrl))) return toast.error(t('emojiPicker.errors.badImage'));
    await submit([
      {
        imageUrl: parsed.imageUrl,
        animated: parsed.animated,
        shortcode: pack.kind === 'emoji' ? nameFor(parsed.name ?? '', 0) : undefined,
        emoji: pack.kind === 'sticker' ? label.trim() || undefined : undefined,
      },
    ]);
  };

  const input =
    'h-9 px-2 rounded-md bg-white/5 border border-white/10 text-sm text-white placeholder:text-zinc-500 outline-none';

  return (
    <div className="min-h-screen">
      <SEOHead
        title={`${shownName}: ${kindLabel} | Riftn`}
        description={description}
        image={pack.cover_url ?? undefined}
        url={shareUrl}
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'ImageGallery',
          name: shownName,
          description,
          url: shareUrl,
          ...(pack.cover_url ? { image: pack.cover_url } : {}),
          numberOfItems: pack.item_count,
          dateCreated: pack.created_at,
        }}
      />
      <PageIsland
        className="max-w-2xl mx-auto"
        back
        backFallback={packsOf(pack.kind)}
        icon={
          <span className="block h-8 w-8 rounded-md bg-white/5 overflow-hidden p-0.5">
            <PackCover pack={pack} className="w-full h-full" />
          </span>
        }
        title={shownName}
        subtitle={
          <>
            {kindLabel} · {t('creatorPacks.itemCount', { count: pack.item_count })} {pack.save_count > 0 ? <>· {t('creatorPacks.saveCount', { count: pack.save_count })} </> : null}{ownerName && !/^0x/i.test(ownerName) ? <>· {t('creatorPacks.by', { owner: ownerName })}</> : null}
          </>
        }
        actions={
          isOwner && editingName === null ? (
            <IslandAction label={t('creatorPacks.rename')} onClick={() => setEditingName.initialize(pack.name)}>
              <Pencil className="h-[18px] w-[18px]" />
            </IslandAction>
          ) : undefined
        }
      >
        {editingName !== null ? (
          <div className="flex items-center gap-1">
            <input
              autoFocus
              value={editingName}
              onChange={(e) => setEditingName(e.target.value.slice(0, 64))}
              className={cn(input, 'flex-1 min-w-0')}
            />
            <button
              type="button"
              aria-label={t('creatorPacks.save')}
              disabled={busy || !editingName.trim()}
              onClick={() =>
                run(async () => {
                  await renamePack(pack.id, editingName.trim());
                  setEditingName.complete(editingName, null);
                  await refresh();
                })
              }
              className="p-2 rounded-md hover:bg-white/10 text-white"
            >
              <Check className="w-4 h-4" />
            </button>
            <button type="button" aria-label={t('emojiPicker.back')} onClick={() => setEditingName.complete(editingName, null)} className="p-2 rounded-md hover:bg-white/10 text-zinc-400">
              <X className="w-4 h-4" />
            </button>
          </div>
        ) : null}
      </PageIsland>

      <PageBody measure className="mx-auto space-y-3">
      <div className="flex flex-wrap gap-2">
        {!isOwner && (
          <KitButton variant={isSaved ? 'quiet' : 'primary'} disabled={busy} onClick={toggleSave}>
            {isAuthenticated
              ? isSaved ? t('creatorPacks.removeFromPicker') : t('creatorPacks.addToPicker')
              : t('creatorPacks.signInToAdd')}
          </KitButton>
        )}
        <KitButton variant="quiet" onClick={copyLink}>
          <Link2 className="w-4 h-4" />
          {t('creatorPacks.copyLink')}
        </KitButton>
        {isOwner && (
          <KitButton
            variant="quiet"
            disabled={busy}
            onClick={async () => {
              if (!(await askConfirm(t('creatorPacks.deleteConfirm', { name: pack.name }), { action: t('common.delete'), danger: true }))) return;
              void run(async () => {
                await deletePack(pack.id);
                await refresh();
                navigate(packsOf(pack.kind), { replace: true });
              });
            }}
            className="!text-red-400"
          >
            <Trash2 className="w-4 h-4" />
            {t('creatorPacks.deletePack')}
          </KitButton>
        )}
      </div>

      {isOwner && (
        <PageSection className="flex flex-col gap-2">
          <p className="text-sm font-medium text-white">
            {t('creatorPacks.addItems')}
            {cap !== undefined && <span className="text-zinc-500 font-normal"> · {list.length}/{cap}</span>}
          </p>
          {room === 0 ? (
            <StatusNote>{t('creatorPacks.errors.itemLimit')}</StatusNote>
          ) : (
            <>
              {pack.kind !== 'gif' && (
                <input
                  value={label}
                  onChange={(e) => setLabel(pack.kind === 'emoji' ? normaliseShortcode(e.target.value) : e.target.value.slice(0, 16))}
                  placeholder={t(pack.kind === 'emoji' ? 'creatorPacks.shortcodePlaceholder' : 'creatorPacks.stickerEmojiPlaceholder')}
                  className={input}
                />
              )}
              <div className="flex gap-2">
                <input
                  value={link}
                  onChange={(e) => setLink(e.target.value)}
                  placeholder={t('creatorPacks.linkPlaceholder')}
                  className={cn(input, 'flex-1 min-w-0')}
                />
                <button
                  type="button"
                  disabled={busy || !link.trim()}
                  onClick={onLink}
                  aria-label={t('creatorPacks.addFromLink')}
                  className="h-9 px-3 rounded-md bg-white/10 text-white text-sm disabled:opacity-45"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <KitButton variant="quiet" disabled={busy} onClick={() => fileRef.current?.click()}>
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                {t('creatorPacks.uploadFiles')}
              </KitButton>
              <input
                ref={fileRef}
                type="file"
                multiple
                accept={PACK_UPLOAD_TYPES.join(',')}
                className="hidden"
                onChange={(e) => {
                  onFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <p className="text-xs text-zinc-400 leading-snug">
                {t(pack.kind === 'gif' ? 'creatorPacks.uploadHintGif' : 'creatorPacks.uploadHint')}
              </p>
            </>
          )}
        </PageSection>
      )}

      <PageSection className="p-3">
      {items.isLoading ? (
        <div aria-busy className={cn('grid gap-2', pack.kind === 'gif' ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-4 sm:grid-cols-6')}>
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className={cn('w-full rounded-lg', pack.kind === 'gif' ? 'aspect-video' : 'aspect-square')} />
          ))}
        </div>
      ) : list.length ? (
        <div className={cn('grid gap-2', pack.kind === 'gif' ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-4 sm:grid-cols-6')}>
          {list.map((it) => (
            <div key={it.id} className="group relative flex flex-col items-center gap-1">
              <div className={cn('w-full rounded-lg overflow-hidden', pack.kind === 'gif' ? 'aspect-video' : 'aspect-square p-1.5')}>
                <img
                  src={it.image_url}
                  alt={it.shortcode ? `:${it.shortcode}:` : it.emoji ?? ''}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className={cn('w-full h-full', pack.kind === 'gif' ? 'object-cover' : 'object-contain')}
                />
              </div>
              {(it.shortcode || (isOwner && it.emoji)) && (
                <span className="text-xs text-zinc-400 truncate max-w-full">{it.shortcode ? `:${it.shortcode}:` : it.emoji}</span>
              )}
              {isOwner && (
                <button
                  type="button"
                  aria-label={t('creatorPacks.removeItem')}
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await removePackItem(pack.id, it.id);
                      await refresh();
                    })
                  }
                  className="absolute top-1 right-1 p-1 rounded-full bg-black/70 text-white focus:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <PageEmpty icon="images" title={t('creatorPacks.packEmpty')} />
      )}
      </PageSection>
      </PageBody>
    </div>
  );
}
