import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { askConfirm } from '@/lib/ask';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import { LiquidGlassBubble2 } from '@/components/ui/liquid-glass-bubble-2';
import Pencil from "@/components/ui/cut-icons/edit";
import Trash2 from "@/components/ui/cut-icons/delete";
import Sparkles from "@/components/ui/cut-icons/assistant";

import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useDeleteSkill, type UserSkill } from '@/hooks/use-user-skills';
import { SkillShareButton, SkillShareComposer } from './SkillShareButton';
import { PersonName } from '@/components/app/person/PersonName';

interface Props {
  skill: UserSkill | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onEdit: (s: UserSkill) => void;
}

export function SkillDetailDrawer({ skill, open, onOpenChange, onEdit }: Props) {
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  const del = useDeleteSkill();
  const navigate = useNavigate();
  const [sharing, setSharing] = useState(false);
  if (!skill) return null;
  const isOwner = walletAddress?.toLowerCase() === skill.creator_wallet_address.toLowerCase();

  const handleDelete = async () => {
    if (!(await askConfirm(t('skills.deleteConfirm', { name: skill.name }), { action: t('common.delete'), danger: true }))) return;
    try {
      await del.mutateAsync(skill.id);
      toast.success(t('skills.skillDeleted'));
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('skills.failed'));
    }
  };

  const handleUse = () => {
    navigate(`/app/assistant?skill=${skill.slug}`);
    onOpenChange(false);
  };

  return (
    <>
    <Drawer open={open && !sharing} onOpenChange={onOpenChange}>
      <DrawerContent column className="bg-zinc-900 border-white/10">
        <DrawerHeader>
          <DrawerTitle className="flex items-center gap-2">
            <Sparkles className="w-4 h-4" /> {skill.name}
            {skill.is_featured && <span className="text-[10px] px-2 py-0.5 rounded bg-white/10 text-white">{t('skills.featured')}</span>}
          </DrawerTitle>
        </DrawerHeader>
        <div className="px-4 pb-6 space-y-4 max-h-[70vh] overflow-y-auto">
          <p className="text-sm text-zinc-300">{skill.description}</p>
          <div>
            <div className="text-xs text-zinc-500 mb-1">{t('skills.creator')}</div>
            <div className="text-sm text-white"><PersonName handle address={skill.creator_wallet_address} person={{ username: skill.creator_username }} /> · {t('skills.usesCount', { count: skill.usage_count })}</div>
          </div>
          <div>
            <div className="text-xs text-zinc-500 mb-1">{t('skills.triggerPhrases')}</div>
            <p className="text-sm text-white">{skill.trigger_phrases.join(' · ')}</p>
          </div>
          <div>
            <div className="text-xs text-zinc-500 mb-1">{t('skills.systemPrompt')}</div>
            <pre className="text-xs text-zinc-300 whitespace-pre-wrap max-h-48 overflow-y-auto">{skill.system_prompt}</pre>
          </div>
          {skill.asset_urls.length > 0 && (
            <div>
              <div className="text-xs text-zinc-500 mb-2">{t('skills.assets')}</div>
              <div className="flex flex-wrap gap-2">
                {skill.asset_urls.map((url) => (
                  <img key={url} src={url} alt="" className="w-20 h-20 rounded-lg object-cover border border-white/10" />
                ))}
              </div>
            </div>
          )}
          <div className="flex flex-wrap gap-2 pt-2">
            <LiquidGlassBubble2 onClick={handleUse} label={t('skills.useInAssistant')} width="170px" />
            <SkillShareButton slug={skill.slug} onShare={() => setSharing(true)} />
            {isOwner && (
              <>
                <Button variant="ghost" size="sm" onClick={() => { onEdit(skill); onOpenChange(false); }}>
                  <Pencil className="w-4 h-4 mr-1" /> {t('skills.edit')}
                </Button>
                <Button variant="ghost" size="sm" onClick={handleDelete} className="text-red-400 hover:text-red-300">
                  <Trash2 className="w-4 h-4 mr-1" /> {t('skills.delete')}
                </Button>
              </>
            )}
          </div>
        </div>
      </DrawerContent>
    </Drawer>
    {sharing && <SkillShareComposer slug={skill.slug} onClose={() => setSharing(false)} />}
    </>
  );
}
