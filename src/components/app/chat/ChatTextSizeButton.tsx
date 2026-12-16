/**
 * "Aa" in a chat: pick how big chat text is. Saved on this device and shared
 * with Settings → Appearance → Chat text size.
 */
import { useTranslation } from 'react-i18next';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { ChatTextSizeSlider } from './ChatTextSizeSlider';

export function ChatTextSizeButton({ className }: { className?: string }) {
  const { t } = useTranslation();
  const label = t('chatTextSize.title', 'Text size');

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-chat-text-size
          aria-label={label}
          title={label}
          className={cn(
            'inline-flex h-8 min-w-8 items-center justify-center rounded-lg px-1.5 text-zinc-400 motion-safe:transition-transform motion-safe:enabled:hover:scale-105',
            className,
          )}
        >
          <span data-chat-text-size-glyph aria-hidden="true" className="font-semibold leading-none tracking-tight">
            <span className="text-[11px]">A</span><span className="text-[15px]">a</span>
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" align="start" className="w-56 rounded-xl border-zinc-700 bg-zinc-900 p-1.5">
        <p className="px-2 pb-1 pt-0.5 text-xs font-medium text-zinc-400">{label}</p>
        <ChatTextSizeSlider className="px-2" />
      </PopoverContent>
    </Popover>
  );
}
