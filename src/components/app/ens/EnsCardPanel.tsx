/**
 * The card body for a .eth name (see EnsNameChip). Loaded only when a card is
 * opened, so pages that merely show a name pay nothing for it.
 */
import { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Copy, ExternalLink, Github, Globe, Send, ShieldCheck } from 'lucide-react';
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '@/components/ui/drawer';
import { clientNavigate } from '@/lib/client-navigate';
import { profilePath } from '@/lib/profile-path';
import { buildAvatarUrl } from '@/lib/media-url';
import { EnsAvatar, shortAddress, useEnsCard } from './EnsNameChip';

function XGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden>
      <path d="M4 4l16 16M20 4 4 20" />
    </svg>
  );
}

function SocialChip({ href, icon, label }: { href: string; icon: ReactNode; label: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer nofollow ugc"
      onClick={(e) => e.stopPropagation()}
      className="inline-flex h-7 max-w-full items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.06] px-2.5 text-xs font-semibold text-white/90 [@media(hover:hover)]:hover:bg-white/[0.1]"
      data-ens-social=""
    >
      {icon}
      <span className="truncate">{label}</span>
    </a>
  );
}

export function EnsCardBody({ name, close }: { name: string; close?: () => void }) {
  const { t } = useTranslation();
  const query = useEnsCard(name);
  const card = query.data;

  if (query.isLoading) {
    return (
      <div className="flex flex-col gap-3" aria-busy="true" data-ens-card="loading">
        <div className="flex items-center gap-3">
          <span className="h-14 w-14 shrink-0 animate-pulse rounded-[11px] bg-white/10" />
          <div className="flex flex-col gap-2">
            <span className="text-lg font-bold text-white">{name}</span>
            <span className="h-3 w-24 animate-pulse rounded bg-white/10" />
          </div>
        </div>
        <span className="h-3 w-full animate-pulse rounded bg-white/10" />
        <span className="sr-only">{t('ensCard.loading', { defaultValue: 'Looking up {{name}}', name })}</span>
      </div>
    );
  }

  if (query.isError) {
    return (
      <div className="flex flex-col gap-3" data-ens-card="error">
        <span className="text-lg font-bold text-white">{name}</span>
        <p className="text-sm text-white/75">{t('ensCard.unavailable', { defaultValue: 'Could not load this name. Try again.' })}</p>
        <button type="button" data-kit-button="quiet" onClick={() => void query.refetch()}>
          {t('ensCard.retry', { defaultValue: 'Try again' })}
        </button>
      </div>
    );
  }

  if (!card) {
    return (
      <div className="flex flex-col gap-2" data-ens-card="missing">
        <span className="text-lg font-bold text-white">{name}</span>
        <p className="text-sm text-white/75">{t('ensCard.notFound', { defaultValue: 'This name is not set up yet.' })}</p>
      </div>
    );
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(card.address);
      toast.success(t('ensCard.copied', { defaultValue: 'Address copied' }));
    } catch {
      /* clipboard refused: nothing to undo */
    }
  };
  const openProfile = () => {
    if (!card.account) return;
    close?.();
    clientNavigate(profilePath(card.account.username));
  };
  const site = card.url ? card.url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '') : null;

  return (
    <div className="flex flex-col gap-3" data-ens-card="ready">
      <div className="flex items-center gap-3">
        <EnsAvatar card={card} name={card.name} size={56} />
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-lg font-bold leading-tight text-white">
            <span className="truncate">{card.name}</span>
          </div>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); void copy(); }}
            className="mt-1 inline-flex items-center gap-1.5 text-[13px] font-semibold text-white/75 [@media(hover:hover)]:hover:text-white"
            aria-label={t('ensCard.copyAddress', { defaultValue: 'Copy address' })}
          >
            {shortAddress(card.address)}
            <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden />
          </button>
        </div>
      </div>

      {card.description && <p className="text-[13.5px] leading-[1.45] text-white/90 break-words">{card.description}</p>}

      {(card.twitter || card.github || card.telegram || card.url) && (
        <div className="flex flex-wrap gap-1.5">
          {card.twitter && <SocialChip href={`https://x.com/${card.twitter}`} icon={<XGlyph className="h-3.5 w-3.5 shrink-0" />} label={`@${card.twitter}`} />}
          {card.github && <SocialChip href={`https://github.com/${card.github}`} icon={<Github className="h-3.5 w-3.5 shrink-0" aria-hidden />} label={card.github} />}
          {card.telegram && <SocialChip href={`https://t.me/${card.telegram}`} icon={<Send className="h-3.5 w-3.5 shrink-0" aria-hidden />} label={card.telegram} />}
          {card.url && site && <SocialChip href={card.url} icon={<Globe className="h-3.5 w-3.5 shrink-0" aria-hidden />} label={site} />}
        </div>
      )}

      {card.account && (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); openProfile(); }}
          className="flex items-center gap-2.5 border-y border-white/10 py-2.5 text-left"
          data-ens-account=""
        >
          {card.account.avatar ? (
            <img src={buildAvatarUrl(card.account.address, card.account.avatar)} alt="" className="h-7 w-7 shrink-0 rounded-[6px] object-cover" />
          ) : (
            <EnsAvatar name={card.account.displayName || card.account.username} size={28} />
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13.5px] font-bold text-white">{card.account.displayName || card.account.username}</span>
            <span className="block truncate text-xs text-white/75">
              {t('ensCard.onRiftn', { defaultValue: 'On Riftn' })} · @{card.account.username}
            </span>
          </span>
          <span className="shrink-0 text-[13px] font-semibold text-white">{t('ensCard.viewProfile', { defaultValue: 'View profile' })}</span>
        </button>
      )}

      <div className="flex gap-2">
        <button type="button" data-kit-button="primary" className="flex-1" onClick={(e) => { e.stopPropagation(); void copy(); }}>
          <Copy className="h-4 w-4 shrink-0" aria-hidden />
          {t('ensCard.copyAddress', { defaultValue: 'Copy address' })}
        </button>
        <a
          href={`https://app.ens.domains/${encodeURIComponent(card.name)}`}
          target="_blank"
          rel="noopener noreferrer"
          data-kit-button="quiet"
          className="flex-1"
          onClick={(e) => e.stopPropagation()}
        >
          <ExternalLink className="h-4 w-4 shrink-0" aria-hidden />
          {t('ensCard.openEns', { defaultValue: 'Open on ENS' })}
        </a>
      </div>

      <div className="flex items-center justify-center gap-1.5 text-[11.5px] text-white/60">
        <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden />
        {t('ensCard.checked', { defaultValue: 'Checked on Ethereum' })}
      </div>
    </div>
  );
}


export function EnsCardSheet({ name, open, onOpenChange }: { name: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation();
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent glass data-ens-sheet="" onClick={(e) => e.stopPropagation()}>
        <DrawerTitle className="sr-only">{name}</DrawerTitle>
        <DrawerDescription className="sr-only">{t('ensCard.checked', { defaultValue: 'Checked on Ethereum' })}</DrawerDescription>
        <div className="px-4 pb-[max(env(safe-area-inset-bottom),20px)] pt-4">
          <EnsCardBody name={name} close={() => onOpenChange(false)} />
        </div>
      </DrawerContent>
    </Drawer>
  );
}

export default EnsCardBody;
