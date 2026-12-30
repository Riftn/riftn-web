/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import { Code, Fine, Lede, QuietShell, Title } from './quiet.tsx'

interface EmailLinkCodeEmailProps {
  code: string
  /** Asked for on the login screen, in place of a text that never came. */
  signIn?: boolean
}

// Sent when a wallet-login account attaches an email address it wants to sign
// in with later. The code is the only thing that matters here, so there is no
// login link, just the Copy button.
export const EmailLinkCodeEmail = ({ code, signIn = false }: EmailLinkCodeEmailProps) => (
  <QuietShell
    preview="Your Riftn sign-in code"
    footnote="Didn't ask for this? Ignore this email. Nothing changes on your account until the code is entered."
  >
    <Title>{signIn ? 'Your sign-in code' : 'Link your email to Riftn'}</Title>
    <Lede>{signIn
      ? 'Type this code on the screen asking for the one we texted you.'
      : 'Type this code into Riftn to link this email to your Riftn account. After that you can sign in with a code sent here.'}</Lede>
    <Code value={code} />
    <Fine>The code expires in 10 minutes.</Fine>
  </QuietShell>
)

export default EmailLinkCodeEmail
