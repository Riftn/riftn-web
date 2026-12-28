import { useTranslation } from 'react-i18next';
import Trash2 from "@/components/ui/cut-icons/delete";

import type { UserSkill } from '@/hooks/use-user-skills';
import { SkillShareButton } from './SkillShareButton';
import { PersonName } from '@/components/app/person/PersonName';

interface Props {
  skill: UserSkill;
  /** Using the skill: the whole row does it. */
  onClick: () => void;
  /** Only for the owner. */
  onDelete?: () => void;
}

/** One skill in a list. The list draws the lines between them. */
export function SkillCard({ skill, onClick, onDelete }: Props) {
  const { t } = useTranslation();
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick();
        }
      }}
      className="flex cursor-pointer items-start gap-3 py-3 text-left"
    >
      <div className="min-w-0 flex-1">
        <h3 className="truncate text-sm font-semibold text-white">{skill.name}</h3>
        {skill.description && <p className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-zinc-400">{skill.description}</p>}
        <p className="mt-1 truncate text-xs text-zinc-500">
          <PersonName handle address={skill.creator_wallet_address} person={{ username: skill.creator_username }} />
          {skill.usage_count > 0 && <> · {t('skills.usesCount', { count: skill.usage_count })}</>}
        </p>
      </div>
      <div className="-my-1.5 -mr-2 flex shrink-0 items-center">
        <SkillShareButton slug={skill.slug} iconOnly />
        {onDelete && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onDelete(); }}
            aria-label={t('skills.deleteSkill')}
            className="flex size-9 items-center justify-center text-white/70 hover:text-red-400"
          >
            <Trash2 className="size-4" />
          </button>
        )}
      </div>
    </div>
  );
}
