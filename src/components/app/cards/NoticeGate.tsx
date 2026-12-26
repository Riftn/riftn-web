import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

const TONES = {
  amber: 'text-amber-300',
  rose: 'text-rose-300',
} as const;

interface NoticeGateProps {
  /** Image to blur behind the notice. A plain dark panel is used without one. */
  preview?: string;
  icon: ReactNode;
  /** What kind of notice it is. */
  label: string;
  /** One line saying why the post is covered. */
  description: string;
  action: string;
  onReveal: () => void;
  tone?: keyof typeof TONES;
  className?: string;
}

/**
 * The cover shared by post notices (content warning, mature): blurred media,
 * what kind of notice it is, and one button. Nothing behind it is playable
 * until it is opened, so it carries no player chrome of its own.
 */
export function NoticeGate({ preview, icon, label, description, action, onReveal, tone = 'amber', className }: NoticeGateProps) {
  return (
    <div data-media-full data-notice-gate data-keep-dark className={cn('relative rounded-2xl overflow-hidden bg-zinc-900', className)}>
      {preview ? (
        <img
          src={preview}
          alt=""
          aria-hidden="true"
          className="w-full max-h-[600px] object-cover blur-2xl scale-110"
          loading="lazy"
        />
      ) : (
        // Inline, not utility classes: paper themes repaint zinc gradients light,
        // and this cover has to stay dark under its white text in every theme.
        <div aria-hidden="true" className="w-full h-full min-h-[14rem]" style={{ background: 'linear-gradient(to bottom right, #27272a, #18181b, #000)' }} />
      )}
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/45 px-6 text-center">
        <div className="mb-1 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 backdrop-blur-[24px] backdrop-saturate-[180%]" style={{ backgroundColor: 'rgb(0 0 0 / 0.4)' }}>
          <span className={cn('flex h-6 w-6 items-center justify-center', TONES[tone])}>{icon}</span>
        </div>
        <span className="text-[15px] font-bold text-white">{label}</span>
        <p className="max-w-xs whitespace-pre-line break-words text-sm font-medium text-white/85">{description}</p>
        <button
          type="button"
          data-no-navigate
          onClick={(e) => {
            // Cards navigate on click; opening the notice must not open the post.
            e.stopPropagation();
            onReveal();
          }}
          className="mt-1 rounded-[10px] bg-white px-5 py-2 text-sm font-semibold text-black transition-colors hover:bg-white/85"
        >
          {action}
        </button>
      </div>
    </div>
  );
}
