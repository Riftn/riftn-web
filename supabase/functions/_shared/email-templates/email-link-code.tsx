/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import { BroadcastShell, Code, Lede, Title } from './broadcast.tsx'

interface EmailLinkCodeEmailProps {
  code: string
  /** Asked for on the login screen, in place of a text that never came. */
  signIn?: boolean
}

// Sent when a wallet-login account attaches an email address it wants to sign
// in with later. The code is the only thing that matters here — no link, so
// nothing to click and nothing to misroute into spam filters.
export const EmailLinkCodeEmail = ({ code, signIn = false }: EmailLinkCodeEmailProps) => (
  <BroadcastShell
    preview="Your Riftn sign-in code"
    footnote="Didn't ask for this? Ignore this email. Nothing changes on your account until the code is entered."
  >
    <Title>{signIn ? 'Your sign-in code' : 'Link your email to Riftn'}</Title>
    <Lede>{signIn
      ? 'Enter this code on the screen asking for the one we texted you.'
      : 'Enter this code to link this email to your Riftn account. After that you can sign in with a code sent here.'}</Lede>
    <Code value={code} expiry="Expires in 10 minutes." />
  </BroadcastShell>
)

export default EmailLinkCodeEmail
