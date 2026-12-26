import type { MouseEvent, ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MoreHorizontal } from 'lucide-react';
import Reply from '@/components/ui/cut-icons/reply';
import Languages from '@/components/ui/cut-icons/language';
import { TipGemIcon } from '@/components/app/cards/TipGemIcon';
import { chatLineGem, usePostGift } from '@/lib/post-gift';
import { formatCount } from '@/lib/format-count';

/**
 * The small row by a Public Chat line's time: Reply, Tip, Translate and More.
 * A button only shows when its action applies, and a tipped line keeps its
 * total beside the gem (on your own lines too, where there is no Tip).
 */
export function ChatLineActions({ messageId, onReply, onTip, tips = 0, onTranslate, translated, onMore }: {
  /** The line, so a gift sent to it knows which diamond to land in. */
  messageId?: string;
  onReply?: () => void;
  onTip?: () => void;
  /** Tokens the line has received. */
  tips?: number;
  onTranslate?: () => void;
  translated?: boolean;
  onMore: (button: HTMLElement) => void;
}) {
  const { t } = useTranslation();
  // The gem swirls when a tip lands while the line is on screen, not on load.
  const [burst, setBurst] = useState(0);
  const last = useRef(tips);
  useEffect(() => {
    if (tips > last.current) setBurst((n) => n + 1);
    last.current = tips;
  }, [tips]);

  const gemId = messageId ? chatLineGem(messageId) : undefined;
  const gift = usePostGift(gemId);
  const tipLabel = t('comments.tip', { defaultValue: 'Tip' });
  const gem = <TipGemIcon tipped={tips > 0} burstKey={burst} gift={gift} quiet counted className="h-[15px] w-[15px]" plainClassName="" />;
  const total = tips > 0 && <span data-line-tips className="text-[11px] tabular-nums leading-none">{formatCount(tips)}</span>;

  const button = (key: string, label: string, icon: ReactNode, run: (button: HTMLElement) => void) => (
    <button
      type="button"
      data-line-action={key}
      data-tip-post={key === 'tip' ? gemId : undefined}
      aria-label={label}
      aria-haspopup={key === 'more' ? 'menu' : undefined}
      title={label}
      onClick={(e: MouseEvent<HTMLButtonElement>) => { e.stopPropagation(); run(e.currentTarget); }}
      // The hit area reaches past the row, so a thumb gets 44px without the line growing.
      // While lines are being picked the buttons go, their room stays: nothing moves.
      className="relative inline-flex h-6 min-w-9 [[data-msg-picked]_&]:invisible items-center justify-center gap-1 px-1 after:absolute after:-top-2 after:-bottom-3 after:inset-x-0 active:opacity-60 [@media(hover:hover)]:hover:text-white"
    >
      {icon}
    </button>
  );

  return (
    <span data-line-actions className="ml-0.5 inline-flex items-center text-zinc-400 [&_svg]:opacity-75">
      {onReply && button('reply', t('copy.c253f451bdd5', { defaultValue: 'Reply' }), <Reply className="h-[15px] w-[15px]" />, onReply)}
      {onTip
        ? button('tip', tips > 0 ? `${tipLabel}, ${formatCount(tips)}` : tipLabel, <>{gem}{total}</>, onTip)
        : total && <span className="inline-flex h-6 items-center gap-1 px-2">{gem}{total}</span>}
      {onTranslate && button(
        'translate',
        translated ? t('chatHold.showOriginal', { defaultValue: 'Original' }) : t('chatHold.translate', { defaultValue: 'Translate' }),
        <Languages className="h-[15px] w-[15px]" />,
        onTranslate,
      )}
      {button('more', t('common.more', { defaultValue: 'More' }), <MoreHorizontal className="h-[15px] w-[15px]" />, onMore)}
    </span>
  );
}
