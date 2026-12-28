import { useSurfaceDraft } from '@/hooks/use-surface-draft';
import { AppState } from '@/components/app/AppState';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import Search from "@/components/ui/cut-icons/search";
import Plus from "@/components/ui/cut-icons/add";

import { Input } from '@/components/ui/input';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { useAuth } from '@/contexts/AuthContext';
import { useUserSkills, type UserSkill } from '@/hooks/use-user-skills';
import { SkillCard } from './SkillCard';
import { SkillCreateModal } from './SkillCreateModal';
import { SkillDetailDrawer } from './SkillDetailDrawer';
import { LoadFailed } from '@/components/app/LoadFailed';

type Filter = 'all' | 'featured' | 'mine';

/**
 * The filter values are compared against, not printed — `filter === f` decides
 * what renders — so they stay English and map to keys at the point of drawing.
 */
const FILTER_KEYS: Record<Filter, string> = {
  all: 'skills.filterAll',
  featured: 'skills.filterFeatured',
  mine: 'skills.filterMine',
};

/** `bare`: the pop-up around it already says what this is. */
export function SkillsLibrary({ bare }: { bare?: boolean }) {
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  const navigate = useNavigate();
  const { data: skills = [], isLoading, isLoadingError, refetch } = useUserSkills();
  const [query, setQuery] = useSurfaceDraft("components/app/skills/SkillsLibrary.tsx:query", '');
  const [filter, setFilter] = useState<Filter>('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<UserSkill | null>(null);
  const [detail, setDetail] = useState<UserSkill | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const wallet = walletAddress?.toLowerCase();
    return skills.filter((s) => {
      if (filter === 'featured' && !s.is_featured) return false;
      if (filter === 'mine' && (!wallet || s.creator_wallet_address.toLowerCase() !== wallet)) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        (s.creator_username ?? '').toLowerCase().includes(q) ||
        s.trigger_phrases.some((p) => p.toLowerCase().includes(q))
      );
    });
  }, [skills, query, filter, walletAddress]);

  return (
    <div className="space-y-4">
      {!bare && <h2 className="text-lg font-semibold text-white">{t('skills.skills')}</h2>}

      <div className="flex items-center gap-2">
      <div className="relative min-w-0 flex-1">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('common.search')}
          className="pl-9 bg-white/5 border-white/10"
        />
      </div>
        <KitButton
          variant="quiet"
          className="shrink-0"
          onClick={() => { setEditing(null); setCreateOpen(true); }}
          disabled={!walletAddress}
        >
          <Plus className="w-4 h-4" /> {t('skills.createSkill')}
        </KitButton>
      </div>

      {/* Filter — full-width segmented control, one row of its own so it never
          crowds the search field or the Create button. */}
      <div role="tablist" aria-label={t('skills.filterSkills')} className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/10">
        {(['all', 'featured', 'mine'] as const).map((f) => {
          const active = filter === f;
          return (
            <button
              key={f}
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(f)}
              className={`flex items-center justify-center gap-1.5 h-9 rounded-lg text-xs font-medium transition-all active:scale-[0.98] ${
                active
                  ? 'bg-white/[0.12] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]'
                  : 'text-zinc-400 hover:text-white hover:bg-white/[0.04]'
              }`}
            >
              {t(FILTER_KEYS[f])}
            </button>
          );
        })}
      </div>

      {isLoading ? (
        <PageRowsLoading rows={4} bare />
      ) : isLoadingError && !skills.length ? (
        <LoadFailed icon="assistant" onRetry={refetch} size="section" />
      ) : filtered.length === 0 ? (
        <AppState icon="assistant" title={query ? t('skills.noSearchMatch') : filter === 'mine' ? t('skills.noneCreatedYet') : t('skills.noneYet')} />
      ) : (
        <div className="divide-y divide-white/10">
          {filtered.map((s) => (
            <SkillCard key={s.id} skill={s} onClick={() => navigate(`/app/assistant?skill=${s.slug}`)} />
          ))}
        </div>
      )}

      <SkillCreateModal open={createOpen} onOpenChange={setCreateOpen} editing={editing} />
      <SkillDetailDrawer
        skill={detail}
        open={!!detail}
        onOpenChange={(v) => !v && setDetail(null)}
        onEdit={(s) => { setEditing(s); setCreateOpen(true); }}
      />
    </div>
  );
}
