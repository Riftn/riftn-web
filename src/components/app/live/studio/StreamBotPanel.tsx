/**
 * Live Studio's chat bot: a co-host for the creator's own stream chat. It
 * says hi to first-time chatters, answers questions from what the creator
 * writes here and the stream title, tells late joiners what they missed, and
 * asks chat something when it goes quiet. The creator's !commands (stream
 * rules) show as tap buttons above the chat box. Off until switched on.
 */
import { useEffect, useId, useState, type ReactNode } from 'react';
import { CharCount } from '@/components/ui/CharCount';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { PageSection } from '@/components/app/page-kit/PageKit';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { SETTINGS_LABEL_CLASS } from '@/components/app/settings/SettingsRow';
import { cn } from '@/lib/utils';
import {
  getMyStreamBot,
  saveMyStreamBot,
  STREAM_BOT_ABOUT_MAX,
  type StreamBotChattiness,
  type StreamBotPersonality,
  type StreamBotSettings,
} from '@/lib/api/dehub/livechat';
import { LoadFailed } from '@/components/app/LoadFailed';

export const myStreamBotKey = ['my-stream-bot'] as const;

const PERSONALITIES: StreamBotPersonality[] = ['chill', 'hype', 'funny', 'formal'];
const CHATTINESS: StreamBotChattiness[] = ['quiet', 'normal', 'lots'];

function Toggle({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const id = useId();
  return (
    <div className={cn('flex items-center justify-between gap-4', disabled && 'opacity-50')}>
      <label htmlFor={id} className="min-w-0 text-sm font-medium text-white">
        {label}
      </label>
      <Switch id={id} checked={checked} onCheckedChange={onChange} disabled={disabled} />
    </div>
  );
}

function Segments<T extends string>({ label, value, options, labelOf, onChange }: { label: string; value: T; options: T[]; labelOf: (v: T) => string; onChange: (v: T) => void }) {
  return (
    <div>
      <p className={SETTINGS_LABEL_CLASS}>{label}</p>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o}
            type="button"
            role="radio"
            aria-checked={value === o}
            onClick={() => onChange(o)}
            className={cn(
              'rounded-lg border px-3 py-1.5 text-sm transition-colors',
              value === o ? 'border-white bg-white font-semibold text-black' : 'border-zinc-700 text-zinc-300 hover:border-zinc-500 hover:text-white',
            )}
          >
            {labelOf(o)}
          </button>
        ))}
      </div>
    </div>
  );
}

function Block({ children }: { children: ReactNode }) {
  return <div className="space-y-4 border-t border-white/10 pt-4 first:border-t-0 first:pt-0">{children}</div>;
}

export function StreamBotPanel() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const aboutId = useId();
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: myStreamBotKey, queryFn: getMyStreamBot, staleTime: 15_000 });
  const [settings, setSettings] = useState<StreamBotSettings | null>(null);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (data && !dirty) setSettings(data);
  }, [data, dirty]);

  const save = useMutation({
    mutationFn: (next: StreamBotSettings) => saveMyStreamBot(next),
    onSuccess: (saved) => {
      queryClient.setQueryData(myStreamBotKey, saved);
      setSettings(saved);
      setDirty(false);
      toast.success(t('liveStudio.bot.saved'));
    },
    onError: () => toast.error(t('liveStudio.bot.saveFailed')),
  });

  const change = (patch: Partial<StreamBotSettings>) => {
    setSettings((s) => (s ? { ...s, ...patch } : s));
    setDirty(true);
  };

  if (isLoading) {
    return (
      <PageSection title={t('liveStudio.bot.title')}>
        <PageRowsLoading rows={4} bare label={t('common.loading')} />
      </PageSection>
    );
  }
  if (isError || !settings) {
    return (
      <PageSection title={t('liveStudio.bot.title')}>
        <LoadFailed onRetry={refetch} />
      </PageSection>
    );
  }

  const off = !settings.enabled;

  return (
    <PageSection title={t('liveStudio.bot.title')}>
      
      <div className="space-y-4">
        <Block>
          <Toggle
            label={t('liveStudio.bot.enabled')}
            checked={settings.enabled}
            // Switching it on or off saves straight away: it is the one setting
            // people flip mid-stream.
            onChange={(v) => {
              const next = { ...settings, enabled: v };
              setSettings(next);
              save.mutate(next);
            }}
          />
        </Block>

        <div className={cn('grid gap-4 lg:grid-cols-2', off && 'opacity-60')}>
          <Block>
            <div>
              <label htmlFor={aboutId} className={SETTINGS_LABEL_CLASS}>
                {t('liveStudio.bot.about')}
              </label>
              <Textarea
                id={aboutId}
                rows={5}
                maxLength={STREAM_BOT_ABOUT_MAX}
                value={settings.about}
                placeholder={t('liveStudio.bot.aboutPlaceholder')}
                onChange={(e) => change({ about: e.target.value })}
                className="text-sm"
              />
              <CharCount className="mt-1.5 block text-xs text-zinc-500" length={settings.about.length} max={STREAM_BOT_ABOUT_MAX} />
            </div>
            <Segments
              label={t('liveStudio.bot.personality')}
              value={settings.personality}
              options={PERSONALITIES}
              labelOf={(p) => t(`liveStudio.bot.personalities.${p}`)}
              onChange={(personality) => change({ personality })}
            />
            <Segments
              label={t('liveStudio.bot.chattiness')}
              value={settings.chattiness}
              options={CHATTINESS}
              labelOf={(c) => t(`liveStudio.bot.chattinessLevels.${c}`)}
              onChange={(chattiness) => change({ chattiness })}
            />
          </Block>

          <Block>
            <Toggle label={t('liveStudio.bot.greet')} checked={settings.greet} onChange={(greet) => change({ greet })} />
            <Toggle label={t('liveStudio.bot.answer')} checked={settings.answer} onChange={(answer) => change({ answer })} />
            <Toggle label={t('liveStudio.bot.catchUp')} checked={settings.catchUp} onChange={(catchUp) => change({ catchUp })} />
            <Toggle
              label={t('liveStudio.bot.wakeQuiet')}
              checked={settings.wakeQuiet && settings.chattiness !== 'quiet'}
              disabled={settings.chattiness === 'quiet'}
              onChange={(wakeQuiet) => change({ wakeQuiet })}
            />
            <Toggle
              label={t('liveStudio.bot.commandButtons')}
              checked={settings.commandButtons}
              onChange={(commandButtons) => change({ commandButtons })}
            />
          </Block>
        </div>

        <p className="text-xs text-zinc-500">{t('liveStudio.bot.safety')}</p>

        <div className="flex items-center justify-end gap-3">
          {dirty && <span className="text-xs text-zinc-400">{t('liveStudio.unsaved')}</span>}
          <Button size="sm" disabled={!dirty || save.isPending} onClick={() => save.mutate(settings)}>
            {save.isPending ? t('liveStudio.saving') : t('liveStudio.bot.save')}
          </Button>
        </div>
      </div>
    </PageSection>
  );
}
