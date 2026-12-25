/**
 * A person's stream pet, drawn small by their name in Public Chat and group
 * chats. Tapping it opens a little card: the pet, its stage and mood, and a
 * "Give a treat" button anyone else can use once a day.
 *
 * Their own chat messages feed it too (one snack a minute, up to 10 a day),
 * which the card says on your own pet.
 *
 * Every name on screen asks the shared store for its pet; those asks go out
 * as one request (src/lib/api/dehub/stream-pet.ts).
 */
import { useContext, useEffect, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { AuthContext } from '@/contexts/AuthContext';
import { readChatPet, requestChatPet, subscribeChatPets, treatChatPet } from '@/lib/api/dehub/stream-pet';
import { formatCount } from '@/lib/format-count';
import { useInlineBadgeFont } from '@/hooks/use-inline-badge-font';
import { nameBadgeHeight } from '@/lib/name-badge-layout';
import { cn } from '@/lib/utils';
import { PetSprite } from './PetSprite';

const STAGES = ['egg', 'baby', 'kid', 'teen', 'grown', 'legend'] as const;

/**
 * By a name the pet matches the tier badge beside it (BadgeIcon): the badge's
 * height comes from name-badge-layout and it rests on the name's baseline. In the
 * `fit` crop the pet's head-to-feet fills 90 of the box's 94 units and the
 * last 4 are its shadow, so the box is 94/90 of the badge's height and drops
 * by that shadow strip to put the feet on the baseline.
 */
const NAME_PET_BOX = nameBadgeHeight(94 / 90);
const NAME_PET_STYLE = { width: NAME_PET_BOX, height: NAME_PET_BOX, top: `calc(${4 / 94} * ${NAME_PET_BOX})` };

export function useChatPet(address: string | null | undefined) {
  const auth = useContext(AuthContext);
  const signedIn = !!auth?.walletAddress;
  const key = String(address || '').toLowerCase();
  useEffect(() => {
    if (key) requestChatPet(key, signedIn);
  }, [key, signedIn]);
  return useSyncExternalStore(subscribeChatPets, () => (key ? readChatPet(key) : null), () => null);
}

export function ChatPetBadge({
  address,
  size = 18,
  className,
  fit = false,
}: {
  address: string | null | undefined;
  size?: number;
  className?: string;
  /** By a name: the pet at any stage, at the tier badge's size and resting on the name's baseline (`size` is ignored). */
  fit?: boolean;
}) {
  const { t } = useTranslation();
  const auth = useContext(AuthContext);
  const pet = useChatPet(address);
  const nameFont = useInlineBadgeFont<HTMLButtonElement>();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [chomp, setChomp] = useState(0);
  if (!pet) return null;

  const signedIn = !!auth?.walletAddress;
  const stage = t(`streamPet.stage.${pet.stage}`);
  const toNext = pet.nextStageFood == null ? null : Math.max(0, pet.nextStageFood - pet.food);
  const nextStage = STAGES[STAGES.indexOf(pet.stage) + 1] ?? null;
  const mood =
    pet.mood === 'asleep'
      ? t('streamPet.chat.asleep', { defaultValue: 'Asleep' })
      : pet.mood === 'hungry'
        ? t('streamPet.chat.hungry', { defaultValue: 'Hungry' })
        : t('streamPet.chat.happy', { defaultValue: 'Happy' });

  const giveTreat = async () => {
    if (!signedIn) {
      auth?.connect?.();
      return;
    }
    setBusy(true);
    try {
      await treatChatPet(pet.owner);
      setChomp((n) => n + 1);
      toast.success(t('streamPet.chat.treated', { defaultValue: '{{pet}} loved the treat', pet: pet.name }));
    } catch (err) {
      const message = String((err as Error)?.message || '');
      toast.error(
        /today/i.test(message)
          ? t('streamPet.chat.alreadyToday', { defaultValue: 'You gave {{pet}} a treat today. Come back tomorrow.', pet: pet.name })
          : t('streamPet.errors.failed'),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          ref={fit ? nameFont : undefined}
          data-chat-pet
          aria-label={t('streamPet.chat.open', { defaultValue: '{{pet}}, {{stage}} pet', pet: pet.name, stage })}
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          className={cn(
            'relative inline-flex flex-none justify-center rounded-full outline-none transition-transform active:scale-90 focus-visible:ring-2 focus-visible:ring-white/50',
            // By a name: badge-sized and resting on the baseline like the badge,
            // with a finger-sized tap area around it.
            fit ? "items-end self-baseline align-baseline before:absolute before:-inset-2 before:content-['']" : 'items-end self-center',
            className,
          )}
          style={fit ? NAME_PET_STYLE : { width: size + 4, height: size + 4 }}
        >
          <PetSprite color={pet.color} stage={pet.stage} mood={pet.mood} size={fit ? '100%' : size + 2} chomp={chomp} fit={fit} />
        </button>
      </PopoverTrigger>
      <PopoverContent
        data-glass-menu
        align="start"
        sideOffset={6}
        className="w-64 rounded-xl p-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3">
          <div className="flex h-14 w-14 flex-none items-end justify-center rounded-lg border border-white/10 bg-white/[0.04]">
            <PetSprite color={pet.color} stage={pet.stage} mood={pet.mood} size={52} chomp={chomp} title={pet.name} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">{pet.name}</p>
            <p className="mt-0.5 text-xs text-white/70">
              {stage} · {mood}
            </p>
            {toNext != null && nextStage ? (
              <p className="mt-0.5 text-[11px] text-white/60">
                {t('streamPet.toNext', { count: toNext, formatted: formatCount(toNext), stage: t(`streamPet.stage.${nextStage}`) })}
              </p>
            ) : null}
          </div>
        </div>
        {pet.mine ? (
          <p className="mt-3 text-xs leading-snug text-white/70">
            {t('streamPet.chat.ownHint', { defaultValue: 'Your messages here feed it: one snack a minute, up to 10 a day. Others can tap it to give it a treat.' })}
          </p>
        ) : (
          <Button
            type="button"
            loading={busy}
            disabled={busy || pet.treatedToday}
            onClick={() => void giveTreat()}
            className="mt-3 w-full rounded-[10px] text-sm font-semibold"
          >
            {pet.treatedToday
              ? t('streamPet.chat.treatedToday', { defaultValue: 'Treat given today' })
              : signedIn
                ? t('streamPet.chat.treat', { defaultValue: 'Give a treat' })
                : t('streamPet.chat.signIn', { defaultValue: 'Sign in to give a treat' })}
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}
