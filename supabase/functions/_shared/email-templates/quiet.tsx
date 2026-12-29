/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import {
  Body,
  Button,
  Container,
  Head,
  Hr,
  Html,
  Img,
  Link,
  Preview,
  Section,
  Text,
} from 'npm:@react-email/components@0.0.22'

// The "Quiet" look for sign-in and account emails: no card, no picture, the
// code big and first. It is written for light mail and turns dark where the
// mail app says it is dark (Apple Mail, Outlook apps). Gmail ignores that and
// recolours light mail by itself, which is why the default logo is black with
// a thin white edge: the edge is invisible on white and keeps it readable on
// Gmail's dark page.

const ASSET_ROOT = 'https://riftn.com/email'
const LOGO = `${ASSET_ROOT}/riftn-wordmark-edge.png`
const LOGO_DARK = 'https://riftn.com/brand/riftn-wordmark-white.png'

// A mail app never lets a button copy by itself, so Copy opens a page that
// does it with one tap. The code rides after the #, which browsers never send
// to a server. The www host is on purpose: the Android app takes every
// riftn.com link, and it has no such page.
const COPY_PAGE = 'https://www.riftn.com/auth/copy-code'

export const copyCodeUrl = (code: string) => `${COPY_PAGE}#${encodeURIComponent(code)}`

const SANS = 'Manrope, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif'
const MONO = '"SFMono-Regular", Menlo, Consolas, "Roboto Mono", "Courier New", monospace'

const DARK = `
:root { color-scheme: light dark; supported-color-schemes: light dark; }
@media (prefers-color-scheme: dark) {
  .q-page { background-color: #121214 !important; }
  .q-ink { color: #ffffff !important; }
  .q-soft { color: #b4b4ba !important; }
  .q-line { border-top-color: #2c2c30 !important; }
  .q-main { background-color: #ffffff !important; color: #000000 !important; }
  .q-quiet { background-color: #232327 !important; color: #ffffff !important; }
  .q-light { display: none !important; }
  .q-dark { display: inline-block !important; max-height: none !important; }
}
`

interface ShellProps {
  preview: string
  children: React.ReactNode
  /** What to do if the person never asked for this. */
  footnote: string
}

export const QuietShell = ({ preview, children, footnote }: ShellProps) => (
  <Html lang="en" dir="ltr">
    <Head>
      <meta name="color-scheme" content="light dark" />
      <meta name="supported-color-schemes" content="light dark" />
      {/* iPhones turn six digits into a phone number link otherwise. */}
      <meta name="format-detection" content="telephone=no" />
      <style dangerouslySetInnerHTML={{ __html: DARK }} />
    </Head>
    <Preview>{preview}</Preview>
    <Body className="q-page" style={page}>
      <Container style={container}>
        <Link href="https://riftn.com">
          <Img className="q-light" src={LOGO} width="80" height="25" alt="Riftn" style={logo} />
          <Img className="q-dark" src={LOGO_DARK} width="78" height="23" alt="" style={hidden} />
        </Link>
        <Section style={inner}>{children}</Section>
        <Hr className="q-line" style={line} />
        <Text className="q-soft" style={small}>{footnote}</Text>
      </Container>
    </Body>
  </Html>
)

export const Title = ({ children }: { children: React.ReactNode }) => (
  <Text className="q-ink" style={title}>{children}</Text>
)

export const Lede = ({ children }: { children: React.ReactNode }) => (
  <Text className="q-soft" style={lede}>{children}</Text>
)

export const Fine = ({ children }: { children: React.ReactNode }) => (
  <Text className="q-soft" style={fine}>{children}</Text>
)

/** The code as plain text, easy to select by hand, with Copy right under it. */
export const Code = ({ value }: { value: string }) => (
  <Section>
    <Text dir="ltr" className="q-ink" style={code}>{value}</Text>
    <Button href={copyCodeUrl(value)} className="q-main" style={mainButton}>
      <Img className="q-light" src={`${ASSET_ROOT}/copy-light.png`} width="17" height="17" alt="" style={icon} />
      <Img className="q-dark" src={`${ASSET_ROOT}/copy-dark.png`} width="17" height="17" alt="" style={hiddenIcon} />
      Copy code
    </Button>
  </Section>
)

interface ActionProps {
  href: string
  children: React.ReactNode
  /** Set when the Copy button above is the main one. */
  quiet?: boolean
}

export const Action = ({ href, children, quiet = false }: ActionProps) => (
  <Section style={quiet ? { paddingTop: '10px' } : undefined}>
    <Button
      href={href}
      className={quiet ? 'q-quiet' : 'q-main'}
      style={quiet ? quietButton : mainButton}
    >
      {children}
    </Button>
  </Section>
)

const page = { backgroundColor: '#ffffff', margin: 0, padding: '32px 10px', fontFamily: SANS }
const container = { maxWidth: '440px', margin: '0 auto', padding: '0 12px' }
const logo = { display: 'inline-block', border: 0 }
const hidden = { display: 'none', maxHeight: 0, border: 0, msoHide: 'all' } as React.CSSProperties
const inner = { padding: '30px 0 0' }
const title = {
  fontFamily: SANS,
  fontSize: '28px',
  lineHeight: '1.2',
  fontWeight: 800,
  color: '#111114',
  margin: '0 0 8px',
}
const lede = {
  fontFamily: SANS,
  fontSize: '15px',
  lineHeight: '1.55',
  color: '#4c4c52',
  margin: '0 0 26px',
}
const code = {
  fontFamily: MONO,
  fontSize: '52px',
  lineHeight: '1',
  fontWeight: 700,
  letterSpacing: '0.12em',
  color: '#111114',
  margin: '0 0 28px',
  whiteSpace: 'nowrap' as const,
  userSelect: 'all' as const,
  WebkitUserSelect: 'all' as const,
}
const mainButton = {
  backgroundColor: '#111114',
  color: '#ffffff',
  fontFamily: SANS,
  fontSize: '15px',
  lineHeight: '20px',
  fontWeight: 700,
  borderRadius: '10px',
  padding: '14px 18px',
  textDecoration: 'none',
  display: 'block',
  textAlign: 'center' as const,
}
const quietButton = { ...mainButton, backgroundColor: '#f1f1f3', color: '#111114' }
const icon = { display: 'inline-block', border: 0, margin: '0 9px 0 0', verticalAlign: '-3px' }
const hiddenIcon = { ...hidden, margin: '0 9px 0 0', verticalAlign: '-3px' } as React.CSSProperties
const small = {
  fontFamily: SANS,
  fontSize: '13px',
  lineHeight: '1.55',
  color: '#4c4c52',
  margin: 0,
}
const fine = { ...small, margin: '16px 0 0' }
const line = { border: 'none', borderTop: '1px solid #e3e3e6', margin: '26px 0 16px' }
