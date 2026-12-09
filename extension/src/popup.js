import { RIFTN } from './shared.js';

const t = (k, s) => chrome.i18n.getMessage(k, s);
const status = document.getElementById('status');
document.getElementById('rift').textContent = t('riftThisPage');
document.getElementById('open').textContent = t('openRiftn');

chrome.runtime.sendMessage({ type: 'unread' }, (r) => {
  status.textContent = r?.signedIn ? t('unread', [String(r.total)]) : t('signIn');
});

document.getElementById('rift').addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.url?.startsWith('http')) return;
  chrome.runtime.sendMessage({ type: 'rift', text: tab.title || '', url: tab.url });
  window.close();
});
document.getElementById('open').addEventListener('click', () => {
  chrome.tabs.create({ url: `${RIFTN}notifications` });
  window.close();
});
