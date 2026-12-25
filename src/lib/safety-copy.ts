import { useTranslation } from 'react-i18next';

/** Words for the link, file and report sheets. en.json `safety` holds the same strings. */
export const SAFETY_COPY = {
  leaveTitle: "You're leaving Riftn",
  leaveBody: 'Somebody posted this link. Check the address is the one you expect.',
  dangerTitle: "Don't open this site",
  dangerReported: 'People reported this link and it is being checked.',
  dangerListed: 'This site is on a list of known scams. It may try to take your account or your money.',
  dangerGoogle: 'Google lists this site as dangerous. It may try to take your account or your money.',
  googleNotice: 'Advisory provided by Google',
  programTitle: 'This link is blocked',
  programBody: 'It installs an app from outside the official stores. Get apps from Google Play, the App Store or the Microsoft Store.',
  checkingSite: 'Checking this site…',
  siteNotListed: 'Not on any list of dangerous sites',
  siteUnknown: "We couldn't check this site",
  shortNote: 'This is a short link. It hides where it really goes.',
  lookalikeNote: 'This address uses letters that can copy a known name.',
  signInNote: 'This address hides the real site behind another name.',
  downloadNote: 'This link saves a file to your device.',
  openSite: 'Open site',
  goBack: 'Go back',
  alwaysOpen: 'Always open {{site}}',
  fileTitle: 'Save this file?',
  fileBody: 'Only open files from people you trust.',
  fileBlocked: 'This file is blocked',
  fileWhy: 'Why?',
  blockedVirus: 'We found a virus in it.',
  blockedProgram: "It is an app or a program. Riftn doesn't pass those on.",
  blockedReported: 'People reported it and it is being checked.',
  fileChecking: 'Checking for viruses…',
  fileStillChecking: 'Still checking for viruses. Try again in a minute.',
  fileClean: 'No virus found',
  fileUnknown: "We couldn't check this file for viruses",
  fileTooBig: 'This file is too big to check for viruses',
  fileSealed: "This chat is private, so Riftn can't look inside the file",
  careProgram: "There is a program inside. Don't open it unless you know what it is.",
  careLocked: 'It is locked with a password, so nobody could look inside. Scams often do this.',
  careSuspicious: 'Something in it looks unusual. Be careful with it.',
  careGeneral: 'This kind of file can carry a program.',
  saveFile: 'Save file',
  report: 'Report',
  reportTitle: 'Report {{name}}',
  reportBody: 'The team looks at every report. A few reports hide it straight away.',
  reportSend: 'Send report',
  reportHidden: 'Thanks. It is hidden while we check.',
  reportSent: 'Thanks. We will check it.',
  reportAlready: 'You already reported this.',
  reportFailed: "That didn't send. Try again.",
  reasonMalware: 'Virus or malware',
  reasonScam: 'Scam or fake site',
  reasonChild: 'Child abuse',
  reasonIllegal: 'Illegal content',
  reasonSexual: 'Sexual content',
  reasonCopyright: 'Copyright',
  reasonSpam: 'Spam',
  reasonOther: 'Something else',
  tellUsMore: 'Tell us more (optional)',
} as const;

export type SafetyCopyKey = keyof typeof SAFETY_COPY;

export function useSafetyCopy() {
  const { t } = useTranslation();
  return (key: SafetyCopyKey, opts?: Record<string, unknown>) =>
    t(`safety.${key}`, { defaultValue: SAFETY_COPY[key], ...opts }) as string;
}
