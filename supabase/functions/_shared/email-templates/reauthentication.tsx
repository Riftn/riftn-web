/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import { Code, Fine, Lede, QuietShell, Title } from './quiet.tsx'

interface ReauthenticationEmailProps {
  token: string
}

export const ReauthenticationEmail = ({ token }: ReauthenticationEmailProps) => (
  <QuietShell
    preview="Your Riftn verification code"
    footnote="Didn't ask for this? Ignore this email."
  >
    <Title>Your verification code</Title>
    <Lede>Type this code into Riftn to confirm it's you.</Lede>
    <Code value={token} />
    <Fine>The code expires shortly.</Fine>
  </QuietShell>
)

export default ReauthenticationEmail
