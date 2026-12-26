import { useState } from 'react';
import { CharCount } from '@/components/ui/CharCount';
import { Flag, MessageCircle, Check } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { choices, reasons } from '@/lib/ads/feedback';
import { useAdResponse } from '@/lib/ads/use-feedback';

export function AdResponse({ serve, advertiser, pause }: {
  serve: string; advertiser: string; pause: () => void;
}) {
  const f = useAdResponse(serve);
  const [recipient, setRecipient] = useState('');
  function open(type: 'report' | 'feedback') {
    pause();
    setRecipient(advertiser);
    f.setForm(type);
  }
  return <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm"
    onClick={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()}>
    <button type="button" className="inline-flex items-center gap-1.5 py-3 text-muted-foreground"
      disabled={f.done.report} onClick={() => open('report')}>
      <Flag size={14} />{f.done.report ? 'Reported' : 'Report ad'}
    </button>
    <button type="button" className="inline-flex items-center gap-2 rounded-[10px] border border-foreground/20 bg-foreground/5 px-4 py-3 font-semibold text-foreground"
      disabled={f.done.feedback} onClick={() => open('feedback')}>
      {f.done.feedback ? <><Check size={16}/> Feedback sent</> : <><MessageCircle size={16}/> Give feedback</>}
    </button>
    <Dialog open={!!f.form} onOpenChange={next => { if (!next && !f.sending) f.close(); }}>
      <DialogContent className="w-[94%] max-w-sm rounded-3xl bg-background text-foreground">
        <DialogTitle>{f.report ? 'Report ad' : 'Give feedback'}</DialogTitle>
        <DialogDescription>{f.report
          ? 'Only Riftn moderation receives this report. Your profile stays hidden.'
          : 'Sent privately to ' + recipient + '. Your name and profile stay hidden.'}</DialogDescription>
        {!f.report && <div className="grid grid-cols-2 gap-2">
          {choices.map(reason => <button key={reason} type="button" disabled={f.sending}
            aria-pressed={reason === f.reaction} onClick={() => f.setReaction(reason)}
            className="min-h-12 rounded-xl border border-foreground/15 px-2 py-3 text-sm font-medium aria-pressed:bg-foreground aria-pressed:text-background">
            {reason === f.reaction ? '✓ ' : ''}{reasons[reason]}
          </button>)}
        </div>}
        <label className="space-y-2 text-sm">
          {f.report ? 'What should we review?' : 'Add a comment (optional)'}
          <textarea maxLength={240} rows={3} disabled={f.sending} value={f.note}
            className="block w-full resize-none rounded-xl border border-foreground/20 bg-transparent p-3 text-base"
            onChange={event => f.setNote(event.target.value)} />
          <span className="flex justify-between gap-2 text-xs text-muted-foreground">
            Leave out personal details <CharCount length={f.note.length} max={240} />
          </span>
        </label>
        {f.error && <p role="alert" className="text-sm">{f.error}</p>}
        <button type="button" disabled={!f.canSend} onClick={() => void f.send()}
          className="min-h-12 rounded-xl bg-foreground px-4 py-3 font-bold text-background disabled:opacity-40">
          {f.sending ? 'Sending…' : f.report ? 'Send report' : 'Send feedback'}
        </button>
      </DialogContent>
    </Dialog>
  </div>;
}
