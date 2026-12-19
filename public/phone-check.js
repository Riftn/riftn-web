(() => {
  const key = location.hash.slice(1);
  function reply(token) {
    const data = { type: 'riftn-phone-check', token };
    if (window.ReactNativeWebView) {
      window.ReactNativeWebView.postMessage(JSON.stringify(data));
    } else if (parent !== window) {
      parent.postMessage(data, location.origin);
    }
  }
  window.renderCheck = () => {
    if (!/^[\w-]{10,100}$/.test(key)) return reply('');
    window.turnstile.render('#check', {
      sitekey: key,
      action: 'phone_login',
      theme: 'dark',
      size: 'flexible',
      callback: reply,
      'error-callback': () => reply(''),
      'expired-callback': () => reply(''),
    });
  };
})();
