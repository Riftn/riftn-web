import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { Slider } from '@/components/ui/slider';
import type { PokerHandView, PokerMove, PokerTable } from '@/lib/api/dehub/poker';
import { chips } from './words';

/** Fold, call and raise. The slider opens on the first tap of Raise. */
export function PokerActions({ table, hand, busy, onMove }: { table: PokerTable; hand: PokerHandView; busy: boolean; onMove: (move: PokerMove) => void }) {
  const { t } = useTranslation();
  const options = hand.options!;
  const [to, setTo] = useState(options.minTo);
  const [raising, setRaising] = useState(false);
  const turnKey = `${hand.number}-${hand.street}-${options.minTo}-${options.call}`;
  useEffect(() => { setTo(options.minTo); setRaising(false); }, [turnKey, options.minTo]);

  const mine = table.seats[table.mySeat!];
  const match = mine.bet + options.call;
  const clamp = (n: number) => Math.min(options.maxTo, Math.max(options.minTo, Math.round(n)));
  const all = options.maxTo === mine.bet + mine.stack;
  const allInText = t('games.poker.allIn', { defaultValue: 'All in' });
  // Three to pick from: the smallest raise only stands in when two of the others are the same.
  const sizes = [
    { label: t('games.poker.min', { defaultValue: 'Min' }), to: options.minTo },
    { label: t('games.poker.halfPot', { defaultValue: 'Half pot' }), to: clamp(match + (hand.pot + options.call) / 2) },
    { label: t('games.poker.fullPot', { defaultValue: 'Pot' }), to: clamp(match + hand.pot + options.call) },
    { label: all ? allInText : t('games.poker.max', { defaultValue: 'Max' }), to: options.maxTo },
  ].filter((size, i, list) => list.findIndex((other) => other.to === size.to) === i);
  const presets = sizes.slice(-3);
  const goesAllIn = all && to === options.maxTo;

  return (
    <div className="flex flex-col gap-2">
      {raising ? (
        <div className="flex flex-col gap-1">
          <Slider aria-label={t('games.poker.raiseTo', { defaultValue: 'Raise to' })} aria-valuetext={chips(to)} min={options.minTo} max={options.maxTo}
            step={1} value={[to]} onValueChange={([next]) => setTo(next === options.maxTo ? next : clamp(Math.round(next / table.small) * table.small))} />
          <div className="grid auto-cols-fr grid-flow-col gap-2">
            {presets.map((preset) => (
              <button key={preset.label} type="button" data-kit-chip data-active={to === preset.to} aria-pressed={to === preset.to} onClick={() => setTo(preset.to)}
                className="!h-auto !min-h-12 flex-col justify-center !gap-0 leading-tight">
                <span>{preset.label}</span><span className="text-xs font-normal tabular-nums">{chips(preset.to)}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
      <div className="grid auto-cols-fr grid-flow-col gap-2">
        <KitButton variant="quiet" className="h-12" disabled={busy} onClick={() => onMove({ type: 'fold' })}>{t('games.poker.fold', { defaultValue: 'Fold' })}</KitButton>
        <KitButton variant={options.canRaise ? 'quiet' : 'primary'} className="h-12" disabled={busy} onClick={() => onMove({ type: options.canCheck ? 'check' : 'call' })}>
          {options.canCheck ? t('games.poker.check', { defaultValue: 'Check' }) : t('games.poker.call', { defaultValue: 'Call {{n}}', n: chips(options.call) })}
        </KitButton>
        {options.canRaise ? (
          <KitButton variant="primary" className="h-12" disabled={busy}
            onClick={() => (raising || options.minTo === options.maxTo ? onMove({ type: 'raise', to }) : setRaising(true))}>
            {goesAllIn ? allInText : raising ? t('games.poker.raiseBy', { defaultValue: 'Raise {{n}}', n: chips(to) }) : t('games.poker.raise', { defaultValue: 'Raise' })}
          </KitButton>
        ) : null}
      </div>
    </div>
  );
}
