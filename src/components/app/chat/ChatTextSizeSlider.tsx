/**
 * Chat text size as a slider: left smaller, right bigger, with a live preview
 * line above it. Same five steps and stored values as before
 * (lib/chat-text-size), so a saved choice carries over.
 */
import type { KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Slider } from '@/components/ui/slider';
import { cn } from '@/lib/utils';
import { CHAT_TEXT_SCALE, CHAT_TEXT_SIZES, setChatTextSize, useChatTextSize } from '@/lib/chat-text-size';
import { useChatTextSizeOptions } from '@/hooks/use-chat-text-size-options';

const BASE = '0.9375rem';
const LARGEST = CHAT_TEXT_SCALE.largest;

export function ChatTextSizeSlider({ className }: { className?: string }) {
  const { t } = useTranslation();
  const size = useChatTextSize();
  const options = useChatTextSizeOptions();
  const index = Math.max(0, CHAT_TEXT_SIZES.indexOf(size));
  const label = t('chatTextSize.title');
  const current = options[index]?.label;

  // Inside a menu, arrow keys and typeahead belong to the slider, not the menu.
  const keepKeys = (e: KeyboardEvent) => { if (e.key !== 'Escape' && e.key !== 'Tab') e.stopPropagation(); };

  return (
    <div data-chat-text-size-slider className={cn('px-2.5 pb-2 pt-1', className)} onKeyDown={keepKeys}>
      {/* Height fixed at the largest step, so the menu never jumps while sliding. */}
      <div
        aria-hidden="true"
        className="flex items-center overflow-hidden text-white"
        style={{ height: `calc(${BASE} * ${LARGEST} * 1.3)` }}
      >
        <span
          className="truncate leading-[1.3] motion-safe:transition-[font-size] motion-safe:duration-150"
          style={{ fontSize: `calc(${BASE} * ${CHAT_TEXT_SCALE[size]})` }}
        >
          {t('chatTextSize.preview')}
        </span>
      </div>
      <div className="mt-1 flex items-center gap-3">
        <span aria-hidden="true" className="w-3 shrink-0 text-center text-[11px] font-semibold leading-none text-zinc-400">A</span>
        <Slider
          min={0}
          max={CHAT_TEXT_SIZES.length - 1}
          step={1}
          value={[index]}
          onValueChange={([v]) => { const next = CHAT_TEXT_SIZES[v]; if (next && next !== size) setChatTextSize(next); }}
          aria-label={label}
          aria-valuetext={current}
          className="min-h-11 flex-1"
        />
        <span aria-hidden="true" className="w-3 shrink-0 text-center text-[18px] font-semibold leading-none text-zinc-400">A</span>
      </div>
    </div>
  );
}
