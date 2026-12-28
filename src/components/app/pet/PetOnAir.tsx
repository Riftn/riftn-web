/**
 * The stream pet on a live, wandering about the picture, with whatever is
 * happening to it: crumbs fall in for a meal, hearts rise for a treat, and it
 * turns to light and comes back as its next stage in a ring of confetti in its
 * own colours. Shared by the live corner and the OBS page.
 */
import { useEffect, useState, type CSSProperties } from 'react';
import { useReducedMotion } from 'framer-motion';
import { PetEvolution } from './PetEvolution';
import { useTranslation } from 'react-i18next';
import { PET_STAGES, petPalette, type PetStage, type StreamPet } from '@/lib/api/dehub/stream-pet';
import { cn } from '@/lib/utils';
import { personName } from '@/lib/person-name';
import { petArt } from './pet-art';
import { petOnAir, type PetMoment } from './pet-moments';
import { petFloats } from './pet-rigs';
import { PetSprite } from './PetSprite';
import { petLiveSize, usePetWalk } from './use-pet-walk';

const COOKIES = [-20, 14, -6, 22, -14, 4];
const HEARTS = [-14, 10, -2];
const CONFETTI = Array.from({ length: 14 }, (_, i) => (i / 14) * Math.PI * 2);

function Meal() {
  return (
    <>
      {COOKIES.map((x, i) => (
        <svg key={i} viewBox="0 0 16 16" className="stream-pet-cookie" style={{ '--x': `${x}px`, animationDelay: `${i * 0.36}s` } as CSSProperties}>
          <circle cx="8" cy="8" r="7" fill="#e0a45c" stroke="#b97a35" strokeWidth="1.4" />
          <circle cx="5.6" cy="6" r="1.3" fill="#5b3418" />
          <circle cx="10.4" cy="7.2" r="1.3" fill="#5b3418" />
          <circle cx="7.2" cy="10.8" r="1.3" fill="#5b3418" />
        </svg>
      ))}
    </>
  );
}

function Treat() {
  return (
    <>
      {HEARTS.map((x, i) => (
        <svg key={i} viewBox="0 0 16 16" className="stream-pet-heart" style={{ '--x': `${x}px`, animationDelay: `${i * 0.28}s` } as CSSProperties}>
          <path d="M8 14 C2 9.6 1.4 6.4 2.6 4.4 C4 2.2 7 2.6 8 5 C9 2.6 12 2.2 13.4 4.4 C14.6 6.4 14 9.6 8 14 Z" fill="#ff7aa8" />
        </svg>
      ))}
    </>
  );
}

function Confetti({ colors, reach: base }: { colors: string[]; reach: number }) {
  return (
    <>
      {CONFETTI.map((a, i) => {
        const reach = base * (1 + (i % 3) * 0.2);
        return (
          <span
            key={i}
            className="stream-pet-confetti"
            style={
              {
                '--x': `${Math.round(Math.cos(a) * reach)}px`,
                '--y': `${Math.round(Math.sin(a) * reach)}px`,
                '--turn': `${120 + i * 37}deg`,
                background: colors[i % colors.length],
              } as CSSProperties
            }
          />
        );
      })}
    </>
  );
}

/** The old stage turns to light, the light takes the new shape, and the new stage steps out of it. */
function Growing({ pet, from, to, scale }: { pet: StreamPet; from: PetStage; to: PetStage; scale: number }) {
  const layer = (stage: PetStage, className: string) => {
    const size = petLiveSize(PET_STAGES.indexOf(stage), scale);
    const sprite = <PetSprite look={pet.look} color={pet.color} stage={stage} mood={stage === 'egg' ? 'egg' : 'happy'} size={size} fit lookLeft />;
    return (
      <span aria-hidden className={cn('stream-pet-layer', className)} style={{ width: size, height: size, marginLeft: -size / 2 }}>
        {sprite}
        <span className="stream-pet-light">{sprite}</span>
      </span>
    );
  };
  return (
    <>
      <span aria-hidden className="stream-pet-layer stream-pet-glow" />
      {layer(from, 'stream-pet-old')}
      {layer(to, 'stream-pet-new')}
    </>
  );
}

interface Props {
  pet: StreamPet;
  queue: PetMoment[];
  /** Against its full size, for a small picture. */
  scale?: number;
  /** Keep it at home: its card is open, or it is in someone's hand. */
  hold?: boolean;
  /** Who is watching, so their own snack reads "You fed". */
  me?: string | null;
  /** Told how to take over from its walk (see usePetWalk's settle). */
  onWalk?: (settle: () => { x: number; y: number }) => void;
}

export function PetOnAir({ pet, queue, scale = 1, hold = false, me, onWalk }: Props) {
  const { t } = useTranslation();
  const moment = queue[0] ?? null;
  const reduced = useReducedMotion();
  const shown = petOnAir(pet, queue);
  const grew = moment?.kind === 'grew' ? moment : null;
  const [sceneId, setSceneId] = useState<number | null>(null);
  const inScene = !reduced && grew && sceneId === grew.id;
  const palette = petPalette(pet);
  const stage = PET_STAGES.indexOf(shown.stage);
  const size = petLiveSize(stage, scale);
  const asleep = shown.mood === 'asleep';
  const { place, body, shadow, legs, settle } = usePetWalk({ look: pet.look, stage, asleep, hold: hold || !!moment });

  useEffect(() => onWalk?.(settle), [onWalk, settle]);
  // Growing up can come at any second; have the next stage's painting ready.
  useEffect(() => {
    if (stage < PET_STAGES.length - 1) new Image().src = petArt(pet.look, pet.color, stage + 1);
  }, [pet.look, pet.color, stage]);

  let line = '';
  if (grew) {
    line =
      grew.from === 'egg'
        ? t('streamPet.hatchedLive', { pet: pet.name, defaultValue: '{{pet}} hatched!' })
        : t('streamPet.grew', { pet: pet.name, stage: t(`streamPet.stage.${grew.to}`), defaultValue: '{{pet}} grew up: {{stage}}' });
  } else if (moment && moment.kind !== 'grew') {
    const name = personName(moment.by);
    if (moment.kind === 'meal') line = t('streamPet.mealBy', { name, pet: pet.name, defaultValue: "{{name}}'s gift is a big meal for {{pet}}" });
    else if (moment.kind === 'treat') line = t('streamPet.treatBy', { name, pet: pet.name, defaultValue: '{{name}} gave {{pet}} a treat' });
    else if (me && moment.by.address?.toLowerCase() === me.toLowerCase()) line = t('streamPet.fed', { pet: pet.name });
    else line = t('streamPet.fedBy', { name, pet: pet.name });
  }

  return (
    <div className="relative" style={{ width: size, height: size }} data-stream-pet-moment={moment?.kind}>
      <div ref={place} className="absolute inset-0">
        {moment && (
          <span
            key={moment.id}
            role="status"
            className={cn(
              'stream-pet-fed pointer-events-none absolute bottom-full right-0 z-[2] max-w-[min(70vw,20rem)] truncate rounded-full border border-white/15 bg-black/60 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-md',
              grew ? 'mb-5' : 'mb-1',
            )}
            style={{ animationDuration: `${moment.ms}ms`, ...(grew && !reduced ? { marginBottom: size * 0.56 } : {}) }}
          >
            {line}
          </span>
        )}
        {moment && (
          <span key={`fx-${moment.id}`} aria-hidden className="stream-pet-fx">
            {moment.kind === 'meal' && <Meal />}
            {moment.kind === 'treat' && <Treat />}
            {grew && !reduced && !inScene && <Confetti colors={[palette.body, palette.belly, '#ffe08a', '#ffffff']} reach={size * 0.7} />}
          </span>
        )}
        {!petFloats(pet.look, stage) && <span ref={shadow} aria-hidden className="stream-pet-shadow" />}
        <div ref={body} className="stream-pet-walker" style={{ visibility: inScene ? 'hidden' : 'visible' }}>
          {grew && !reduced ? (
            <Growing key={grew.id} pet={pet} from={grew.from} to={grew.to} scale={scale} />
          ) : (
            <span className={moment?.kind === 'meal' ? 'block stream-pet-feast' : 'block'}>
              <PetSprite look={pet.look} color={pet.color} stage={shown.stage} mood={shown.mood} size={size} chomp={moment && !grew ? moment.id : 0} fit alive lookLeft legs={legs} />
            </span>
          )}
        </div>
        {grew && !reduced && (
          <div className="pointer-events-none absolute bottom-0 right-0 z-[1]" style={{ width: size * 1.8, height: size * 1.45 }}>
            <PetEvolution key={grew.id} pet={pet} stage={grew.to} live onVisible={visible => setSceneId(visible ? grew.id : null)} />
          </div>
        )}
      </div>
    </div>
  );
}
