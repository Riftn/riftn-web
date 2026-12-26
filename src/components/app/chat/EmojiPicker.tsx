import { useState } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Smile } from 'lucide-react';
import { cn } from '@/lib/utils';
import { EmojiPanel } from '@/components/app/emoji/EmojiPanel';

interface EmojiPickerProps {
  onEmojiSelect: (emoji: string) => void;
  label: string;
  overVideo?: boolean;
}

export function EmojiPicker({ onEmojiSelect, label, overVideo }: EmojiPickerProps) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={label}
          data-keep-dark={overVideo ? '' : undefined}
          className={cn("h-8 w-8 shrink-0 hover:text-white", overVideo ? "text-white hover:bg-white/10" : "text-zinc-400 hover:bg-zinc-700")}
        >
          {/* Same ink as the mic beside it: text-current picked up the
              page ink, near-black on desktop dark themes. */}
          <Smile className="w-5 h-5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent collisionPadding={8}
        className="w-[calc(100vw-1rem)] sm:w-[22rem] p-0 overflow-hidden" align="end" side="top">
        <EmojiPanel
          onSelect={(emoji, { keepOpen }) => {
            onEmojiSelect(emoji);
            if (!keepOpen) setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
