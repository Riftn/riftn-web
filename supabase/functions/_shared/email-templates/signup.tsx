/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import { Action, Code, Fine, Lede, QuietShell, Title } from './quiet.tsx'

interface SignupEmailProps {
  siteName?: string
  siteUrl?: string
  recipient?: string
  confirmationUrl: string
  token?: string
}

export const SignupEmail = ({ recipient, confirmationUrl, token }: SignupEmailProps) => (
  <QuietShell
    preview={`Your Riftn sign-up code${token ? `: ${token}` : ''}`}
    footnote="Didn't ask for this? Ignore this email and no account is made."
  >
    <Title>Welcome to Riftn</Title>
    <Lede>
      Type this code into Riftn to finish creating your account
      {recipient ? ` for ${recipient}` : ''}.
    </Lede>
    {token ? <Code value={token} /> : null}
    <Action href={confirmationUrl} quiet={Boolean(token)}>Sign up with one tap</Action>
    <Fine>The code expires shortly. The one tap sign up works once, in the browser that opens it.</Fine>
  </QuietShell>
)

export default SignupEmail
