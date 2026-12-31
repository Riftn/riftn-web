import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Mic from '@/components/ui/cut-icons/mic';
import Pause from '@/components/ui/cut-icons/pause';
import Play from '@/components/ui/cut-icons/play';
import Close from '@/components/ui/cut-icons/close';
import Send from '@/components/ui/cut-icons/send';
import { KitButton } from '@/components/app/page-kit/PageKit';
import TipVoiceNote from '@/components/app/tips/TipVoiceNote';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { BadgedName } from '@/components/app/BadgedName';
import { buildAvatarUrl } from '@/lib/media-url';
import { personHandle } from '@/lib/person-name';
import { formatDuration } from '@/lib/feed-utils';
import { cn } from '@/lib/utils';
import type { TipVoiceClip } from '@/lib/live/tip-voice';
import { pokerSay, pokerSayVoice, pokerVoiceUrl, type PokerLine, type PokerTable } from '@/lib/api/dehub/poker';
import { STICKERS, stickerText } from './words';
import { StickerEmoji } from './StickerEmoji';

const VOICE_SECONDS = 15;

function VoiceLine({ line }: { line: PokerLine }) {
  const { t } = useTranslation();
  const [playing, setPlaying] = useState(false);
  const player = useRef<HTMLAudioElement>(null);
  return (
    <button type="button" onClick={() => { const el = player.current; if (!el) return; if (el.paused) void el.play().catch(() => setPlaying(false)); else el.pause(); }}
      aria-label={playing ? t('common.pause', 'Pause') : t('common.play', 'Play')}
      className="-ms-1.5 flex min-h-9 items-center gap-1.5 rounded-lg px-1.5 text-xs font-medium text-white">
      <audio ref={player} src={pokerVoiceUrl(line.id)} preload="none" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} className="hidden" />
      {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
      <Mic className="h-3.5 w-3.5 text-zinc-400" />
      <span className="tabular-nums">{formatDuration(line.seconds ?? 0)}</span>
    </button>
  );
}

/** The four things to shout across the table, between hands and while one starts. Their room stays, so nothing moves. */
export function PokerStickers({ id, shown, busy, run }: { id: string; shown: boolean; busy: boolean; run: (work: () => Promise<unknown>) => Promise<boolean> }) {
  const { t } = useTranslation();
  return (
    <div className={cn('mx-auto grid w-full max-w-[560px] grid-cols-4 gap-1.5 transition-[opacity,visibility] duration-200', !shown && 'invisible opacity-0')}>
      {STICKERS.map((sticker) => (
        <KitButton key={sticker} variant="quiet" className="min-w-0 !px-1 !text-xs" disabled={busy} onClick={() => void run(() => pokerSay(id, { sticker }))}>{stickerText(t, sticker)}</KitButton>
      ))}
    </div>
  );
}

export function PokerChat({ table, busy, run }: { table: PokerTable; busy: boolean; run: (work: () => Promise<unknown>) => Promise<boolean> }) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const [voice, setVoice] = useState(false);
  const [clip, setClip] = useState<TipVoiceClip | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const last = table.chat.at(-1)?.id;
  useEffect(() => { const el = list.current; if (el) el.scrollTop = el.scrollHeight; }, [last]);
  useEffect(() => () => { if (clip) URL.revokeObjectURL(clip.url); }, [clip]);

  const send = async () => {
    if (voice) {
      if (clip && await run(() => pokerSayVoice(table.id, clip.blob))) { setClip(null); setVoice(false); }
      return;
    }
    const said = text.trim();
    if (said && await run(() => pokerSay(table.id, { text: said }))) setText('');
  };
  const nameOf = (line: PokerLine) => line.person?.displayName || personHandle(line.person, '');

  return (
    <div className="flex flex-col gap-2">
      {table.chat.length ? (
        <div ref={list} className="flex max-h-56 flex-col gap-3 overflow-y-auto lg:max-h-[380px]">
          {table.chat.map((line) => (
            <div key={line.id} className="flex items-start gap-2">
              <Avatar className="size-7 shrink-0">
                {line.person?.avatarImageUrl ? <AvatarImage src={buildAvatarUrl(line.person.address, line.person.avatarImageUrl)} alt="" className="object-cover" /> : null}
                <AvatarFallback aria-hidden className="text-xs">{nameOf(line).replace('@', '').charAt(0).toUpperCase()}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <BadgedName className="text-xs font-semibold text-zinc-400" address={line.person?.address} username={line.person?.username} lookupId={line.person?.address}>{nameOf(line)}</BadgedName>
                {line.kind === 'voice' ? <VoiceLine line={line} />
                  : <p dir="auto" className="break-words text-sm text-white">{line.kind === 'sticker' ? <b className="inline-flex items-center gap-1">{stickerText(t, line.text)}<StickerEmoji id={line.text} size={18} /></b> : line.text}</p>}
              </div>
            </div>
          ))}
        </div>
      ) : null}
      {table.mySeat !== null ? (
        <form onSubmit={(event) => { event.preventDefault(); void send(); }} className="flex min-h-11 items-center gap-1 rounded-xl border border-white/10 bg-white/[0.06] ps-3">
          {voice ? (
            <div className="min-w-0 flex-1"><TipVoiceNote clip={clip} onClip={setClip} maxSeconds={VOICE_SECONDS} disabled={busy} /></div>
          ) : (
            <input value={text} onChange={(event) => setText(event.target.value)} maxLength={200} aria-label={t('games.poker.message', { defaultValue: 'Message the table' })}
              placeholder={t('games.poker.message', { defaultValue: 'Message the table' })} className="min-h-11 min-w-0 flex-1 bg-transparent text-base text-white placeholder:text-zinc-400 focus:outline-none sm:text-sm" />
          )}
          {voice && !clip ? (
            <button type="button" onClick={() => setVoice(false)} aria-label={t('common.close', 'Close')} className="flex size-11 shrink-0 items-center justify-center text-white"><Close className="h-4 w-4" /></button>
          ) : voice || text.trim() ? (
            <button type="submit" disabled={busy} aria-label={t('common.send', 'Send')} className="flex size-11 shrink-0 items-center justify-center text-white disabled:opacity-45"><Send className="h-5 w-5" /></button>
          ) : (
            <button type="button" onClick={() => setVoice(true)} aria-label={t('games.poker.voice', { defaultValue: 'Voice note' })} className="flex size-11 shrink-0 items-center justify-center text-white"><Mic className="h-5 w-5" /></button>
          )}
        </form>
      ) : null}
    </div>
  );
}
