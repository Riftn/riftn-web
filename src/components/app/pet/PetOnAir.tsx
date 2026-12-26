/**
 * The stream pet with whatever is happening to it: crumbs fall in for a meal,
 * hearts rise for a treat, and it grows into its next look inside a ring of
 * confetti in its own colour. Shared by the live corner and the OBS page.
 */
import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { PET_PALETTE, type StreamPet } from '@/lib/api/dehub/stream-pet';
import { cn } from '@/lib/utils';
import { personName } from '@/lib/person-name';
import { petOnAir, type PetMoment } from './pet-moments';
import { PetSprite } from './PetSprite';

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

function Confetti({ colors }: { colors: string[] }) {
  return (
    <>
      {CONFETTI.map((a, i) => {
        const reach = 44 + (i % 3) * 9;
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

export function PetOnAir({ pet, queue, size = 64 }: { pet: StreamPet; queue: PetMoment[]; size?: number }) {
  const { t } = useTranslation();
  const moment = queue[0] ?? null;
  const shown = petOnAir(pet, queue);
  const grew = moment?.kind === 'grew' ? moment : null;
  const p = PET_PALETTE[pet.color] ?? PET_PALETTE.violet;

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
    else line = t('streamPet.fedBy', { name, pet: pet.name });
  }

  return (
    <div className="relative" style={{ width: size, height: size }} data-stream-pet-moment={moment?.kind}>
      {moment && (
        <span
          key={moment.id}
          role="status"
          className={cn(
            'stream-pet-fed pointer-events-none absolute bottom-full right-0 z-[2] max-w-[min(70vw,20rem)] truncate rounded-full border border-white/15 bg-black/60 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-md',
            grew ? 'mb-5' : 'mb-1',
          )}
          style={{ animationDuration: `${moment.ms}ms` }}
        >
          {line}
        </span>
      )}
      {moment && (
        <span key={`fx-${moment.id}`} aria-hidden className="stream-pet-fx">
          {moment.kind === 'meal' && <Meal />}
          {moment.kind === 'treat' && <Treat />}
          {grew && <Confetti colors={[p.body, p.belly, '#ffe08a', '#ffffff']} />}
        </span>
      )}
      {grew && (
        <span key={`old-${grew.id}`} aria-hidden className="stream-pet-grow-out">
          <PetSprite color={pet.color} stage={grew.from} mood={grew.from === 'egg' ? 'egg' : 'happy'} size={size} />
        </span>
      )}
      <span key={grew ? `new-${grew.id}` : 'pet'} className={grew ? 'block stream-pet-grow-in' : moment?.kind === 'meal' ? 'block stream-pet-feast' : 'block'}>
        <PetSprite color={pet.color} stage={shown.stage} mood={shown.mood} size={size} chomp={moment && !grew ? moment.id : 0} />
      </span>
    </div>
  );
}
