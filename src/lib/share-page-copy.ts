/**
 * English copy for riftn.com/share. en.json `sharePage` holds the same strings
 * for translation; these are the defaultValue so nothing shows a raw key.
 */
export const SHARE_PAGE_COPY = {
  title: 'Share to Riftn',
  metaTitle: 'Share to Riftn button for your website | Riftn',
  metaDescription: 'Add a free Share to Riftn button to any website. One tap sends your page to a Riftn chat, a group or a new post. Copy the code. No account or key needed.',
  share: 'Share',
  copied: 'Link copied',
  intro: 'Add this button to your website. One tap sends your page to a Riftn chat, a group or a new post.',
  button: 'Share to Riftn',
  tryIt: 'Tap it to try it',
  lookLabel: 'Button colour',
  dark: 'Dark',
  light: 'Light',
  codeTitle: 'Get the code',
  pageLabel: 'Page to share',
  pagePlaceholder: 'https://your-website.com',
  pageHint: 'Leave it empty to share whichever page the button is on.',
  pageWrong: 'Type a full web address, like https://your-website.com',
  messageLabel: 'Message (optional)',
  messagePlaceholder: 'Have a look at this',
  copyCode: 'Copy code',
  codeCopied: 'Code copied',
  copyFailed: "Couldn't copy. Select the code and copy it.",
  howTitle: 'How it works',
  how1: 'Paste the code where you want the button.',
  how2: 'A visitor taps it and picks a chat, a group or a new post.',
  how3: 'Your link waits in the message box. Nothing is sent until they press send.',
  linkTitle: 'Use your own button',
  linkIntro: 'Point any button or link at this address. On phones it opens the Riftn app if it is installed.',
  linkUrl: 'the page to share',
  linkText: 'a message to go with it',
  linkName: 'the name of the page',
  copyLink: 'Copy link',
} as const;

export type SharePageCopyKey = keyof typeof SHARE_PAGE_COPY;
