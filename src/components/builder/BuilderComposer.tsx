/**
 * The box you ask in, on the Builder page and beside an app that is being
 * changed: the words, how good the model should be, what a prompt costs.
 */
import { useEffect, useRef, useState, type RefObject } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useAppTheme } from '@/contexts/ThemeContext';
import { isCanvasTheme } from '@/lib/canvas-themes';
import { isLightChoice } from '@/lib/theme-light';
import { builderPricingApi, formatMicrosUsd } from '@/lib/builder/api';

/** Each stop is one model family from the builder's menu; its price is the live quote once signed in. */
const TIERS = [
  { key: 'builder.tierFast', family: 'anthropic/claude-haiku-' },
  { key: 'builder.tierBalanced', family: 'anthropic/claude-sonnet-' },
  { key: 'builder.tierBest', family: 'anthropic/claude-opus-' },
] as const;

export function BuilderComposer({ value, onChange, onSend, placeholder, action, sending, disabled, inputRef }: {
  value: string;
  onChange: (value: string) => void;
  /** `model` is undefined until the prices are in: the saved one stands. */
  onSend: (text: string, model?: string) => void;
  placeholder: string;
  action: string;
  sending?: boolean;
  disabled?: boolean;
  inputRef?: RefObject<HTMLTextAreaElement>;
}) {
  const { t } = useTranslation();
  const { theme, themeChoice } = useAppTheme();
  const isLight = isLightChoice(themeChoice);
  const scenic = isCanvasTheme(theme);
  const { isAuthenticated } = useAuth() as { isAuthenticated: boolean };
  const queryClient = useQueryClient();
  const own = useRef<HTMLTextAreaElement>(null);
  const field = inputRef ?? own;
  // Null until a stop is tapped: the saved model stands until then.
  const [stop, setStop] = useState<string | null>(null);
  const { data: pricing } = useQuery({
    queryKey: ['builder-pricing'],
    queryFn: builderPricingApi.pricing,
    enabled: isAuthenticated,
    staleTime: 60_000,
  });

  // A model picked in the full list is the newer choice: it takes over from a
  // tapped stop. The first answer from the server does not, or signing in
  // would undo a stop tapped before it.
  const savedModel = useRef<string>();
  useEffect(() => {
    if (savedModel.current && pricing?.model !== savedModel.current) setStop(null);
    savedModel.current = pricing?.model;
  }, [pricing?.model]);

  // The box grows with what is typed, up to about five lines.
  useEffect(() => {
    const el = field.current;
    if (!el) return;
    el.style.height = 'auto';
    if (value) el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [value, field]);

  const tier = stop ?? pricing?.model ?? 'anthropic/claude-sonnet-';
  // A stop names a family; the server's list says which version it is today.
  const active = stop
    ? pricing?.models?.find((m) => m.id.startsWith(stop))
    : pricing?.models?.find((m) => m.id === pricing.model);

  const send = async () => {
    const text = value.trim();
    if (!text) return field.current?.focus();
    if (sending || disabled) return;
    onSend(text, active?.id);
    // Keep the pick for the next prompt, here and in Messages.
    if (pricing && active && pricing.model !== active.id) {
      await builderPricingApi.setModel(active.id).catch(() => undefined);
      queryClient.invalidateQueries({ queryKey: ['builder-pricing'] });
    }
  };

  return (
    <form
      data-builder-composer
      data-scene-pane={scenic || undefined}
      onSubmit={(e) => { e.preventDefault(); void send(); }}
      className={cn(
        'rounded-xl p-3',
        !scenic && (isLight ? 'border border-[rgba(0,0,0,0.12)] bg-[#fff]' : 'border border-[rgba(255,255,255,0.12)] bg-[rgb(20,20,22)]'),
      )}
    >
      <div className="flex items-end gap-3">
        <textarea
          ref={field}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void send();
            }
          }}
          rows={1}
          maxLength={2000}
          aria-label={placeholder}
          placeholder={placeholder}
          className={cn(
            'min-w-0 flex-1 resize-none bg-transparent px-1 py-2 text-[16px] leading-6 outline-none',
            isLight ? 'text-[#1a1a1a] placeholder:text-[#5a5a5a]' : 'text-[#fff] placeholder:text-[#a0a0a6]',
          )}
        />
        <Button type="submit" loading={sending} disabled={!value.trim() || disabled} className="h-10 shrink-0 rounded-lg px-4 text-[14px] font-semibold">
          {action}
        </Button>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
        <div role="group" aria-label={t('builder.modelLabel')} className="inline-flex gap-1">
          {TIERS.map(({ key, family }) => (
            <button
              key={family}
              type="button"
              aria-pressed={tier.startsWith(family)}
              onClick={() => setStop(family)}
              className={cn('h-8 rounded-lg border px-3 text-[13px] font-medium', tier.startsWith(family) ? 'border-white bg-white text-black' : 'border-white/10 bg-white/[0.06] text-foreground')}
            >
              {t(key)}
            </button>
          ))}
        </div>
        {active && (
          <span className={cn('text-[12px] tabular-nums', isLight ? 'text-[#5a5a5a]' : 'text-zinc-300')}>
            {t('builder.perPrompt', { price: formatMicrosUsd(active.typicalMicros) })}
          </span>
        )}
      </div>
    </form>
  );
}
