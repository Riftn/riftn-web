import * as React from "react";
import { useTranslation } from "react-i18next";

import Pause from "@/components/ui/cut-icons/pause";
import Play from "@/components/ui/cut-icons/play";
import { Slider } from "@/components/ui/slider";
import { formatTime } from "@/lib/audio-waveform";
import { cn } from "@/lib/utils";

type SoundBarProps = Omit<React.ComponentPropsWithoutRef<"audio">, "controls" | "onClick"> & {
  onClick?: React.MouseEventHandler<HTMLDivElement>;
};

/**
 * A sound with its play button, line and time, in place of the browser's own
 * grey bar. The <audio> stays in the page, so whatever stops a page's sound
 * still finds it, and takes every prop an <audio> takes.
 */
export const SoundBar = React.forwardRef<HTMLAudioElement, SoundBarProps>(
  ({ className, onClick, onPlay, onPause, onTimeUpdate, onDurationChange, "aria-label": label, ...audio }, ref) => {
    const { t } = useTranslation();
    const sound = React.useRef<HTMLAudioElement | null>(null);
    const [playing, setPlaying] = React.useState(false);
    const [at, setAt] = React.useState(0);
    const [length, setLength] = React.useState(0);

    return (
      <div role="group" aria-label={label} onClick={onClick} className={cn("flex h-9 w-full items-center gap-2 text-white", className)}>
        <audio
          {...audio}
          ref={(node) => {
            sound.current = node;
            if (typeof ref === "function") ref(node);
            else if (ref) ref.current = node;
          }}
          onPlay={(event) => { setPlaying(true); onPlay?.(event); }}
          onPause={(event) => { setPlaying(false); onPause?.(event); }}
          onTimeUpdate={(event) => { setAt(event.currentTarget.currentTime); onTimeUpdate?.(event); }}
          onDurationChange={(event) => {
            const seconds = event.currentTarget.duration;
            setLength(Number.isFinite(seconds) ? seconds : 0);
            onDurationChange?.(event);
          }}
        />
        <button
          type="button"
          onClick={() => {
            const node = sound.current;
            if (!node) return;
            // A file that can't play reports it through onError.
            if (node.paused) void node.play().catch(() => undefined);
            else node.pause();
          }}
          aria-label={playing
            ? t("copy.4b5a6403c9db", { defaultValue: "Pause audio" })
            : t("copy.33b31bc65885", { defaultValue: "Play audio" })}
          className="-ms-2 flex h-9 w-9 shrink-0 items-center justify-center text-current active:scale-95"
        >
          {playing ? <Pause className="h-4 w-4 fill-current" /> : <Play className="ml-0.5 h-4 w-4 fill-current" />}
        </button>
        <Slider
          className="min-w-0 flex-1"
          trackClassName="[background:color-mix(in_srgb,currentColor_22%,transparent)]"
          value={[Math.min(at, length)]}
          max={length || 1}
          step={0.1}
          disabled={!length}
          aria-label={t("copy.ca9fda1c17a9", { defaultValue: "Seek through audio waveform" })}
          onValueChange={([seconds]) => {
            if (sound.current) sound.current.currentTime = seconds;
            setAt(seconds);
          }}
        />
        <span className="min-w-8 shrink-0 text-end text-xs tabular-nums opacity-75">{length ? formatTime(at || length) : null}</span>
      </div>
    );
  },
);
SoundBar.displayName = "SoundBar";
