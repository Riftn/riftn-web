/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import { Action, Code, Fine, Lede, QuietShell, Title } from './quiet.tsx'

interface MagicLinkEmailProps {
  siteName?: string
  siteUrl?: string
  confirmationUrl: string
  token?: string
}

export const MagicLinkEmail = ({ confirmationUrl, token }: MagicLinkEmailProps) => (
  <QuietShell
    preview={`Your Riftn login code${token ? `: ${token}` : ''}`}
    footnote="Didn't ask for this? Ignore this email. Your account stays secure."
  >
    <Title>Your login code</Title>
    <Lede>Type this code into Riftn to finish logging in.</Lede>
    {token ? <Code value={token} /> : null}
    <Action href={confirmationUrl} quiet={Boolean(token)}>Log in with one tap</Action>
    <Fine>The code expires shortly. The one tap login works once, in the browser that opens it.</Fine>
  </QuietShell>
)

export default MagicLinkEmail
