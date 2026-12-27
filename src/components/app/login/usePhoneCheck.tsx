import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';

export type PhoneProof = { deviceId: string; turnstileToken: string };

export function usePhoneCheck(enabled: boolean) {
  const [key, setKey] = useState('');
  const frame = useRef<HTMLIFrameElement>(null);
  const pending = useRef<((token: string) => void) | null>(null);
  const finish = useCallback((token: string) => {
    const resolve = pending.current;
    pending.current = null;
    setKey('');
    resolve?.(token);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    function receive(event: MessageEvent) {
      if (!frame.current || event.source !== frame.current.contentWindow ||
          event.origin !== location.origin || event.data?.type !== 'riftn-phone-check') return;
      finish(typeof event.data.token === 'string' ? event.data.token : '');
    }
    window.addEventListener('message', receive);
    return () => {
      window.removeEventListener('message', receive);
      finish('');
    };
  }, [enabled, finish]);

  async function check(): Promise<PhoneProof> {
    if (pending.current || !enabled) throw new Error('Verification unavailable');
    const storageKey = 'riftn.phone.installation';
    const deviceId = localStorage.getItem(storageKey) || crypto.randomUUID();
    localStorage.setItem(storageKey, deviceId);
    const turnstileToken = await new Promise<string>(resolve => {
      const timer = window.setTimeout(() => finish(''), 90000);
      const done = (token: string) => { window.clearTimeout(timer); resolve(token); };
      pending.current = done;
      void supabase.functions.invoke('request-phone-otp', { body: { action: 'challenge' } })
        .then(({ data, error }) => {
          if (pending.current !== done) return;
          if (error || !/^[\w-]{10,100}$/.test(data?.siteKey ?? '')) finish('');
          else setKey(data.siteKey);
        }).catch(() => { if (pending.current === done) finish(''); });
    });
    if (!turnstileToken) throw new Error('Verification unavailable');
    return { deviceId, turnstileToken };
  }
  const root = document.documentElement.dataset;
  const theme = root.theme === 'light' || root.systemTone === 'light' ? 'light' : 'dark';
  // The browser paints a frame white when its page and its frame disagree on light or dark.
  return { check, widget: key ? (
    <iframe ref={frame} src={`/phone-check.html?theme=${theme}#${key}`} title="Security check"
      className="block w-full h-[65px] border-0" style={{ colorScheme: 'light' }} referrerPolicy="no-referrer" onError={() => finish('')} />
  ) : null };
}
