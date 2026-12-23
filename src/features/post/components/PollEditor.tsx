import { translateCopy as _translateCopy } from '@/i18n/copy';
import { useTranslation as _useCopy } from 'react-i18next';
import Check from "@/components/ui/cut-icons/check";

import X from "@/components/ui/cut-icons/close";
import Plus from "@/components/ui/cut-icons/add";
import { useState } from 'react';

import { cn } from '@/lib/utils';
import type { PollData, PollOption } from '../types';

interface PollEditorProps {
  poll: PollData;
  onChange: (poll: PollData) => void;
  onRemove: () => void;
}

const DURATION_OPTIONS = [
  { get label() { return _translateCopy("copy.ca4c4a68ebc9", { defaultValue: "{{count}} day", count: 1 }); }, value: 24 },
  { get label() { return _translateCopy("copy.ca4c4a68ebc9", { defaultValue: "{{count}} days", count: 3 }); }, value: 72 },
  { get label() { return _translateCopy("copy.ca4c4a68ebc9", { defaultValue: "{{count}} days", count: 7 }); }, value: 168 },
];

/** Longest custom poll, in hours. The poll API takes any end time; this keeps it sensible. */
export const POLL_MAX_CUSTOM_HOURS = 30 * 24;

export function PollEditor({ poll, onChange, onRemove }: PollEditorProps) {
  const { t: _copy } = _useCopy();
  const isPreset = DURATION_OPTIONS.some(o => o.value === poll.duration);
  const [customOpen, setCustomOpen] = useState(!isPreset);
  const customPicked = customOpen || !isPreset;
  const days = Math.floor(poll.duration / 24);
  const hours = poll.duration % 24;
  const setDuration = (d: number, h: number) =>
    onChange({ ...poll, duration: Math.min(POLL_MAX_CUSTOM_HOURS, Math.max(1, d * 24 + h)) });
  const stepper = (label: string, amount: number, onStep: (delta: number) => void, canDown: boolean, canUp: boolean) => (
    <div className="flex items-center gap-1.5">
      <span className="text-xs text-white/50">{label}</span>
      <button
        type="button"
        onClick={() => onStep(-1)}
        disabled={!canDown}
        aria-label={`${label} -`}
        className="w-7 h-7 rounded-lg border border-white/10 bg-white/[0.06] text-white/80 hover:bg-white/10 disabled:opacity-40 flex items-center justify-center"
      >
        <span aria-hidden className="text-sm leading-none">&minus;</span>
      </button>
      <span className="min-w-[1.5rem] text-center text-sm font-semibold text-white tabular-nums">{amount}</span>
      <button
        type="button"
        onClick={() => onStep(1)}
        disabled={!canUp}
        aria-label={`${label} +`}
        className="w-7 h-7 rounded-lg border border-white/10 bg-white/[0.06] text-white/80 hover:bg-white/10 disabled:opacity-40 flex items-center justify-center"
      >
        <Plus className="w-3.5 h-3.5" />
      </button>
    </div>
  );
  const updateOption = (id: string, text: string) => {
    onChange({
      ...poll,
      options: poll.options.map(o => o.id === id ? { ...o, text } : o),
    });
  };

  const removeOption = (id: string) => {
    onChange({ ...poll, options: poll.options.filter(o => o.id !== id) });
  };

  const addOption = () => {
    if (poll.options.length >= 4) return;
    onChange({
      ...poll,
      options: [...poll.options, { id: Date.now().toString(), text: '' }],
    });
  };

  return (
    <div className="mt-3 mb-1 rounded-2xl border border-white/10 bg-white/[0.04] overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-white/10">
        <span className="text-xs font-semibold text-white/70 uppercase tracking-wider">{_copy("copy.d54f7d124c7d", { defaultValue: "Poll" })}</span>
        <button
          type="button"
          onClick={onRemove}
          className="p-1 rounded-lg hover:bg-white/10 transition-colors"
        >
          <X className="w-3.5 h-3.5 text-white/50" />
        </button>
      </div>

      {/* Question */}
      <div className="px-3 pt-3">
        <input
          type="text"
          value={poll.question}
          onChange={e => onChange({ ...poll, question: e.target.value })}
          placeholder={_copy("copy.cbc976c32215", { defaultValue: "Ask a question..." })}
          maxLength={200}
          className="w-full bg-white/[0.06] border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder:text-white/30 outline-none mb-2"
        />
      </div>

      {/* Options */}
      <div className="p-3 flex flex-col gap-2">
        {poll.options.map((option, idx) => (
          <div key={option.id} className="flex items-center gap-2">
            <div className="flex-1 flex items-center gap-2 bg-white/[0.06] border border-white/10 rounded-xl px-3 py-2">
              <span className="text-xs text-white/30 font-medium w-4 shrink-0">{idx + 1}</span>
              <input
                type="text"
                value={option.text}
                onChange={e => updateOption(option.id, e.target.value)}
                placeholder={_copy("copy.c553678c42d5", { defaultValue: "Option {{value1}}", value1: idx + 1 })}
                maxLength={60}
                className="flex-1 bg-transparent text-sm text-white placeholder:text-white/30 outline-none"
              />
            </div>
            {poll.options.length > 2 && (
              <button
                type="button"
                onClick={() => removeOption(option.id)}
                className="p-1.5 rounded-lg hover:bg-white/10 transition-colors shrink-0"
              >
                <X className="w-3.5 h-3.5 text-white/40" />
              </button>
            )}
          </div>
        ))}

        {poll.options.length < 4 && (
          <button
            type="button"
            onClick={addOption}
            className="flex items-center gap-2 px-3 py-2 rounded-xl border border-dashed border-white/15 text-xs text-white/40 hover:text-white/60 hover:border-white/25 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />{_copy("copy.ffbcabd155ad", { defaultValue: "Add option" })}</button>
        )}
      </div>

      {/* Multiple choice */}
      <div className="px-3 pb-2">
        <button
          type="button"
          onClick={() => onChange({ ...poll, isMultipleChoice: !poll.isMultipleChoice })}
          className="flex items-center gap-2 text-xs text-white/50 hover:text-white/70 transition-colors"
        >
          <span className={cn(
            'w-4 h-4 rounded flex items-center justify-center border transition-colors',
            poll.isMultipleChoice ? 'bg-blue-500 border-blue-500' : 'border-white/30'
          )}>
            {poll.isMultipleChoice && <Check className="w-2.5 h-2.5 text-white" />}
          </span>{_copy("copy.2f68e65b4ded", { defaultValue: "Allow multiple answers" })}</button>
      </div>

      {/* Duration: 1, 3 or 7 days, or Custom (days + hours, 1 hour to 30 days) */}
      <div className="px-3 pb-3 flex flex-col gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs text-white/40 shrink-0">{_copy("copy.298d6c7549e4", { defaultValue: "Duration:" })}</span>
          <div className="flex gap-1.5 flex-wrap">
            {DURATION_OPTIONS.map(opt => {
              const picked = !customPicked && poll.duration === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => { setCustomOpen(false); onChange({ ...poll, duration: opt.value }); }}
                  data-poll-duration
                  aria-pressed={picked}
                  className={cn(
                    'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors',
                    picked
                      ? 'bg-white text-black'
                      : 'bg-white/[0.06] text-white/50 hover:bg-white/10 hover:text-white/70'
                  )}
                >
                  {picked && <Check className="w-3 h-3" />}
                  {opt.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setCustomOpen(true)}
              data-poll-duration
              aria-pressed={customPicked}
              aria-expanded={customPicked}
              className={cn(
                'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors',
                customPicked
                  ? 'bg-white text-black'
                  : 'bg-white/[0.06] text-white/50 hover:bg-white/10 hover:text-white/70'
              )}
            >
              {customPicked && <Check className="w-3 h-3" />}
              {_copy('earnings.custom', { defaultValue: 'Custom' })}
            </button>
          </div>
        </div>
        {customPicked && (
          <div className="flex items-center gap-4 flex-wrap" data-poll-custom-duration>
            {stepper(_copy('composerKit.days', { defaultValue: 'Days' }), days, (delta) => setDuration(days + delta, hours), days > 0 && poll.duration - 24 >= 1, poll.duration + 24 <= POLL_MAX_CUSTOM_HOURS)}
            {stepper(_copy('composerKit.hours', { defaultValue: 'Hours' }), hours, (delta) => setDuration(days, hours + delta), hours > 0 && poll.duration - 1 >= 1, hours < 23 && poll.duration + 1 <= POLL_MAX_CUSTOM_HOURS)}
          </div>
        )}
      </div>
    </div>
  );
}
