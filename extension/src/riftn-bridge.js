// Runs on riftn.com before the app boots.
(() => {
  const token = () => { try { return localStorage.getItem('dehub_token'); } catch { return null; } };
  let last = token();
  chrome.runtime.sendMessage({ type: 'session', token: last });
  // Signing in or out does not reload the page, so watch for the token changing.
  setInterval(() => {
    const now = token();
    if (now !== last) { last = now; chrome.runtime.sendMessage({ type: 'session', token: now }); }
  }, 3000);

  chrome.runtime.sendMessage({ type: 'takeDraft' }, (draft) => {
    if (!draft?.text) return;
    const write = () => localStorage.setItem('dehub.compose.draft', JSON.stringify({ text: draft.text, at: Date.now() }));
    if (token()) { write(); return; }
    // Signed out: hold the draft until sign-in, then reopen the page so the composer picks it up.
    const wait = setInterval(() => {
      if (!token()) return;
      clearInterval(wait);
      write();
      location.reload();
    }, 1500);
    setTimeout(() => clearInterval(wait), 10 * 60_000);
  });
})();
