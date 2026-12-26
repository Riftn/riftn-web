/**
 * Pick what a pet grows into, by its egg (hatching) or by its look at the stage
 * the pet is at (an older pet changing once). Under the choice, every stage of it.
 */
import { useTranslation } from 'react-i18next';
import { PET_STAGES, type PetLook, type PetStage } from '@/lib/api/dehub/stream-pet';
import { PetSprite } from './PetSprite';

interface Props {
  looks: PetLook[];
  value: PetLook;
  onChange: (look: PetLook) => void;
  /** What the choice is called, for screen readers. */
  label?: string;
  /** What the choices are drawn as. */
  stage?: PetStage;
  disabled?: boolean;
  /** Show all six stages of the picked one. */
  path?: boolean;
}

export function PetLookPicker({ looks, value, onChange, label, stage = 'egg', disabled, path = false }: Props) {
  const { t } = useTranslation();
  return (
    <div data-pet-look-picker>
      <div role="radiogroup" aria-label={label ?? t('streamPet.egg.choose', { defaultValue: 'Pick an egg' })} className="grid grid-cols-3 gap-2">
        {looks.map((look) => (
          <button
            key={look}
            type="button"
            role="radio"
            aria-checked={look === value}
            disabled={disabled}
            onClick={() => onChange(look)}
            className="group flex min-w-0 rounded-xl transition-transform duration-200 active:scale-[0.97] disabled:opacity-45"
          >
            {/* The tile is drawn in here: themes repaint a button's own fill and edge. */}
            <span className="stream-pet-tile flex w-full min-w-0 flex-col items-center gap-2 rounded-xl px-1.5 pb-2.5 pt-3 text-center text-white">
              <PetSprite look={look} color="violet" stage={stage} mood={stage === 'egg' ? 'egg' : 'happy'} size={72} fit />
              <span className="w-full">
                <span className="block text-xs font-semibold leading-snug">{t(`streamPet.${stage === 'egg' ? 'egg' : 'look'}.${look}`)}</span>
                {stage === 'egg' && <span className="mt-0.5 block text-[11px] leading-snug text-white/60">{t(`streamPet.egg.${look}Grows`)}</span>}
              </span>
            </span>
          </button>
        ))}
      </div>
      {path && (
        <ol aria-label={t('streamPet.egg.path', { defaultValue: 'How it grows' })} className="mt-3 flex items-end justify-between gap-1">
          {PET_STAGES.map((s) => (
            <li key={s} className="flex min-w-0 flex-1 flex-col items-center gap-1">
              <PetSprite key={value} look={value} color="violet" stage={s} mood={s === 'egg' ? 'egg' : 'happy'} size={48} className="stream-pet-arrive" />
              <span className="w-full truncate text-center text-[11px] text-white/60">{t(`streamPet.stage.${s}`)}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
