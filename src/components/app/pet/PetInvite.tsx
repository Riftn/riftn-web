/**
 * "Bring a pet?" while someone sets up a live. They pick one of three eggs and
 * one tap puts it on the stream; someone whose pet is hidden is asked to show it instead.
 * The pet is never put on a live without that tap. "Not now" keeps the question
 * away for a month on this device.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { getMyPet, hatchPet, PET_COLORS, saveMyPet, type MyPet, type PetLook, type StreamPet } from '@/lib/api/dehub/stream-pet';
import { PetLookPicker } from './PetLookPicker';
import { PetSprite } from './PetSprite';

const KEY = ['my-stream-pet'];
const HIDE_KEY = 'riftn.petInvite.hiddenAt';
const HIDE_MS = 30 * 24 * 60 * 60 * 1000;
/** Starter names; the streamer renames it in Live Studio. */
const NAMES = ['Pip', 'Mochi', 'Biscuit', 'Nova', 'Ziggy', 'Miso', 'Pixel', 'Waffle'];

const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

function hiddenRecently(): boolean {
  try {
    return Date.now() - Number(localStorage.getItem(HIDE_KEY) || 0) < HIDE_MS;
  } catch {
    return false;
  }
}

export function PetInvite() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [hidden, setHidden] = useState(hiddenRecently);
  const [brought, setBrought] = useState<StreamPet | null>(null);
  const [starter] = useState(() => ({ name: pick(NAMES), color: pick(PET_COLORS) }));
  const { data } = useQuery({ queryKey: KEY, queryFn: getMyPet, staleTime: 30_000, retry: false, enabled: !hidden });
  const mine = data?.pet ?? null;
  const eggs = data?.eggs ?? [];
  const [picked, setPicked] = useState<PetLook | null>(null);
  const look = picked ?? eggs[0] ?? 'halo';

  const bring = useMutation({
    mutationFn: async () => {
      const pet = mine ?? (await hatchPet({ ...starter, look, showOnStream: true }));
      return pet && !pet.showOnStream ? saveMyPet({ showOnStream: true }) : pet;
    },
    onSuccess: (pet) => {
      if (!pet) return;
      setBrought(pet);
      qc.setQueryData<MyPet>(KEY, (prev) => ({ feeders: prev?.feeders ?? [], eggs: prev?.eggs ?? [], pet }));
    },
    onError: () => toast.error(t('streamPet.errors.failed')),
  });

  if (hidden || !data || (mine?.showOnStream && !brought)) return null;
  const pet = brought ?? mine;
  const choosing = !pet && eggs.length > 0;

  return (
    <div data-pet-invite className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
      {!choosing && <PetSprite look={pet?.look ?? look} color={pet?.color ?? starter.color} stage={pet?.stage ?? 'egg'} mood={pet?.mood ?? 'egg'} size={64} />}
      <div className="min-w-0 flex-1" aria-live="polite">
        <p className="text-sm font-medium text-white">
          {brought
            ? t('streamPet.invite.done', { pet: brought.name, defaultValue: '{{pet}} will be on your live' })
            : mine
              ? t('streamPet.invite.showTitle', { pet: mine.name, defaultValue: 'Show {{pet}} on this live?' })
              : t('streamPet.invite.title', { defaultValue: 'Bring a pet?' })}
        </p>
        {!brought && (
          <>
            {!mine && (
              <p className="mt-0.5 text-xs leading-snug text-zinc-400">
                {t('streamPet.invite.body', { defaultValue: 'It lives on your live and grows as you stream. Viewers can feed it.' })}
              </p>
            )}
            {choosing && (
              <div className="my-3">
                <PetLookPicker looks={eggs} value={look} onChange={setPicked} disabled={bring.isPending} />
              </div>
            )}
            <div className="mt-2 flex flex-wrap gap-2">
              <Button size="sm" disabled={bring.isPending} onClick={() => bring.mutate()}>
                {mine ? t('streamPet.invite.show', { defaultValue: 'Show it' }) : t('streamPet.invite.bring', { defaultValue: 'Bring it' })}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={bring.isPending}
                onClick={() => {
                  try {
                    localStorage.setItem(HIDE_KEY, String(Date.now()));
                  } catch {
                    // Private browsing: hidden until the page reloads.
                  }
                  setHidden(true);
                }}
              >
                {t('streamPet.invite.notNow', { defaultValue: 'Not now' })}
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
