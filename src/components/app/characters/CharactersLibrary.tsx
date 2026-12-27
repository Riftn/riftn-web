import { useTranslation, useTranslation as _useCopy } from 'react-i18next';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
import { useMemo, useState } from 'react';
import Trash2 from "@/components/ui/cut-icons/delete";
import Pencil from "@/components/ui/cut-icons/edit";
import Copy from "@/components/ui/cut-icons/copy";
import Check from "@/components/ui/cut-icons/check";

import Search from "@/components/ui/cut-icons/search";
import Plus from "@/components/ui/cut-icons/add";

import { Input } from '@/components/ui/input';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { GlowTabs } from '@/components/app/page-kit/GlowTabs';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { useUserCharacters, useDeleteCharacter, type UserCharacter } from '@/hooks/use-user-characters';
import { CharacterCreateModal } from './CharacterCreateModal';
import { AppState } from '@/components/app/AppState';
import { LoadFailed } from '@/components/app/LoadFailed';

type Filter = 'mine' | 'public';

const mediaButton = 'flex h-9 w-9 items-center justify-center rounded-[10px] bg-black/60 text-white active:scale-[0.97]';

/** `onUse` puts a character into the Creator page's composer. */
export function CharactersLibrary({ onUse }: { onUse?: (character: UserCharacter) => void }) {
  const { t } = useTranslation();
  const { t: _copy } = _useCopy();
  const { walletAddress, openLoginModal } = useAuth();
  const { data: characters = [], isLoading, isError, refetch } = useUserCharacters();
  const del = useDeleteCharacter();
  const [query, setQuery] = useSurfaceDraft("components/app/characters/CharactersLibrary.tsx:query", '');
  const [filter, setFilter] = useState<Filter>('mine');
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<UserCharacter | null>(null);
  const [deleting, setDeleting] = useState<UserCharacter | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const wallet = walletAddress?.toLowerCase();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return characters.filter((c) => {
      if (filter === 'mine') {
        if (!wallet || c.creator_wallet_address.toLowerCase() !== wallet) return false;
      } else {
        if (c.visibility !== 'public') return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.slug.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q)
      );
    });
  }, [characters, query, filter, wallet]);

  const copyMention = (slug: string, id: string) => {
    navigator.clipboard.writeText(`@${slug}`);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1200);
    toast.success(_copy("copy.6d4890f47d49", { defaultValue: "Copied @{{value1}}", value1: slug }));
  };

  const handleDelete = async (c: UserCharacter) => {
    try {
      await del.mutateAsync(c.id);
      toast.success(_copy("copy.05ac5243905f", { defaultValue: "Character deleted" }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : _copy("copy.f625b14e1b2c", { defaultValue: "Couldn't delete" }));
    }
  };

  const create = () => {
    if (!walletAddress) { openLoginModal(); return; }
    setEditing(null);
    setCreateOpen(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 data-cr-heading>{t('creator.toolCharacters')}</h2>
          <p className="mt-1 text-[13px] text-white/70">{_copy("copy.79cdf0fb778e", { defaultValue: "Save people, mascots, or styles with reference photos. Use them in any image or video prompt with" })}{' '}
            <span className="text-white">{_copy("copy.ef32a73d0f93", { defaultValue: "@name" })}</span>.
          </p>
        </div>
        <KitButton onClick={create}><Plus className="h-4 w-4" />{_copy("copy.4708d98a07eb", { defaultValue: "New character" })}</KitButton>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <GlowTabs value={filter} onChange={setFilter} tabs={[
          { id: 'mine', label: _copy("copy.5688d8c6e5d9", { defaultValue: "My characters" }) },
          { id: 'public', label: _copy("copy.591935b15b1c", { defaultValue: "Public" }) },
        ]} />
        <div className="relative sm:ms-auto sm:w-72">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/60" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={_copy("copy.ca569b663bd7", { defaultValue: "Search characters…" })}
            aria-label={_copy("copy.ca569b663bd7", { defaultValue: "Search characters…" })}
            className="rounded-[10px] border-white/10 bg-white/5 ps-9"
          />
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="aspect-[3/4] rounded-xl theme-skeleton" />
          ))}
        </div>
      ) : isError && !characters.length ? (
        <LoadFailed onRetry={refetch} size="section" />
      ) : filtered.length === 0 ? (
        <AppState
          icon={query ? 'search' : 'profile'}
          title={query
            ? _copy("copy.5ce6ec90ac07", { defaultValue: "No characters match your search" })
            : filter === 'mine' ? _copy("copy.cc52c8c41b88", { defaultValue: "No characters yet" }) : _copy("copy.4572ea7d20e3", { defaultValue: "No public characters yet" })}
          description={query ? _copy("copy.aae7b50a919a", { defaultValue: "Try a different name or description." }) : filter === 'mine' ? _copy("copy.d9a8544a6162", { defaultValue: "Create a character to get started." }) : undefined}
          kind={query ? 'search-empty' : 'empty'}
          size="section"
          primaryAction={filter === 'mine' && !query ? { label: _copy("copy.4708d98a07eb", { defaultValue: "New character" }), onClick: create } : undefined}
        />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {filtered.map((c) => {
            const isOwner = wallet && c.creator_wallet_address.toLowerCase() === wallet;
            const cover = c.primary_image_url || c.reference_image_urls[0];
            return (
              <article key={c.id} className="min-w-0">
                <div data-on-media className="relative aspect-[3/4] overflow-hidden rounded-xl bg-white/5">
                  {cover && <img src={cover} alt={c.name} loading="lazy" decoding="async" className="h-full w-full object-cover" />}
                  {c.visibility === 'public' && (
                    <span data-keep-dark className="absolute start-2 top-2 rounded-lg bg-black/60 px-2 py-1 text-[11px] font-semibold leading-none text-white">{_copy("copy.591935b15b1c", { defaultValue: "Public" })}</span>
                  )}
                  {isOwner && (
                    // Always shown: phones have no hover to reveal them with.
                    <div className="absolute end-2 top-2 flex gap-2">
                      <button type="button" aria-label={t('common.edit')} title={t('common.edit')} onClick={() => { setEditing(c); setCreateOpen(true); }} className={mediaButton}>
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button type="button" aria-label={t('common.delete')} title={t('common.delete')} onClick={() => setDeleting(c)} className={mediaButton}>
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
                <h3 className="mt-2 truncate text-[14px] font-semibold text-white">{c.name}</h3>
                <button type="button" onClick={() => copyMention(c.slug, c.id)} className="flex min-h-8 max-w-full items-center gap-1.5 text-[13px] text-white/70">
                  {copiedId === c.id ? <Check className="h-3.5 w-3.5 shrink-0" /> : <Copy className="h-3.5 w-3.5 shrink-0" />}
                  <span className="truncate">@{c.slug}</span>
                </button>
                {c.description && <p className="line-clamp-2 text-[13px] leading-snug text-white/70">{c.description}</p>}
                {onUse && <div className="mt-2 grid"><KitButton variant="quiet" onClick={() => onUse(c)}>{t('skills.use')}</KitButton></div>}
              </article>
            );
          })}
        </div>
      )}

      <AlertDialog open={!!deleting} onOpenChange={(open) => { if (!open) setDeleting(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{_copy("copy.1c00ceb37991", { defaultValue: "Delete character \"{{value1}}\"?", value1: deleting?.name ?? '' })}</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (deleting) void handleDelete(deleting); }}>{t('common.delete')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <CharacterCreateModal open={createOpen} onOpenChange={setCreateOpen} editing={editing} />
    </div>
  );
}
