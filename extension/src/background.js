import { RIFTN, API, buildDraft } from './shared.js';

const MENU_ID = 'riftn-share';

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: MENU_ID,
    title: chrome.i18n.getMessage('shareToRiftn'),
    contexts: ['selection', 'link', 'image', 'video', 'page'],
  });
  chrome.alarms.create('unread', { periodInMinutes: 5 });
  refreshUnread();
});
chrome.runtime.onStartup.addListener(refreshUnread);
chrome.alarms.onAlarm.addListener((a) => { if (a.name === 'unread') refreshUnread(); });

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== MENU_ID) return;
  const url = info.linkUrl || info.srcUrl || info.pageUrl || tab?.url || '';
  const text = info.selectionText ? `“${info.selectionText}”` : (info.linkUrl || info.srcUrl ? '' : tab?.title || '');
  openComposer(buildDraft({ text, url }));
});

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg?.type === 'rift') { openComposer(buildDraft(msg)); return; }
  if (msg?.type === 'session') {
    chrome.storage.local.set({ token: msg.token || null }).then(refreshUnread);
    return;
  }
  if (msg?.type === 'takeDraft') {
    chrome.storage.local.get('draft').then(({ draft }) => {
      chrome.storage.local.remove('draft');
      reply(draft && Date.now() - draft.at < 10 * 60_000 ? draft : null);
    });
    return true;
  }
  if (msg?.type === 'unread') { refreshUnread().then(reply); return true; }
});

/** Park the draft, then open riftn.com: its bridge hands the draft to the page. */
export async function openComposer(text) {
  await chrome.storage.local.set({ draft: { text, at: Date.now() } });
  await chrome.tabs.create({ url: RIFTN });
}

async function refreshUnread() {
  const { token } = await chrome.storage.local.get('token');
  if (!token) { await chrome.action.setBadgeText({ text: '' }); return { signedIn: false, total: 0 }; }
  try {
    const res = await fetch(`${API}/api/notification/unread-count`, { headers: { Authorization: `Bearer ${token}` } });
    if (res.status === 401) { await chrome.storage.local.set({ token: null }); await chrome.action.setBadgeText({ text: '' }); return { signedIn: false, total: 0 }; }
    const total = Number((await res.json())?.total) || 0;
    await chrome.action.setBadgeBackgroundColor({ color: '#111111' });
    await chrome.action.setBadgeText({ text: total ? (total > 99 ? '99+' : String(total)) : '' });
    return { signedIn: true, total };
  } catch {
    return { signedIn: true, total: 0 };
  }
}
