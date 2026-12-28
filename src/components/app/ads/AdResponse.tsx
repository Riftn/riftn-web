import { cn } from '@/lib/utils';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CharCount } from '@/components/ui/CharCount';
import { Flag, MessageCircle, Check } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { choices, reasonLabel } from '@/lib/ads/feedback';
import { useAdResponse } from '@/lib/ads/use-feedback';

export function AdResponse({ serve, advertiser, pause }: {
  serve: string; advertiser: string; pause: () => void;
}) {
  const { t } = useTranslation();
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
      <Flag size={14} />{f.done.report ? t('ads.responseReported', { defaultValue: 'Reported' }) : t('ads.responseReport', { defaultValue: 'Report ad' })}
    </button>
    <button type="button" className="inline-flex items-center gap-2 rounded-[10px] border border-foreground/20 bg-foreground/5 px-4 py-3 font-semibold text-foreground"
      disabled={f.done.feedback} onClick={() => open('feedback')}>
      {f.done.feedback ? <><Check size={16}/> {t('ads.responseSent', { defaultValue: 'Feedback sent' })}</> : <><MessageCircle size={16}/> {t('ads.responseGive', { defaultValue: 'Give feedback' })}</>}
    </button>
    <Dialog open={!!f.form} onOpenChange={next => { if (!next && !f.sending) f.close(); }}>
      <DialogContent className="w-[94%] max-w-sm">
        <DialogTitle>{f.report ? t('ads.responseReport', { defaultValue: 'Report ad' }) : t('ads.responseGive', { defaultValue: 'Give feedback' })}</DialogTitle>
        <DialogDescription>{f.report
          ? t('ads.responsePrivate', { defaultValue: 'Only Riftn moderation receives this report. Your profile stays hidden.' })
          : t('ads.responseRecipient', { defaultValue: 'Sent privately to {{name}}. Your name and profile stay hidden.', name: recipient })}</DialogDescription>
        {!f.report && <div className="grid grid-cols-2 gap-2">
          {choices.map(reason => <button key={reason} type="button" disabled={f.sending}
            aria-pressed={reason === f.reaction} onClick={() => f.setReaction(reason)}
            className={cn('min-h-11 rounded-lg border border-white/15 px-2 text-sm font-medium', reason === f.reaction ? 'bg-white text-black' : 'bg-white/[0.04]')}>
            {reasonLabel(reason)}
          </button>)}
        </div>}
        <label className="space-y-2 text-sm">
          {f.report ? t('ads.responseReview', { defaultValue: 'What should we review?' }) : t('ads.responseComment', { defaultValue: 'Add a comment' })}
          <textarea maxLength={240} rows={3} disabled={f.sending} value={f.note}
            className="block w-full resize-none rounded-xl border border-white/15 bg-white/[0.04] p-3 text-base"
            onChange={event => f.setNote(event.target.value)} />
          <span className="flex justify-between gap-2 text-xs text-muted-foreground">
            {t('ads.responsePrivacy', { defaultValue: 'Leave out personal details' })} <CharCount length={f.note.length} max={240} />
          </span>
        </label>
        {f.error && <p role="alert" className="text-sm">{f.error}</p>}
        <Button type="button" disabled={!f.canSend} onClick={() => void f.send()}>
          {f.sending ? t('ads.responseSending', { defaultValue: 'Sending…' }) : f.report ? t('ads.responseSendReport', { defaultValue: 'Send report' }) : t('ads.responseSend', { defaultValue: 'Send feedback' })}
        </Button>
      </DialogContent>
    </Dialog>
  </div>;
}
