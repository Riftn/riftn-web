import { useSurfaceDraft } from '@/hooks/use-surface-draft';
import { holderGateOf } from '@/hooks/use-holder-gate';
import { HolderGateChip } from './HolderGateChip';
import { CommunityKindChip } from './CommunityKindChip';
import { useRef, useState, useCallback } from 'react';
import { TrendingUp } from "lucide-react";
import Users from "@/components/ui/cut-icons/communities";
import Camera from "@/components/ui/cut-icons/camera";
import Pencil from "@/components/ui/cut-icons/edit";
import Check from "@/components/ui/cut-icons/check";
import X from "@/components/ui/cut-icons/close";
import { CommunityTickerSearch } from './CommunityTickerSearch';
import type { DexPair } from '@/hooks/use-dexscreener';
import { uploadCommunityMedia, useUpdateCommunity } from '@/hooks/use-communities';
import type { Community } from '@/hooks/use-communities';
import { dehubLinkFor } from '@/lib/dehub-links';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { DescriptionWithLinks } from './DescriptionWithLinks';
import { storageImage, deviceWidth, isMdUp } from '@/lib/media-url';
import { viewerShareUrl } from '@/lib/share-url';
import { trackShare } from '@/lib/analytics';
import { formatCount } from '@/lib/format-count';

interface CommunityHeaderProps {
  community: Community;
  /** Holds change_info — inline name/description/avatar/banner/ticker editing. */
  canEdit: boolean;
  onOpenAbout?: () => void;
}

/**
 * The community info card: banner, photo, name, link, kind, description,
 * member count and (for editors) inline editing + the ticker. Actions live in
 * CommunityTopBar. Shown in the desktop side panel and atop the About tab.
 */
export function CommunityHeader({ community, canEdit, onOpenAbout }: CommunityHeaderProps) {
  const bannerInputRef = useRef<HTMLInputElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const updateMutation = useUpdateCommunity();
  const holderGate = holderGateOf(community);
  const [uploading, setUploading] = useState<'avatar' | 'banner' | null>(null);
  const [showTickerInput, setShowTickerInput] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [editingDesc, setEditingDesc] = useState(false);
  const [nameInput, setNameInput] = useSurfaceDraft("src/components/app/communities/CommunityHeader.tsx:nameInput", community.name, community.id);
  const [descInput, setDescInput] = useSurfaceDraft("src/components/app/communities/CommunityHeader.tsx:descInput", community.description || '', community.id);
  const { t } = useTranslation();

  const handleMediaChange = useCallback(async (file: File, type: 'avatar' | 'banner') => {
    setUploading(type);
    try {
      const url = await uploadCommunityMedia(file, community.slug, type);
      await updateMutation.mutateAsync({
        id: community.id,
        [type === 'avatar' ? 'avatar_url' : 'banner_url']: url,
      });
    } catch {
      toast.error(t('communities.failedUpload', { type }));
    } finally {
      setUploading(null);
    }
  }, [community.id, community.slug, updateMutation, t]);

  const handleMediaRemove = useCallback(async (type: 'avatar' | 'banner') => {
    setUploading(type);
    try {
      await updateMutation.mutateAsync({
        id: community.id,
        [type === 'avatar' ? 'avatar_url' : 'banner_url']: null,
      });
    } finally {
      setUploading(null);
    }
  }, [community.id, updateMutation]);

  const avatarSrc = storageImage(community.avatar_url, deviceWidth(72));
  const hasBanner = !!community.banner_url;

  return (
    <div data-community-card className="relative p-4">
      {/* Hero: the banner when there is one. Without one, a soft glow made from
          the community photo itself, so every page gets colour, not a grey box. */}
      {hasBanner ? (
        <div
          data-community-banner
          className="h-28 rounded-xl bg-white/[0.04] overflow-hidden relative group"
          onClick={canEdit ? () => bannerInputRef.current?.click() : undefined}
          style={canEdit ? { cursor: 'pointer' } : undefined}
        >
          <img src={storageImage(community.banner_url, deviceWidth(isMdUp() ? 680 : 430))} alt="" className="w-full h-full object-cover" fetchPriority="high" />
          {canEdit && (
            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
              <Camera className="w-6 h-6 text-white" />
            </div>
          )}
          {canEdit && uploading !== 'banner' && (
            <button
              type="button"
              data-community-banner-remove
              onClick={e => { e.stopPropagation(); void handleMediaRemove('banner'); }}
              aria-label={t('common.remove', { defaultValue: 'Remove' })}
              title={t('common.remove', { defaultValue: 'Remove' })}
              className="absolute top-2 right-2 z-10 w-7 h-7 rounded-full bg-black/70 border border-white/20 flex items-center justify-center text-white sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          {uploading === 'banner' && (
            <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
              <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
            </div>
          )}
        </div>
      ) : (
        <div data-community-aura className="h-20 relative">
          <div aria-hidden className="pointer-events-none absolute -inset-x-3 -top-3 h-72 overflow-hidden [mask-image:radial-gradient(ellipse_60%_55%_at_50%_35%,black_40%,transparent_100%)]">
            {avatarSrc ? (
              <img src={avatarSrc} alt="" className="absolute left-1/2 top-6 w-72 h-72 -translate-x-1/2 object-cover rounded-full blur-3xl opacity-60 scale-150 saturate-150" />
            ) : (
              <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_40%,rgba(255,255,255,0.10),transparent_65%)]" />
            )}
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={() => bannerInputRef.current?.click()}
              className="absolute right-0 top-0 inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs text-zinc-300 bg-black/40 border border-white/15 hover:text-white hover:bg-black/60 transition-colors"
            >
              {uploading === 'banner'
                ? <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                : <Camera className="w-3.5 h-3.5" />}
              {t('communities.addBanner', { defaultValue: 'Add banner' })}
            </button>
          )}
        </div>
      )}
      {canEdit && (
        <input
          ref={bannerInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={e => {
            const f = e.target.files?.[0];
            if (f) handleMediaChange(f, 'banner');
            e.target.value = '';
          }}
        />
      )}

      {/* Centered identity: photo, name, chips, description, members, actions */}
      <div className={`relative z-10 flex flex-col items-start px-1 text-left ${hasBanner ? '-mt-9' : '-mt-12'}`}>
        <div
          className="w-[72px] h-[72px] rounded-avatar bg-black border-[3px] border-black flex items-center justify-center overflow-hidden flex-shrink-0 relative group"
          onClick={canEdit ? () => avatarInputRef.current?.click() : undefined}
          style={canEdit ? { cursor: 'pointer' } : undefined}
        >
          {avatarSrc ? (
            <img src={avatarSrc} alt={community.name} className="w-full h-full object-cover rounded-avatar" />
          ) : (
            <Users className="w-7 h-7 text-zinc-500" />
          )}
          {canEdit && (
            <>
              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                <Camera className="w-5 h-5 text-white" />
              </div>
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={e => {
                  const f = e.target.files?.[0];
                  if (f) handleMediaChange(f, 'avatar');
                  e.target.value = '';
                }}
              />
            </>
          )}
          {canEdit && !!community.avatar_url && uploading !== 'avatar' && (
            <button
              type="button"
              data-community-avatar-remove
              onClick={e => { e.stopPropagation(); void handleMediaRemove('avatar'); }}
              aria-label={t('common.remove', { defaultValue: 'Remove' })}
              title={t('common.remove', { defaultValue: 'Remove' })}
              className="absolute top-1.5 right-1.5 z-10 w-6 h-6 rounded-full bg-black/70 border border-white/20 flex items-center justify-center text-white sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
            >
              <X className="w-3 h-3" />
            </button>
          )}
          {uploading === 'avatar' && (
            <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
              <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
            </div>
          )}
        </div>

        {/* Name */}
        <div className="mt-2.5 max-w-full">
          {canEdit && editingName ? (
            <div className="flex items-center gap-1.5">
              <input
                value={nameInput}
                onChange={e => setNameInput(e.target.value)}
                className="flex-1 bg-white/[0.06] border border-white/[0.1] rounded-lg px-2 py-1 text-xl font-bold text-white text-center outline-none focus:border-white/20"
                autoFocus
                onKeyDown={e => {
                  if (e.key === 'Enter' && nameInput.trim()) {
                    updateMutation.mutate({ id: community.id, name: nameInput.trim() } as any, { onSuccess: () => { setNameInput.complete(nameInput, nameInput); setEditingName(false); } });
                  }
                  if (e.key === 'Escape') { setNameInput(community.name); setEditingName(false); }
                }}
              />
              <button onClick={() => {
                if (nameInput.trim()) updateMutation.mutate({ id: community.id, name: nameInput.trim() } as any, { onSuccess: () => { setNameInput.complete(nameInput, nameInput); setEditingName(false); } });
              }} className="text-white hover:text-green-400"><Check className="w-4 h-4" /></button>
              <button onClick={() => { setNameInput(community.name); setEditingName(false); }} className="text-zinc-500 hover:text-white"><X className="w-3.5 h-3.5" /></button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 group/name">
              <h1 className="text-lg font-bold tracking-tight text-white truncate">
                {onOpenAbout ? (
                  <button type="button" className="block max-w-full truncate" onClick={onOpenAbout} title={t('communities.about')}>
                    {community.name}
                  </button>
                ) : community.name}
              </h1>
              {canEdit && (
                <button onClick={() => setEditingName(true)} className="opacity-0 group-hover/name:opacity-100 text-zinc-500 hover:text-white transition-all">
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
          {community.slug && (
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(viewerShareUrl(dehubLinkFor.community(community.slug)));
                trackShare('copy_link', { kind: 'community' });
                toast.success(t('communities.linkCopied'));
              }}
              className="mt-0.5 block max-w-full truncate text-left text-[13px] text-zinc-400 hover:text-white transition-colors"
              data-testid="community-handle"
            >
              riftn/{community.slug.toLowerCase()}
            </button>
          )}
        </div>

          <div className="flex flex-wrap items-center gap-x-1.5 [&>p]:mr-0">
            {holderGate && <HolderGateChip gate={holderGate} />}
            <CommunityKindChip community={community} />
            {community.ticker_symbol && !canEdit && (
              <p className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-white/[0.1] bg-white/[0.05] px-2.5 py-1 text-xs text-zinc-300">
                <TrendingUp className="w-3 h-3" />${community.ticker_symbol}
              </p>
            )}
          </div>

        {/* Description */}
        {canEdit && editingDesc ? (
          <div className="mt-2.5 w-full flex items-start gap-1.5 text-left">
            <textarea
              value={descInput}
              onChange={e => setDescInput(e.target.value)}
              rows={2}
              className="flex-1 bg-white/[0.06] border border-white/[0.1] rounded-lg px-2.5 py-1.5 text-sm text-white placeholder:text-zinc-600 outline-none focus:border-white/20 resize-none"
              placeholder={t('communities.communityDescription')}
              autoFocus
            />
            <button onClick={() => {
              updateMutation.mutate({ id: community.id, description: descInput.trim() || null } as any, { onSuccess: () => { setDescInput.complete(descInput, descInput); setEditingDesc(false); } });
            }} className="text-white hover:text-green-400 mt-1"><Check className="w-4 h-4" /></button>
            <button onClick={() => { setDescInput(community.description || ''); setEditingDesc(false); }} className="text-zinc-500 hover:text-white mt-1"><X className="w-3.5 h-3.5" /></button>
          </div>
        ) : (community.description || canEdit) ? (
          <div className="mt-2.5 max-w-full group/desc flex items-start gap-1.5">
            {community.description ? (
              <DescriptionWithLinks text={community.description} />
            ) : (
              <p className="text-zinc-600 text-sm italic">{t('communities.addDescription')}</p>
            )}
            {canEdit && (
              <button onClick={() => setEditingDesc(true)} className="opacity-0 group-hover/desc:opacity-100 text-zinc-500 hover:text-white transition-all flex-shrink-0 mt-0.5">
                <Pencil className="w-3 h-3" />
              </button>
            )}
          </div>
        ) : null}

        <p className="mt-2.5 text-sm text-zinc-400">
          <span className="font-bold text-white tabular-nums">{formatCount(community.member_count)}</span> {t('communities.members')}
        </p>

      </div>

      {/* Ticker */}
      {canEdit && (
        <div className="relative z-10 mt-3 flex px-1">
          {community.ticker_symbol ? (
            <div className="flex items-center gap-2">
              <span className="text-xs text-zinc-400 flex items-center gap-1">
                <TrendingUp className="w-3 h-3" />
                {t('communities.ticker')}: <span className="text-white font-medium">${community.ticker_symbol}</span>
              </span>
              <button
                onClick={() => updateMutation.mutate({
                  id: community.id,
                  ticker_symbol: null,
                  ticker_contract_address: null,
                  ticker_chain_id: null,
                  ticker_pair_address: null,
                } as any)}
                className="text-zinc-600 hover:text-red-400 transition-colors"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ) : showTickerInput ? (
            <CommunityTickerSearch
              onSelect={(pair: DexPair) => {
                updateMutation.mutate({
                  id: community.id,
                  ticker_symbol: pair.baseToken.symbol,
                  ticker_contract_address: pair.baseToken.address,
                  ticker_chain_id: pair.chainId,
                  ticker_pair_address: pair.pairAddress,
                } as any, {
                  onSuccess: () => {
                    setShowTickerInput(false);
                  }
                });
              }}
              onCancel={() => setShowTickerInput(false)}
            />
          ) : (
            <button
              onClick={() => setShowTickerInput(true)}
              className="text-xs text-zinc-500 hover:text-white flex items-center gap-1 transition-colors"
            >
              <TrendingUp className="w-3 h-3" />
              {t('communities.assignTicker')}
            </button>
          )}
        </div>
      )}

    </div>
  );
}
