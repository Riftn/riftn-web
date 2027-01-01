import { useEffect, useLayoutEffect, useRef, useState, type MutableRefObject } from 'react';
import { useTranslation } from 'react-i18next';
import Chat from '@/components/ui/cut-icons/chat';
import People from '@/components/ui/cut-icons/communities';
import type { Invited, Refusal, Someone, SquareLine } from './useSquare';

export type Head = { x: number; y: number } | null;
/** Room between the options and the name under them. */
const ABOVE = 26, EDGE = 8;

/**
 * What you can do with somebody you tapped, over their head: a few words only
 * they can read, or a place in your group. It goes along with them, and is put
 * in place by hand so that the page is not drawn again with every step.
 */
export function WhoPanel({ who, head, square, refused, onWhisper, signIn, onClose }: {
  who: Someone; /** Filled in here: told where their head is, with every picture. */ head: MutableRefObject<(at: Head) => void>; square: SquareLine;
  refused: (why: Refusal) => string; onWhisper: (who: Someone) => void; signIn: () => void; onClose: () => void;
}) {
  const { t } = useTranslation(), { me, invite, group } = square, panel = useRef<HTMLElement>(null);
  const [sent, setSent] = useState<Refusal | 'sending' | 'sent'>();
  const guest = !who.name || /^Guest [0-9A-F]{4}$/.test(who.name);
  useLayoutEffect(() => {
    if (!guest) return;
    const timer = setTimeout(onClose, 2000);
    return () => clearTimeout(timer);
  }, [guest, who.n, onClose]);
  useLayoutEffect(() => {
    const box = panel.current!, room = box.parentElement!;
    const place = (at: Head) => {
      // Out of sight it stays where it was.
      if (!at) return;
      const { offsetWidth: w, offsetHeight: h } = box, top = (room.querySelector<HTMLElement>('.square-top')?.getBoundingClientRect().bottom ?? 0) + EDGE;
      const x = Math.max(EDGE, Math.min(room.clientWidth - w - EDGE, at.x - w / 2)), y = Math.max(top, Math.min(room.clientHeight - h - EDGE, at.y - ABOVE - h));
      box.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    };
    place({ x: room.clientWidth / 2, y: room.clientHeight * 0.36 });
    head.current = place;
    return () => { head.current = () => {}; };
  }, [head]);
  useEffect(() => { panel.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => {
    if (sent !== 'sent') return;
    const timer = setTimeout(onClose, 1800);
    return () => clearTimeout(timer);
  }, [sent, onClose]);
  const ask = async () => {
    if (!me.signedIn) { signIn(); return; }
    setSent('sending'); setSent(await invite(who) ?? 'sent');
  };
  const why = sent && sent !== 'sending' && sent !== 'sent' ? refused(sent) : '';
  const name = guest ? t('square.visitor', 'A visitor') : who.name;
  return <section ref={panel} tabIndex={-1} className="square-who" aria-label={name} onKeyDown={event => { if (event.key === 'Escape') onClose(); }}>
    <b dir="auto">{name}</b>
    {guest ? <p>{t('square.visitorQuiet', 'Visitors without an account can’t get messages')}</p>
      : sent === 'sent' ? <p role="status">{t('square.invited', 'Invitation sent')}</p>
        : <div>
          <button onClick={() => { if (me.signedIn) { onWhisper(who); onClose(); } else signIn(); }}><Chat />{t('square.whisper', 'Whisper')}</button>
          <button disabled={sent === 'sending'} onClick={() => void ask()}><People />{group ? t('square.inviteIn', 'Add to your group') : t('square.invite', 'Invite to group')}</button>
        </div>}
    {why && <p role="alert">{why}</p>}
  </section>;
}

/** Somebody would like you in their group. */
export function GroupAsk({ from, square, refused, onJoined }: { from: Invited; square: SquareLine; refused: (why: Refusal) => string; onJoined: () => void }) {
  const { t } = useTranslation(), { answer, group } = square;
  const [busy, setBusy] = useState(false), [why, setWhy] = useState<Refusal>();
  const reply = async (yes: boolean) => {
    setBusy(true); setWhy(undefined);
    const error = await answer(from.id, yes);
    setBusy(false);
    if (error) setWhy(error); else if (yes) onJoined();
  };
  return <section className="square-panel square-ask" role="status" aria-label={t('square.invitation', 'Group invitation')}>
    <p dir="auto"><b>{from.name}</b> {t('square.invitesYou', 'invites you to a private group')}</p>
    {group && <p>{t('square.inviteSwap', 'You will leave the group you are in now.')}</p>}
    {why && <p role="alert">{refused(why)}</p>}
    <div className="square-row">
      <button disabled={busy} onClick={() => void reply(false)}>{t('square.inviteNo', 'Not now')}</button>
      <button className="square-main" disabled={busy} onClick={() => void reply(true)}>{t('square.inviteYes', 'Join')}</button>
    </div>
  </section>;
}
