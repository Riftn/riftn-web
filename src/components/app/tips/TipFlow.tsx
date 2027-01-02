/**
 * The tip sheet, one step at a time.
 *
 * 1. Pick: only the options. The gifts of a live or the amounts of a tip,
 *    with the ways to get tokens or to give something else under them.
 * 2. Note: the pick read back, and room to write a line with it. Skipped
 *    where no line goes with the tip.
 * 3. Confirm: what is about to be sent, the one button that sends it, and
 *    the other coins it can be paid with.
 *
 * Buying tokens and gifting subscriptions open as steps of the same sheet and
 * hand back to the step they were opened from, so nobody is sent away from a
 * tip half made.
 *
 * Nothing here reads a wallet or pays; the sheets that use it own that.
 */
import { Suspense, lazy, useEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { DrawerTitle } from '@/components/ui/drawer';
import { cn } from '@/lib/utils';
import { KitButton } from '@/components/app/page-kit/PageKit';
import type { GiftTier } from '@/lib/live/gift-tiers';
import type { TipVoiceClip } from '@/lib/live/tip-voice';
import Mic from '@/components/ui/cut-icons/mic';
import {
  TipAmountChips,
  TipAmountField,
  TipAmountGrid,
  TipAmountShown,
  TipBackButton,
  TipCloseButton,
  TipGiftGrid,
  TipGiftPicture,
  TipNoteField,
  TipPayButton,
  TipSheetHeader,
  TipStages,
} from './TipSheetParts';

// The recorder is only fetched by a sheet whose note can be spoken.
const TipVoiceNote = lazy(() => import('./TipVoiceNote'));

export type TipStage = 'pick' | 'amount' | 'note' | 'confirm' | 'buy' | 'subs';

/** A quiet line under the options: another way to give, or the way to more tokens. */
const FOOT_LINK = 'flex h-10 items-center px-3 text-[13px] font-medium text-white/60 transition-colors [@media(hover:hover)]:hover:text-white';

export interface TipFlowNote {
  id: string;
  value: string;
  onChange: (next: string) => void;
  placeholder: string;
  /** What happens to the line, said under it once there is one. */
  hint?: ReactNode;
  isPrivate?: boolean;
  onTogglePrivate?: () => void;
  privateLabel?: string;
  publicLabel?: string;
  maxLength: number;
  trailing?: ReactNode;
  tooLong?: boolean;
  /** The line can be recorded instead of typed: the sender's clip and where it goes. */
  voice?: { clip: TipVoiceClip | null; onClip: (next: TipVoiceClip | null) => void; maxSeconds: number };
}

export interface TipFlowPanel {
  title: string;
  /** `done` goes back to the step the panel was opened from; `go` opens another step. */
  body: (flow: { done: () => void; go: (next: TipStage) => void }) => ReactNode;
}

export interface TipFlowGifts {
  tiers: readonly GiftTier[];
  nameOf: (tier: GiftTier) => string;
  /** The amount, in the unit being paid, that buys a gift. */
  amountOf: (tier: GiftTier) => number;
  /** The gift an amount in that unit plays. */
  tierOf: (amount: number) => GiftTier | null;
  onPickTier?: (tier: GiftTier) => void;
  priceOf?: (tier: GiftTier) => string;
  plays: (tier: GiftTier) => string;
}

interface TipFlowProps {
  stage: TipStage;
  onStage: (next: TipStage) => void;
  face: (size: string) => ReactNode;
  /** Who it is for, as the sheet's title. */
  heading: ReactNode;
  line?: ReactNode;
  /** A tip is on its way: nothing moves until it lands. */
  busy: boolean;
  /** Said in place of the options when no tip can be sent. */
  notice?: ReactNode;
  gifts?: TipFlowGifts;
  /** The amounts to offer, smallest first, in the unit being paid. */
  amounts: readonly number[];
  amount: string;
  onAmount: (next: string) => void;
  /** `amount` as a number; NaN while it is not one. */
  parsed: number;
  min: number;
  short: boolean;
  unitIcon: string;
  unitWord: string;
  max?: { label: string; onPick: () => void };
  note?: TipFlowNote;
  pay: { label: ReactNode; busyLabel: ReactNode; disabled: boolean; onClick: () => void };
  /** The other coins, under the button that pays. */
  payWith?: ReactNode;
  /** Quiet lines under the options. A `stage` opens that panel of this sheet. */
  links?: ReadonlyArray<{ key: string; label: string; stage?: 'buy' | 'subs'; onClick?: () => void }>;
  /** Anything else that belongs with those lines. */
  extra?: ReactNode;
  panels?: { buy?: TipFlowPanel; subs?: TipFlowPanel };
  /** Short of tokens (not of another coin): the confirmation offers to buy some instead of a button that cannot send. */
  buyWhenShort?: boolean;
}

export function TipFlow({
  stage, onStage, face, heading, line, busy, notice, gifts, amounts, amount, onAmount, parsed, min, short,
  unitIcon, unitWord, max, note, pay, payWith, links, extra, panels, buyWhenShort = true,
}: TipFlowProps) {
  const { t } = useTranslation();
  /** The steps walked to get here, so Back retraces them. */
  const trail = useRef<TipStage[]>([]);
  const wentBack = useRef(false);
  useEffect(() => { if (stage === 'pick') trail.current = []; }, [stage]);

  const go = (next: TipStage) => {
    wentBack.current = false;
    trail.current.push(stage);
    onStage(next);
  };
  const back = () => {
    wentBack.current = true;
    onStage(trail.current.pop() ?? 'pick');
  };
  const afterAmount = () => go(note ? 'note' : 'confirm');

  const typed = amount.trim() !== '' && !Number.isNaN(parsed) && parsed > 0;
  const tier = gifts && typed ? gifts.tierOf(parsed) : null;
  const unit = <><img src={unitIcon} alt="" className="h-4 w-4" />{unitWord}</>;
  const figure = typed ? parsed.toLocaleString(undefined, { maximumFractionDigits: 2 }) : '0';
  const noteText = note?.value.trim() ?? '';
  const voiceClip = note?.voice?.clip ?? null;

  const close = <TipCloseButton label={t('common.close', 'Close')} />;
  const backButton = <TipBackButton label={t('common.back', 'Back')} onClick={back} disabled={busy} />;
  const title = (text: ReactNode) => (
    <DrawerTitle className="flex min-w-0 justify-center text-[15px] font-semibold leading-5 tracking-normal text-white">{text}</DrawerTitle>
  );
  const person = (withBack: boolean) => (
    <TipSheetHeader face={face('h-12 w-12 text-lg')} title={title(heading)} line={line} close={close} back={withBack ? backButton : undefined} />
  );

  const panel = stage === 'buy' ? panels?.buy : stage === 'subs' ? panels?.subs : undefined;

  return (
    <TipStages stage={stage} first="pick" back={wentBack.current}>
      {panel ? (
        <>
          <TipSheetHeader title={title(panel.title)} close={close} back={backButton} />
          <div className="flex-1 pt-3">{panel.body({ done: back, go })}</div>
        </>
      ) : stage === 'amount' ? (
        <>
          {person(true)}
          <div className="flex flex-1 flex-col gap-4">
            <TipAmountField
              autoFocus
              label={t('wallet.amount', 'Amount')}
              value={amount}
              onChange={onAmount}
              unit={unit}
              note={tier && gifts ? gifts.plays(tier) : undefined}
              warn={short ? t('tip.notEnough', 'You don’t have that much') : undefined}
            />
            <TipAmountChips amounts={amounts} selected={typed ? parsed : null} onPick={(value) => onAmount(String(value))} max={max} />
            <KitButton data-tip-next className="!mt-auto !h-12 w-full !text-[15px]" disabled={!typed || parsed < min} onClick={afterAmount}>
              {t('common.next', 'Next')}
            </KitButton>
          </div>
        </>
      ) : stage === 'note' && note ? (
        <>
          {person(true)}
          <div className="flex flex-1 flex-col gap-3 pt-1">
            {tier && gifts ? (
              <div data-tip-picked role="group" aria-label={gifts.nameOf(tier)} className="flex flex-col items-center">
                <TipGiftPicture tierKey={tier.key} amount={figure} coin={unitIcon} className="w-24" />
              </div>
            ) : (
              <p data-tip-picked className="flex items-center justify-center gap-2 text-[13px] leading-5 text-white/80">
                <img src={unitIcon} alt="" className="h-4 w-4" />
                <span className="min-w-0 truncate"><span className="tabular-nums">{figure}</span> {unitWord}</span>
              </p>
            )}
            <TipNoteField
              id={note.id}
              value={note.value}
              onChange={note.onChange}
              placeholder={note.placeholder}
              isPrivate={note.isPrivate}
              onTogglePrivate={note.onTogglePrivate}
              privateLabel={note.privateLabel}
              publicLabel={note.publicLabel}
              maxLength={note.maxLength}
              leading={note.voice ? (
                <Suspense fallback={<span />}>
                  <TipVoiceNote clip={note.voice.clip} onClip={note.voice.onClip} maxSeconds={note.voice.maxSeconds} disabled={busy} />
                </Suspense>
              ) : undefined}
              trailing={note.trailing}
            />
            {voiceClip ? (
              <p className="text-center text-[11px] leading-4 text-white/60">{t('liveGift.voiceHint', 'Everyone watching hears your recording instead of the read-aloud voice.')}</p>
            ) : note.hint && noteText ? <p className="text-center text-[11px] leading-4 text-white/60">{note.hint}</p> : null}
            <KitButton data-tip-next className="!mt-auto !h-12 w-full !text-[15px]" disabled={!!note.tooLong} onClick={() => go('confirm')}>
              {noteText || voiceClip ? t('common.next', 'Next') : t('tip.skipNote', 'Skip')}
            </KitButton>
          </div>
        </>
      ) : stage === 'confirm' ? (
        <>
          {person(true)}
          <div className="flex flex-1 flex-col gap-3 pt-1">
            <div className="flex flex-1 flex-col items-center justify-center gap-3">
            {tier && gifts ? (
              <div data-tip-amount className="flex flex-col items-center text-center">
                <TipGiftPicture size="large" tierKey={tier.key} amount={figure} coin={unitIcon} className="w-40" />
                <p className={cn('mt-3 text-sm font-medium leading-5', short ? 'text-red-400' : 'text-white')}>
                  {short ? t('tip.notEnough', 'You don’t have that much') : gifts.plays(tier)}
                </p>
              </div>
            ) : (
              <TipAmountShown value={figure} unit={unit} warn={short ? t('tip.notEnough', 'You don’t have that much') : undefined} />
            )}
            {note && (noteText || voiceClip) ? (
              <button
                type="button"
                data-tip-note-shown
                onClick={back}
                disabled={busy}
                className="mx-auto flex max-w-full items-center gap-2 rounded-xl bg-white/[0.06] px-3 py-2 text-left ring-1 ring-inset ring-white/10 transition-colors [@media(hover:hover)]:hover:bg-white/10"
              >
                {voiceClip ? <Mic className="h-3.5 w-3.5 shrink-0 text-white/80" /> : null}
                <span className="line-clamp-2 min-w-0 text-[13px] leading-[18px] text-white">{noteText || t('liveGift.voiceNote', 'Your voice')}</span>
                <span className="shrink-0 text-xs font-medium text-white/60">{t('common.edit', 'Edit')}</span>
              </button>
            ) : null}
            </div>
            <div className="flex flex-col gap-1">
              {short && buyWhenShort && panels?.buy ? (
                <KitButton data-tip-buy className="!h-12 w-full !text-[15px]" onClick={() => go('buy')}>{panels.buy.title}</KitButton>
              ) : (
                <TipPayButton busy={busy} busyLabel={pay.busyLabel} disabled={pay.disabled} onClick={pay.onClick} label={pay.label} />
              )}
              {/* Its room is kept while the wallet is read, so the button above does not move when it arrives. */}
              {payWith ? <div className="flex min-h-10 flex-wrap items-center justify-center gap-x-2">{payWith}</div> : null}
            </div>
          </div>
        </>
      ) : (
        <>
          {person(false)}
          <div className="flex flex-col gap-2 pt-2">
            {notice ?? (gifts ? (
              <TipGiftGrid
                tiers={gifts.tiers}
                selected={typed && (parsed !== 1500 || tier?.key === 'applesauce') ? parsed : null}
                nameOf={gifts.nameOf}
                priceOf={gifts.priceOf}
                coin={unitIcon}
                label={{ back: t('common.back', 'Back'), on: t('common.next', 'Next') }}
                onPick={(picked) => { onAmount(String(gifts.amountOf(picked))); gifts.onPickTier?.(picked); afterAmount(); }}
              />
            ) : (
              <TipAmountGrid
                amounts={amounts}
                selected={typed ? parsed : null}
                unit={unitWord}
                coin={unitIcon}
                label={{ back: t('common.back', 'Back'), on: t('common.next', 'Next') }}
                onPick={(value) => { onAmount(String(value)); afterAmount(); }}
                other={{ label: t('tip.otherAmount', 'Other amount'), onPick: () => go('amount') }}
              />
            ))}
            <div data-tip-foot className="flex flex-wrap items-center justify-center">
              {/* The amounts have a key for it; the gifts are pages of pictures, so it is always in reach here. */}
              {gifts && !notice ? (
                <button type="button" data-tip-other-amount onClick={() => go('amount')} className={FOOT_LINK}>
                  {t('tip.otherAmount', 'Other amount')}
                </button>
              ) : null}
              {links?.map((link) => (
                <button
                  key={link.key}
                  type="button"
                  data-tip-link={link.key}
                  onClick={() => (link.stage ? go(link.stage) : link.onClick?.())}
                  className={FOOT_LINK}
                >
                  {link.label}
                </button>
              ))}
              {extra}
            </div>
          </div>
        </>
      )}
    </TipStages>
  );
}
