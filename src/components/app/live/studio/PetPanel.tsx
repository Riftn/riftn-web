/**
 * Live Studio: the creator's stream pet. Pick one of three eggs, name it and
 * hatch it; it eats a snack for every five minutes on air and grows. Below, where
 * it shows (profile, stream corner) and whether viewers can buy it snacks with
 * their channel points, and who fed it most.
 */
import { useEffect, useId, useState } from 'react';
import { personName } from '@/lib/person-name';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { PageSection } from '@/components/app/page-kit/PageKit';
import { SETTINGS_FIELD_CLASS, SETTINGS_LABEL_CLASS } from '@/components/app/settings/SettingsRow';
import { buildAvatarUrl } from '@/lib/media-url';
import { LeaderboardUserAvatar } from '@/components/app/LeaderboardUserAvatar';
import { formatCount } from '@/lib/format-count';
import { cn } from '@/lib/utils';
import {
  FEED_COST_MAX,
  FEED_COST_MIN,
  getMyPet,
  hatchPet,
  PET_COLORS,
  PET_NAME_MAX,
  PET_PALETTE,
  saveMyPet,
  type MyPet,
  type PetColor,
  type PetLook,
  type PetSettings,
  type StreamPet,
} from '@/lib/api/dehub/stream-pet';
import { PetCard } from '@/components/app/pet/PetCard';
import { PetLookPicker } from '@/components/app/pet/PetLookPicker';
import { PetSprite } from '@/components/app/pet/PetSprite';
import { PointsIcon } from '../points/PointsIcon';

const KEY = ['my-stream-pet'];

function ColorPicker({ value, onChange, disabled }: { value: PetColor; onChange: (c: PetColor) => void; disabled?: boolean }) {
  const { t } = useTranslation();
  return (
    <div role="radiogroup" aria-label={t('streamPet.studio.color')} className="flex flex-wrap gap-2">
      {PET_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value === c}
          aria-label={t(`streamPet.color.${c}`)}
          disabled={disabled}
          onClick={() => onChange(c)}
          className={cn(
            'h-8 w-8 rounded-full border-2 transition-transform duration-200 hover:scale-105',
            value === c ? 'scale-110 border-white' : 'border-transparent',
          )}
          style={{ background: PET_PALETTE[c].body }}
        />
      ))}
    </div>
  );
}

export function PetHatch({ eggs, onHatched }: { eggs: PetLook[]; onHatched: (pet: StreamPet) => void }) {
  const { t } = useTranslation();
  const nameId = useId();
  const [name, setName] = useState('');
  const [egg, setEgg] = useState(eggs[0]);
  const [color, setColor] = useState<PetColor>('violet');
  const look: PetLook = egg ?? 'halo';
  const hatch = useMutation({
    mutationFn: () => hatchPet({ name: name.trim(), look, color }),
    onSuccess: (pet) => {
      if (pet) onHatched(pet);
      toast.success(t('streamPet.studio.hatched'));
    },
    onError: () => toast.error(t('streamPet.errors.failed')),
  });
  return (
    <div className="space-y-4" data-stream-pet-hatch>
      {egg ? (
        <PetLookPicker looks={eggs} value={egg} onChange={setEgg} disabled={hatch.isPending} path />
      ) : (
        <div className="flex items-center gap-4">
          <PetSprite look={look} color={color} stage="egg" mood="egg" size={96} />
          <ColorPicker value={color} onChange={setColor} />
        </div>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1">
          <label htmlFor={nameId} className={SETTINGS_LABEL_CLASS}>
            {t('streamPet.studio.name')}
          </label>
          <Input
            id={nameId}
            value={name}
            maxLength={PET_NAME_MAX}
            placeholder={t('streamPet.studio.namePlaceholder')}
            onChange={(e) => setName(e.target.value)}
            className={SETTINGS_FIELD_CLASS}
          />
        </div>
        <Button size="sm" disabled={!name.trim() || hatch.isPending} onClick={() => hatch.mutate()}>
          {t('streamPet.studio.hatch')}
        </Button>
      </div>
    </div>
  );
}

/** A pet from before the eggs can become one of their creatures, once. */
function PetChange({ pet, eggs, saving, onChange }: { pet: StreamPet; eggs: PetLook[]; saving: boolean; onChange: (look: PetLook) => void }) {
  const { t } = useTranslation();
  const [look, setLook] = useState(eggs[0]);
  const title = t('streamPet.change.title', { defaultValue: 'Turn it into something new' });
  return (
    <div data-stream-pet-change className="space-y-3 rounded-xl border border-zinc-800 p-3">
      <div>
        <h4 className="text-sm font-semibold text-white">{title}</h4>
        <p className="mt-0.5 text-xs text-zinc-500">{t('streamPet.change.hint', { defaultValue: 'You can do this once. It keeps its name, its food and its stage.' })}</p>
      </div>
      <PetLookPicker looks={eggs} value={look} onChange={setLook} label={title} stage={pet.stage} disabled={saving} />
      <Button size="sm" variant="outline" disabled={saving} onClick={() => onChange(look)}>
        {t('streamPet.change.button', { defaultValue: 'Change it' })}
      </Button>
    </div>
  );
}

export function PetPanel() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const nameId = useId();
  const { data, isLoading } = useQuery({ queryKey: KEY, queryFn: getMyPet, staleTime: 30_000, refetchInterval: 60_000 });
  const pet = data?.pet ?? null;
  const eggs = data?.eggs ?? [];
  const [name, setName] = useState('');
  const [cost, setCost] = useState(100);
  useEffect(() => {
    if (!pet) return;
    setName(pet.name);
    setCost(pet.feeding.cost);
  }, [pet?.name, pet?.feeding.cost]); // eslint-disable-line react-hooks/exhaustive-deps

  const put = (next: StreamPet) => {
    qc.setQueryData<MyPet>(KEY, (prev) => ({ feeders: prev?.feeders ?? [], eggs: prev?.eggs ?? [], pet: next }));
    void qc.invalidateQueries({ queryKey: ['creator-pet'] });
  };
  const save = useMutation({
    mutationFn: (s: PetSettings) => saveMyPet(s),
    onSuccess: (next, asked) => {
      if (next) put(next);
      toast.success(asked.look ? t('streamPet.change.done', { pet: next?.name ?? '', defaultValue: '{{pet}} has a new look' }) : t('streamPet.studio.saved'));
    },
    onError: () => toast.error(t('streamPet.errors.failed')),
  });

  return (
    <PageSection title={t('streamPet.studio.title')}>
      <p className="mb-3 text-xs text-zinc-500">{t('streamPet.studio.intro')}</p>
      {isLoading ? (
        <Loader2 className="h-4 w-4 animate-spin text-zinc-400" />
      ) : !pet ? (
        <PetHatch eggs={eggs} onHatched={put} />
      ) : (
        <div className="space-y-4" data-stream-pet-studio>
          <PetCard pet={pet} own />
          {pet.look === 'halo' && eggs.length > 0 && <PetChange pet={pet} eggs={eggs} saving={save.isPending} onChange={(look) => save.mutate({ look })} />}

          <div className="space-y-3 rounded-xl border border-zinc-800 p-3">
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-0 flex-1">
                <label htmlFor={nameId} className={SETTINGS_LABEL_CLASS}>
                  {t('streamPet.studio.name')}
                </label>
                <Input
                  id={nameId}
                  value={name}
                  maxLength={PET_NAME_MAX}
                  onChange={(e) => setName(e.target.value)}
                  className={SETTINGS_FIELD_CLASS}
                />
              </div>
              <Button
                size="sm"
                variant="outline"
                disabled={!name.trim() || name.trim() === pet.name || save.isPending}
                onClick={() => save.mutate({ name: name.trim() })}
              >
                {t('streamPet.studio.save')}
              </Button>
            </div>
            {pet.look === 'halo' && <ColorPicker value={pet.color} disabled={save.isPending} onChange={(color) => save.mutate({ color })} />}
            <label className="flex items-center justify-between gap-3 text-sm text-white">
              <span>{t('streamPet.studio.showOnProfile')}</span>
              <Switch checked={pet.showOnProfile} disabled={save.isPending} onCheckedChange={(v) => save.mutate({ showOnProfile: v })} />
            </label>
            <label className="flex items-center justify-between gap-3 text-sm text-white">
              <span>{t('streamPet.studio.showOnStream')}</span>
              <Switch checked={pet.showOnStream} disabled={save.isPending} onCheckedChange={(v) => save.mutate({ showOnStream: v })} />
            </label>
            <label className="flex items-center justify-between gap-3 text-sm text-white">
              <span className="min-w-0">
                {t('streamPet.studio.showInObs', { defaultValue: 'Show in OBS' })}
                <span className="mt-0.5 block text-xs text-zinc-500">
                  {t('streamPet.studio.showInObsHint', { defaultValue: 'For streams to other sites. On Riftn, viewers would see it twice.' })}
                </span>
              </span>
              <Switch checked={!!pet.showInObs} disabled={save.isPending} onCheckedChange={(v) => save.mutate({ showInObs: v })} />
            </label>
            <label className="flex items-center justify-between gap-3 text-sm text-white">
              <span>{t('streamPet.studio.feeding')}</span>
              <Switch
                checked={pet.feeding.enabled}
                disabled={save.isPending || !pet.showOnStream}
                onCheckedChange={(v) => save.mutate({ feeding: { enabled: v } })}
              />
            </label>
            {pet.feeding.enabled && pet.showOnStream && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                <span className="flex-1">{t('streamPet.studio.cost')}</span>
                <div className="relative w-32 flex-none">
                  <PointsIcon className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                  <Input
                    type="number"
                    inputMode="numeric"
                    min={FEED_COST_MIN}
                    max={FEED_COST_MAX}
                    value={cost || ''}
                    aria-label={t('streamPet.studio.cost')}
                    onChange={(e) => setCost(Math.max(0, Math.round(Number(e.target.value) || 0)))}
                    className={`${SETTINGS_FIELD_CLASS} pl-8 tabular-nums`}
                  />
                </div>
                <Button
                  size="sm"
                  disabled={cost === pet.feeding.cost || cost < FEED_COST_MIN || cost > FEED_COST_MAX || save.isPending}
                  onClick={() => save.mutate({ feeding: { cost } })}
                >
                  {t('streamPet.studio.save')}
                </Button>
              </div>
            )}
            <p className="text-xs text-zinc-500">{t('streamPet.studio.rules')}</p>
            <p className="text-xs text-zinc-500">{t('streamPet.studio.gifts', { defaultValue: 'Tips and gifts on your live are big meals for it.' })}</p>
            <p className="text-xs text-zinc-500">{t('streamPet.studio.chat', { defaultValue: 'Chatting feeds it too. Other people can tap it in chat to give it a treat.' })}</p>
          </div>

          {!!data?.feeders.length && (
            <div>
              <h4 className="mb-2 text-sm font-semibold text-white">{t('streamPet.studio.feeders')}</h4>
              <ol className="space-y-1.5">
                {data.feeders.map((f) => (
                  <li key={f.address} className="flex items-center gap-3 text-sm">
                    <LeaderboardUserAvatar avatarUrl={buildAvatarUrl(f.address, f.avatarImageUrl)} fallbackSeed={f.address} displayName={personName(f)} className="h-7 w-7" />
                    <span className="min-w-0 flex-1 truncate text-white">{personName(f)}</span>
                    <span className="tabular-nums text-zinc-300">
                      {t('streamPet.snacks', { count: f.snacks ?? 0, formatted: formatCount(f.snacks ?? 0) })}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      )}
    </PageSection>
  );
}
