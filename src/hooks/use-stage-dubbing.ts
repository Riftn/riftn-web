import { useTranslation as _useCopy } from 'react-i18next';
/**
 * Live dubbing — the paying listener's half.
 * ==========================================
 *
 * Opens a tab, not a meter. Starting checks the wallet can afford it and
 * charges nothing; each minute silently ticks a counter on the server; when
 * the stage ends the listener sees what they used and confirms once.
 *
 * The bill is paid from the listener's Tokens balance.
 *
 * The generating half lives in `use-stage-captions.ts`, hanging off the same
 * finalised-line trigger as translation.
 *
 * Payment code is imported where it is used: this hook is reached statically
 * from AppLayout (→ AudioSpacesModal → StageCaptions).
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import i18n from 'i18next';
import { supabase } from '@/integrations/supabase/client';
import { ensureFreshToken } from '@/lib/api/dehub/core';
import { useOptionalStage } from '@/contexts/StageContext';
import {
  DUB_AUDIO_EVENT,
  DUB_DUCK_VOLUME,
  DUB_FULL_VOLUME,
  DUB_MAX_BACKLOG_MS,
  DUB_TICK_MS,
  DubPlayer,
  setDubLanguage,
  setDubToken,
  useDubLanguage,
} from '@/lib/stage-dub';
import { readDubClip } from '@/lib/stage-room-messages';
import { stageCaptionChannel } from '@/lib/stage-captions';
import { leaseChannel } from '@/lib/realtime-channel-lease';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { translateCopy as _translateCopy } from '@/i18n/copy';

export interface DubQuote {
  pricePerMinuteDhb: number;
  minimumDhb: number;
  treasury: string;
  clonedVoice: boolean;
  /** The server takes a payment from the Tokens balance. */
  tokensReady?: boolean;
}

/** What the listener is asked to confirm once the stage ends. */
export interface DubBill {
  spaceId: string;
  minutes: number;
  owedDhb: number;
  /** The server takes a payment from the Tokens balance. */
  tokensReady?: boolean;
}

export interface StageDubbing {
  language: string | null;
  quote: DubQuote | null;
  starting: boolean;
  /** Minutes counted by the server so far this session. */
  minutes: number;
  /** Set when there is a tab waiting to be confirmed and paid. */
  bill: DubBill | null;
  settling: boolean;
  start: (language: string) => Promise<void>;
  stop: () => void;
  settle: () => Promise<void>;
  dismissBill: () => void;
}

interface DubAnswer<T> {
  data: T | null;
  error: string | null;
  code?: string;
  /** Tabs that block a start, with the stage or call each one belongs to. */
  unsettled?: Array<{ space_id: string }>;
}

async function callDub<T>(body: Record<string, unknown>, wallet: string | null): Promise<DubAnswer<T>> {
  try {
    const headers: Record<string, string> = {};
    if (wallet) {
      const dehubToken = await ensureFreshToken();
      if (!dehubToken) return { data: null, error: _translateCopy("copy.80c6e7caffee", { defaultValue: "Signed out" }) };
      headers['x-dehub-token'] = dehubToken;
      headers['x-wallet-address'] = wallet.toLowerCase();
    }
    const { data, error } = await supabase.functions.invoke('dub-session', { body, headers });
    // On a non-2xx supabase-js nulls `data` and leaves the body, where our own
    // code and numbers live, unread on `error.context`.
    const payload = (error ? await error.context?.json?.().catch(() => null) : data) as
      (T & { error?: string; code?: string; unsettled?: DubAnswer<T>['unsettled'] }) | null;
    if (payload?.error) return { data: null, error: payload.error, code: payload.code, unsettled: payload.unsettled };
    if (error) return { data: null, error: error.message ?? _translateCopy("copy.cfce761befa8", { defaultValue: "Request failed" }) };
    return { data: payload as T, error: null };
  } catch {
    return { data: null, error: _translateCopy("copy.cfce761befa8", { defaultValue: "Request failed" }) };
  }
}

export function useStageDubbing(
  spaceId: string | undefined | null,
  wallet: string | null,
  /** Lowers everyone else under a dubbed line. Defaults to the stage's room volume; a call passes its own. */
  setRoomVolumeOverride?: (volume: number) => void,
  /** The subtitle language on screen, null when none is or subtitles are hidden. */
  reading: string | null = null,
): StageDubbing {
  const { t: _copy } = _useCopy();
  const language = useDubLanguage();
  const stage = useOptionalStage();
  const setRoomVolume = setRoomVolumeOverride ?? stage?.setRoomVolume ?? (() => {});

  const [quote, setQuote] = useState<DubQuote | null>(null);
  const [starting, setStarting] = useState(false);
  const [settling, setSettling] = useState(false);
  const [minutes, setMinutes] = useState(0);
  const [bill, setBill] = useState<DubBill | null>(null);

  const playerRef = useRef<DubPlayer | null>(null);
  const tickTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const languageRef = useRef(language);
  languageRef.current = language;
  const minutesRef = useRef(0);
  minutesRef.current = minutes;
  const setRoomVolumeRef = useRef(setRoomVolume);
  setRoomVolumeRef.current = setRoomVolume;

  /** The price and whether this stage has the host's voice. Free, and takes no wallet. */
  useEffect(() => {
    if (!spaceId) { setQuote(null); return; }
    let cancelled = false;
    void (async () => {
      const { data } = await callDub<DubQuote>({ action: 'quote', spaceId }, null);
      if (!cancelled && data) setQuote(data);
    })();
    return () => { cancelled = true; };
  }, [spaceId]);

  /**
   * Ask the server what is owed and put that in front of the listener.
   *
   * The authority on the amount is the server's own count, not this hook's.
   * A tick whose response was lost still accrued a minute over there, so
   * billing `minutes × price` from here asks for less than is owed, the
   * transfer fails verification, and the DHB is gone with the tab still open.
   *
   * It is also how a stranded tab is recovered. The stage ending unmounts this
   * hook, so anything it held in state is gone; `bill` reads the tab back.
   */
  const raiseOpenTab = useCallback(
    async (forSpaceId?: string) => {
      const target = forSpaceId ?? spaceId;
      if (!target || !wallet) return false;

      const { data } = await callDub<{
        minutes: number;
        owedDhb: number;
        tokensReady?: boolean;
        settled: boolean;
      }>({ action: 'bill', spaceId: target }, wallet);

      if (!data || data.settled || data.minutes <= 0 || data.owedDhb <= 0) return false;
      setBill({
        spaceId: target,
        minutes: data.minutes,
        owedDhb: data.owedDhb,
        tokensReady: data.tokensReady,
      });
      return true;
    },
    [spaceId, wallet],
  );

  /**
   * Stop listening. Deliberately does NOT settle — the tab stays open so the
   * listener confirms it deliberately rather than being charged by the act of
   * closing a drawer.
   */
  const stop = useCallback(
    (raiseBill = true) => {
      if (tickTimerRef.current) { clearInterval(tickTimerRef.current); tickTimerRef.current = null; }
      playerRef.current?.stop();
      playerRef.current = null;
      setDubToken(null);
      setDubLanguage(null);
      try { setRoomVolumeRef.current(DUB_FULL_VOLUME); } catch { /* already left the stage */ }

      const used = minutesRef.current;
      if (raiseBill && used > 0 && spaceId && quote) {
        // Shown at once so the prompt does not lag the click, then corrected
        // from the server, which is the only party whose count is authoritative.
        setBill({
          spaceId,
          minutes: used,
          owedDhb: used * quote.pricePerMinuteDhb,
          tokensReady: quote.tokensReady,
        });
        void raiseOpenTab(spaceId);
      }
      setMinutes(0);
    },
    [spaceId, quote, raiseOpenTab],
  );

  const tick = useCallback(async () => {
    const lang = languageRef.current;
    const player = playerRef.current;
    if (!spaceId || !wallet || !lang || !player) return;

    const { data, error } = await callDub<{ token: string; minutes: number; owedDhb: number }>(
      { action: 'tick', spaceId, language: lang },
      wallet,
    );

    // Stopped while the server was answering.
    if (playerRef.current !== player) return;

    if (error || !data?.token) {
      stop();
      toast.warning(
        _copy("copy.6939708bb49a", { defaultValue: "Dubbing stopped." }),
        { description: _copy("copy.f52810806158", { defaultValue: "Subtitles are still on." }) },
      );
      return;
    }

    setDubToken(data.token);
    setMinutes(data.minutes);
  }, [spaceId, wallet, stop, _copy]);

  const start = useCallback(
    async (lang: string) => {
      if (!spaceId || !wallet || starting) return;
      setStarting(true);
      try {
        // Check the wallet can cover a reasonable session before starting one.
        // The real enforcement is that a tab cannot be closed unpaid — this is
        // here so nobody discovers they are short only after listening for
        // twenty minutes. A balance that can't be read stops nobody.
        const { getMyAppTokens } = await import('@/lib/api/dehub/app-tokens');
        const held = await getMyAppTokens().then(me => Number(me.balance), () => null);
        if (quote && held !== null && held < quote.minimumDhb) {
          const { TokensShortError, toastTokensShort } = await import('@/lib/riftn-pay');
          toastTokensShort(new TokensShortError(quote.minimumDhb, held));
          return;
        }

        const { data, error, code, unsettled } = await callDub<{ token: string; minutes?: number; pricePerMinuteDhb: number }>(
          { action: 'start', spaceId, language: lang },
          wallet,
        );

        if (error || !data?.token) {
          // The refusal names the open tab, so turn it into something the
          // listener can act on. That tab is never this stage's: it is usually
          // one that ended out from under them, so there is no way back to the
          // drawer that raised it.
          const blocking = code === 'UNSETTLED' ? unsettled?.[0]?.space_id : undefined;
          if (!blocking || !(await raiseOpenTab(blocking))) {
            toast.error(error ?? _translateCopy("copy.9e0d7a17c5fa", { defaultValue: "Could not start dubbing." }));
          }
          return;
        }

        setDubToken(data.token);
        setDubLanguage(lang);
        // Not always 0: starting again on a tab that is still open costs a minute.
        setMinutes(data.minutes ?? 0);

        playerRef.current?.stop();
        playerRef.current = new DubPlayer(
          (ducked) => {
            try { setRoomVolumeRef.current(ducked ? DUB_DUCK_VOLUME : DUB_FULL_VOLUME); } catch { /* not connected */ }
          },
          (backlogMs) => {
            if (backlogMs > DUB_MAX_BACKLOG_MS) {
              stop();
              toast.warning(_copy("copy.aa5d455f7d84", { defaultValue: "Dubbing fell too far behind and stopped." }), {
                description: _copy("copy.ea6aa03f0143", { defaultValue: "You are only charged for the minutes you heard." }),
              });
            }
          },
        );

        // The first minute is counted a minute in, not on start: a listener who
        // changes their mind in the first few seconds owes nothing.
        tickTimerRef.current = setInterval(() => { void tick(); }, DUB_TICK_MS);
      } finally {
        setStarting(false);
      }
    },
    [spaceId, wallet, starting, quote, stop, tick, raiseOpenTab, _copy],
  );

  /**
   * Speakers are told one language per listener, over the subtitle feed. Reading
   * another one, or hiding subtitles, leaves the paid voice silent while the
   * minutes run on, so either of them stops it.
   */
  useEffect(() => {
    if (!language || !playerRef.current || reading === language) return;
    stop();
    toast.info(_copy("copy.6939708bb49a", { defaultValue: "Dubbing stopped." }));
  }, [language, reading, stop, _copy]);

  const settle = useCallback(async () => {
    if (!bill || settling || !wallet) return;
    setSettling(true);
    try {
      // Pay exactly what the server counted. If the last minutes changed the
      // bill, show the new one and let them say yes to that instead.
      const { data: tab } = await callDub<{ minutes: number; owedDhb: number; tokensReady?: boolean; settled: boolean }>(
        { action: 'bill', spaceId: bill.spaceId }, wallet,
      );
      if (tab?.settled) {
        setBill(null);
        return;
      }
      // Never send Tokens for a bill the server can't find: it could not close it.
      if (!tab || tab.owedDhb <= 0) {
        toast.error(_translateCopy("copy.4225d535fe99", { defaultValue: "Payment failed." }));
        return;
      }
      if (tab.owedDhb !== bill.owedDhb) {
        setBill({ spaceId: bill.spaceId, minutes: tab.minutes, owedDhb: tab.owedDhb, tokensReady: tab.tokensReady });
        return;
      }

      // The payment is remembered until the server closes the tab, so pressing
      // Pay again after a lost answer confirms it rather than paying twice.
      const { payRiftn } = await import('@/lib/riftn-pay');
      const payment = await payRiftn({
        wallet, purpose: 'dub', item: bill.spaceId, amount: bill.owedDhb, ready: bill.tokensReady === true,
      });

      const { data, error } = await callDub<{ ok: boolean; minutes: number; paidDhb: number }>(
        { action: 'settle', spaceId: bill.spaceId, txHash: payment.txHash },
        wallet,
      );

      if (error || !data?.ok) {
        // The Tokens have left either way, so never tell them to pay again.
        toast.error(error ?? _translateCopy("copy.e56c8547b460", { defaultValue: "Payment sent but not confirmed yet." }), {
          description: i18n.t('dub.paymentLeftWallet'),
        });
        return;
      }

      payment.done();
      toast.success(
        data.paidDhb > 0
          ? i18n.t('dub.paidForMinutes', { amount: data.paidDhb, minutes: data.minutes })
          : _translateCopy("copy.30ecb796cc14", { defaultValue: "Dubbing session closed." }),
      );
      setBill(null);
    } catch (err) {
      const { toastTokensShort } = await import('@/lib/riftn-pay');
      if (!toastTokensShort(err)) toast.error(err instanceof Error ? err.message : _translateCopy("copy.4225d535fe99", { defaultValue: "Payment failed." }));
    } finally {
      setSettling(false);
    }
  }, [bill, settling, wallet]);

  /** Close the prompt without paying. The tab stays open and blocks the next session. */
  const dismissBill = useCallback(() => setBill(null), []);

  /**
   * A tab left open on this stage is put back in front of the listener when
   * they return to it.
   *
   * Without this the only way back to an unpaid tab was to be holding the
   * drawer that raised it, which the stage ending takes away. Wallet-gated, so
   * a signed-out visitor is asked nothing.
   */
  useEffect(() => {
    if (!spaceId || !wallet) return;
    let cancelled = false;
    void (async () => {
      const { data } = await callDub<{
        minutes: number;
        owedDhb: number;
        tokensReady?: boolean;
        settled: boolean;
      }>({ action: 'bill', spaceId }, wallet);
      if (cancelled || !data || data.settled || data.minutes <= 0 || data.owedDhb <= 0) return;
      setBill({
        spaceId,
        minutes: data.minutes,
        owedDhb: data.owedDhb,
        tokensReady: data.tokensReady,
      });
    })();
    return () => { cancelled = true; };
  }, [spaceId, wallet]);

  // ─── Receive and play ─────────────────────────────────────────────────────
  useEffect(() => {
    if (!spaceId || !language) return;

    // Leased: the caption publisher holds this same clip topic, so on a speaker
    // who is also dubbing both are on one object and either cleanup would close
    // it for the other.
    const lease = leaseChannel(`${stageCaptionChannel(spaceId)}:audio`, {
      listen: [{
        type: 'broadcast',
        filter: { event: DUB_AUDIO_EVENT },
        handler: ({ payload }) => {
          const clip = readDubClip(payload);
          if (!clip || clip.lang !== languageRef.current) return;
          playerRef.current?.enqueue(clip.id, clip.audio);
        },
      }],
    });

    return () => { lease.release(); };
  }, [spaceId, language]);

  // Unmounting stops the audio and the ticking. It cannot raise the bill: the
  // host ending the stage clears the current space, which unmounts the button
  // this hook lives in, so there is no longer anything on screen to show a
  // prompt in. The tab stays open on the server and is picked up again by
  // `raiseOpenTab` — on the next visit to this stage, or on the next attempt to
  // start dubbing anywhere, which the server refuses while a tab is open.
  //
  // The language is cleared alongside the token. Leaving it set was what put
  // "Stop dubbing" in the menu after a stage ended, with no player, no timer
  // and no entitlement behind it.
  useEffect(() => {
    return () => {
      if (tickTimerRef.current) clearInterval(tickTimerRef.current);
      playerRef.current?.stop();
      setDubToken(null);
      setDubLanguage(null);
      try { setRoomVolumeRef.current(DUB_FULL_VOLUME); } catch { /* already left the stage */ }
    };
  }, []);

  return {
    language,
    quote,
    starting,
    minutes,
    bill,
    settling,
    start,
    stop: () => stop(true),
    settle,
    dismissBill,
  };
}
