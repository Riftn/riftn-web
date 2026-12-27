(() => {
  const key = location.hash.slice(1);
  // Apps from before the light look send no theme and stay dark.
  const theme = new URLSearchParams(location.search).get('theme') === 'light' ? 'light' : 'dark';
  const LOGS = 'https://aigxuutjaqsywioxjefr.supabase.co/functions/v1/client-logs';
  let sent = false;
  let errors = 0;
  let widget = null;
  let stall = 0;
  const STALL_MS = 40000;

  // The check runs inside the app's WebView and the web login's iframe, where
  // nothing else can see why it failed, so every failure is reported here.
  function log(level, message, extra) {
    try {
      fetch(LOGS, {
        method: 'POST',
        keepalive: true,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ logs: [{
          level,
          component: 'PhoneCheck',
          message,
          metadata: Object.assign({
            app: !!window.ReactNativeWebView,
            ua: navigator.userAgent.slice(0, 200),
            client_time: new Date().toISOString(),
          }, extra || {}),
        }] }),
      }).catch(() => {});
    } catch (_) { /* logging must never break the check */ }
  }

  function reply(token) {
    if (sent) return;
    sent = true;
    clearTimeout(stall);
    const data = { type: 'riftn-phone-check', token };
    if (window.ReactNativeWebView) {
      window.ReactNativeWebView.postMessage(JSON.stringify(data));
    } else if (parent !== window) {
      parent.postMessage(data, location.origin);
    }
  }

  // "Verifying..." normally takes a few seconds. If it never ends, say so and
  // let the person try again or pick another way in.
  function watchStall() {
    clearTimeout(stall);
    stall = setTimeout(() => {
      if (sent) return;
      log('warn', 'phone check: stuck on verifying', { errors });
      reply('');
    }, STALL_MS);
  }

  window.renderCheck = () => {
    if (!/^[\w-]{10,100}$/.test(key)) {
      log('warn', 'phone check: bad site key');
      return reply('');
    }
    watchStall();
    widget = window.turnstile.render('#check', {
      sitekey: key,
      action: 'phone_login',
      theme,
      size: 'flexible',
      'refresh-expired': 'auto',
      'refresh-timeout': 'auto',
      // Waiting for the person to tick the box is not a stall.
      'before-interactive-callback': () => clearTimeout(stall),
      'after-interactive-callback': watchStall,
      callback: (token) => {
        if (errors) log('info', 'phone check: passed after retries', { errors });
        reply(token);
      },
      // A first error is common in phone WebViews and clears on a retry, so
      // only give up after a few in a row.
      'error-callback': (code) => {
        errors += 1;
        log('warn', 'phone check: turnstile error', { code: String(code), errors });
        if (errors >= 4) reply('');
        else setTimeout(() => { try { window.turnstile.reset(widget); } catch (_) { reply(''); } }, 1200);
        return true;
      },
      'unsupported-callback': () => {
        log('warn', 'phone check: browser unsupported');
        reply('');
      },
      'timeout-callback': () => log('info', 'phone check: challenge timed out, refreshing'),
    });
  };

  setTimeout(() => {
    if (!window.turnstile) {
      log('warn', 'phone check: verification script did not load');
      reply('');
    }
  }, 20000);
})();
