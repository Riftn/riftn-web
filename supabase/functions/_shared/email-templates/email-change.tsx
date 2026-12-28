/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import { Action, Lede, QuietShell, Title } from './quiet.tsx'

interface EmailChangeEmailProps {
  siteName: string
  // oldEmail is the user's current address (HookData.OldEmail). For the
  // NEW-recipient half of a secure email_change fanout, `email` equals the
  // recipient (NEW), so the "from" line must render oldEmail to read
  // "from OLD to NEW" instead of "from NEW to NEW".
  oldEmail: string
  email: string
  newEmail: string
  confirmationUrl: string
}

export const EmailChangeEmail = ({
  siteName,
  oldEmail,
  newEmail,
  confirmationUrl,
}: EmailChangeEmailProps) => (
  <QuietShell
    preview={`Confirm your email change for ${siteName}`}
    footnote="Didn't ask for this change? Secure your account right away."
  >
    <Title>Confirm your new email</Title>
    <Lede>
      You asked to change your {siteName} email from <strong>{oldEmail}</strong> to{' '}
      <strong>{newEmail}</strong>.
    </Lede>
    <Action href={confirmationUrl}>Confirm email change</Action>
  </QuietShell>
)

export default EmailChangeEmail
