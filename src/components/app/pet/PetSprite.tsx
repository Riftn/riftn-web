/**
 * The stream pet: a painting for each stage of the creature it grows into. It
 * bobs when it is happy, sways when it is hungry and breathes with its eyes
 * shut when it is asleep. With `alive` its wings, tail and flames move too.
 *
 * It looks the same in every theme, so the pet is recognisably its streamer's
 * wherever it shows.
 */
import { lazy, Suspense, useState, type CSSProperties, type RefObject } from 'react';
import { useReducedMotion } from 'framer-motion';
import '@/styles/stream-pet.css';
import { PET_STAGES, type PetColor, type PetLook, type PetMood, type PetStage } from '@/lib/api/dehub/stream-pet';
import { cn } from '@/lib/utils';
import { petArt } from './pet-art';
import type { PetLegs } from './PetAlive';
import { petFaces } from './pet-rigs';

// Without its code the still picture is the pet, so a failed load is no error.
const PetAlive = lazy(() => import('./PetAlive').catch(() => ({ default: () => null })));

/** How much of its box each stage fills, so a young pet looks small beside a legend. */
const SCALE: Record<PetStage, number> = { egg: 0.78, baby: 0.7, kid: 0.8, teen: 0.9, grown: 0.97, legend: 1 };
/** Below this a pet is a badge: the small picture is enough, and there is no room for its z's. */
const BADGE_SIZE = 40;

interface Props {
  look: PetLook;
  color: PetColor;
  stage: PetStage;
  mood: PetMood;
  /** Pixels, or any CSS length (a name badge passes one in `cap`). */
  size?: number | string;
  /** Bumped by the parent to play one happy chomp (a viewer's snack). */
  chomp?: number;
  /**
   * Fill the box at any stage, so a small young pet is as big as a grown one.
   * For badges by a name, where it has to match the other badges.
   */
  fit?: boolean;
  /** Move its wings, tail and flames. For the few pets that are the thing to look at. */
  alive?: boolean;
  /** Turn it to look left, whichever way it was painted. */
  lookLeft?: boolean;
  /** How its legs are going while it walks. */
  legs?: RefObject<PetLegs>;
  className?: string;
  title?: string;
}

export function PetSprite({ look, color, stage, mood, size = 96, chomp = 0, fit = false, alive = false, lookLeft = false, legs, className, title }: Props) {
  const reduceMotion = useReducedMotion();
  const [painted, setPainted] = useState(false);
  const egg = stage === 'egg' || mood === 'egg';
  const index = egg ? 0 : PET_STAGES.indexOf(stage);
  const asleep = mood === 'asleep';
  const scale = fit ? 1 : SCALE[PET_STAGES[index]];
  const badge = typeof size !== 'number' || size <= BADGE_SIZE;
  const moves = alive && !badge && !egg && !reduceMotion;

  return (
    <span
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      data-pet-sprite={egg ? 'egg' : stage}
      data-pet-look={look}
      data-pet-mood={mood}
      data-pet-alive={moves && painted ? '' : undefined}
      className={cn('stream-pet', className)}
      style={{ width: size, height: size, '--pet-scale': scale } as CSSProperties}
    >
      <span
        key={chomp}
        className={cn('stream-pet-body', chomp > 0 && 'stream-pet-chomp')}
        style={lookLeft && petFaces(look, index) > 0 ? { scale: '-1 1' } : undefined}
      >
        <img src={petArt(look, color, index, badge ? 'small' : asleep ? 'asleep' : 'full')} alt="" draggable={false} decoding="async" className="stream-pet-art" />
        {moves && (
          <Suspense fallback={null}>
            <PetAlive look={look} color={color} stage={index} asleep={asleep} size={(size as number) * scale} legs={legs} onPainted={setPainted} />
          </Suspense>
        )}
      </span>
      {asleep && !badge && (
        <svg viewBox="0 0 30 34" className="stream-pet-z">
          <text x="4" y="30" fontSize="17">z</text>
          <text x="16" y="14" fontSize="13">z</text>
        </svg>
      )}
    </span>
  );
}
