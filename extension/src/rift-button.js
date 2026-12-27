// Adds a "Rift it" button to posts on X, YouTube and Reddit.
(() => {
  const label = chrome.i18n.getMessage('riftIt');
  const tip = chrome.i18n.getMessage('shareToRiftn');
  const icon = chrome.runtime.getURL('icons/icon-32.png');
  const host = location.hostname;

  function button(cls, getPost) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `riftn-btn ${cls}`;
    b.title = tip;
    b.setAttribute('aria-label', tip);
    const img = document.createElement('img');
    img.src = icon; img.alt = '';
    b.append(img, document.createTextNode(label));
    b.addEventListener('click', (e) => {
      e.preventDefault(); e.stopPropagation();
      const post = getPost();
      if (post) chrome.runtime.sendMessage({ type: 'rift', ...post });
    });
    return b;
  }
  const abs = (href) => { try { return new URL(href, location.href).href.split('?')[0]; } catch { return ''; } };
  const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();

  function scanX() {
    for (const art of document.querySelectorAll('article[data-testid="tweet"]:not([data-riftn])')) {
      const bar = art.querySelector('[role="group"]');
      if (!bar) continue;
      art.dataset.riftn = '1';
      bar.append(button('riftn-inline', () => {
        const link = art.querySelector('a[href*="/status/"] time')?.closest('a');
        const text = clean(art.querySelector('[data-testid="tweetText"]')?.innerText);
        return { text, url: abs(link?.getAttribute('href') || location.href) };
      }));
    }
  }

  function scanReddit() {
    for (const post of document.querySelectorAll('shreddit-post:not([data-riftn])')) {
      post.dataset.riftn = '1';
      const b = button('riftn-inline', () => ({
        text: clean(post.getAttribute('post-title')),
        url: abs(post.getAttribute('permalink') || location.href),
      }));
      b.slot = 'credit-bar';
      (post.querySelector('[slot="credit-bar"]') || post).append(b);
    }
  }

  let floating;
  function scanYouTube() {
    const onVideo = location.pathname === '/watch' || location.pathname.startsWith('/shorts/');
    if (!onVideo) { floating?.remove(); floating = null; return; }
    if (floating?.isConnected) return;
    floating = button('riftn-float', () => {
      const title = clean(document.querySelector('h1.ytd-watch-metadata, #title h1')?.textContent) || document.title.replace(/ - YouTube$/, '');
      const id = new URLSearchParams(location.search).get('v');
      return { text: title, url: id ? `https://www.youtube.com/watch?v=${id}` : location.href };
    });
    document.body.append(floating);
  }

  const scan = host.includes('youtube') ? scanYouTube : host.includes('reddit') ? scanReddit : scanX;
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; scan(); });
  }).observe(document.documentElement, { childList: true, subtree: true });
  scan();
})();
