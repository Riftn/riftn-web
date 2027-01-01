import type { MouseEvent, RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import Coins from '@/components/ui/cut-icons/coins';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { Tile } from '../page/Tile';

interface Props {
  page: boolean;
  shouldMint: boolean;
  setShouldMint: (value: boolean) => void;
  mintRequired: boolean;
  mintFeeLabel?: string | null;
  photoEditorRef?: RefObject<HTMLDivElement>;
}

export function MintPostToggle({ page, shouldMint, setShouldMint, mintRequired, mintFeeLabel, photoEditorRef }: Props) {
  const { t } = useTranslation();
  const label = t('copy.8059f6bc8ca0', { defaultValue: 'Mint post' });
  const required = mintRequired ? t('copy.3bd09b121466', { defaultValue: '(required for bounty)' }) : undefined;

  // WebKit can send the next Space to the switch even while the caret
  // remains in the photo description. Keep click and keyboard activation intact.
  function editingDescription() {
    const editor = photoEditorRef?.current;
    return editor && editor.ownerDocument.activeElement === editor;
  }

  function keepDescriptionFocus(event: MouseEvent) {
    if (event.button === 0 && editingDescription()) event.preventDefault();
  }

  // Native label activation also focuses the switch after mouseup.
  function activateLabel(event: MouseEvent<HTMLLabelElement>) {
    const control = event.currentTarget.control;
    if (!control || control.contains(event.target as Node) || !editingDescription()) return;
    event.preventDefault();
    control.click();
  }

  if (page) {
    const enabled = shouldMint || mintRequired;
    return (
      <Tile toggles icon={<Coins />} label={label} on={enabled} disabled={mintRequired} title={required}
        value={enabled ? (mintFeeLabel || t('createPage.on', { defaultValue: 'On' })) : t('createPage.off', { defaultValue: 'Off' })}
        onMouseDown={keepDescriptionFocus} onClick={() => setShouldMint(!shouldMint)}
      />
    );
  }

  return (
    <label onClick={activateLabel} onMouseDown={keepDescriptionFocus} className={cn(
      'flex min-h-10 items-center justify-between py-0.5',
      mintRequired ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
    )}>
      <div className="flex items-center gap-2 min-w-0">
        <Coins className="w-4 h-4 text-white shrink-0" />
        <span className="text-sm text-white">{label}</span>
        {shouldMint && mintFeeLabel && <span className="text-xs text-white/50 truncate">({mintFeeLabel})</span>}
        {required && <span className="text-xs text-white/50 truncate">{required}</span>}
      </div>
      <Switch aria-label={label} checked={shouldMint} onCheckedChange={setShouldMint}
        disabled={mintRequired} className="data-[state=checked]:bg-white" />
    </label>
  );
}
