// Mails friend invites from the Affiliate page through the managed email API.
//
// Called server-to-server by the NestJS backend (POST affiliate/invites) once
// it has decided who may be mailed: the 50-a-day cap, the 30-day re-invite
// rule and the "already has an account" check all live there, in Mongo. This
// function is the delivery leg plus one thing only Supabase can do: it looks
// up the sender's own affiliate code, so the link in the email is always
// theirs and never one a client chose.
//
// Authenticated with the EMAIL_LINK_SERVICE_SECRET shared secret
// (x-email-link-secret header), like email-link-send and
// notification-email-send. Not a Supabase JWT, so verify_jwt is off in
// config.toml. `{ ping: true }` answers without sending, so the backend can
// tell whether this function is deployed yet.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { sendTemplateEmail } from '../_shared/transactional-email-templates/send-email.ts'

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const MAX_RECIPIENTS = 50
const CONCURRENCY = 5
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const LANGS = new Set(['en', 'es', 'fr', 'nl', 'tr', 'ar'])

type Recipient = { email: string; id: string }
type Outcome = { email: string; status: 'sent' | 'suppressed' | 'failed' }

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return json(405, { error: 'Method not allowed' })
  }

  const secret = Deno.env.get('EMAIL_LINK_SERVICE_SECRET')
  if (!secret) {
    console.error('EMAIL_LINK_SERVICE_SECRET not configured')
    return json(500, { error: 'Not configured' })
  }
  if (req.headers.get('x-email-link-secret') !== secret) {
    return json(401, { error: 'Unauthorized' })
  }

  let payload: {
    ping?: boolean
    senderAddress?: string
    senderName?: string
    lang?: string
    recipients?: Array<{ email?: unknown; id?: unknown }>
  }
  try {
    payload = await req.json()
  } catch {
    return json(400, { error: 'Invalid JSON' })
  }

  if (payload.ping === true) {
    return json(200, { ok: true })
  }

  const sender = (payload.senderAddress || '').trim().toLowerCase()
  if (!/^0x[0-9a-f]{40}$/.test(sender)) {
    return json(400, { error: 'Invalid sender' })
  }
  const senderName = typeof payload.senderName === 'string'
    ? payload.senderName.replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, 40)
    : ''
  const lang = LANGS.has(String(payload.lang)) ? String(payload.lang) : 'en'

  const recipients: Recipient[] = []
  const seen = new Set<string>()
  for (const r of Array.isArray(payload.recipients) ? payload.recipients : []) {
    const email = typeof r?.email === 'string' ? r.email.trim().toLowerCase() : ''
    const id = typeof r?.id === 'string' ? r.id.trim().slice(0, 64) : ''
    if (!EMAIL_RE.test(email) || !id || seen.has(email)) continue
    seen.add(email)
    recipients.push({ email, id })
  }
  if (recipients.length === 0) {
    return json(400, { error: 'No recipients' })
  }
  if (recipients.length > MAX_RECIPIENTS) {
    return json(400, { error: 'Too many recipients' })
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  )

  // The sender's own active code, oldest first — the same row the Affiliate
  // page shows as "Your invite link".
  const { data: codes, error: codeError } = await supabase
    .from('affiliate_codes')
    .select('code')
    .ilike('owner_address', sender)
    .eq('active', true)
    .order('created_at', { ascending: true })
    .limit(1)
  if (codeError) {
    console.error('affiliate code lookup failed', { message: codeError.message })
    return json(500, { error: 'Lookup failed' })
  }
  const code = String(codes?.[0]?.code ?? '').trim().toUpperCase()
  if (!/^[A-Z0-9_-]{3,40}$/.test(code)) {
    return json(409, { error: 'no_code' })
  }
  // `sub` tags the referral, so joins from email invites are told apart on
  // the Affiliate page's list.
  const inviteUrl = `https://riftn.com/r/${encodeURIComponent(code)}?sub=email-invite`

  async function log(to: string, status: string, errorMessage?: string) {
    const { error } = await supabase.from('email_send_log').insert({
      template_name: 'affiliate_invite',
      recipient_email: to,
      status,
      error_message: errorMessage ?? null,
    })
    if (error) console.error('email_send_log write failed', { code: error.code, message: error.message })
  }

  async function sendOne(r: Recipient): Promise<Outcome> {
    try {
      const result = await sendTemplateEmail('affiliate-invite', r.email, {
        templateData: { senderName, inviteUrl, lang },
        // The backend's row id: a retried request never mails twice.
        idempotencyKey: `affiliate-invite-${r.id}`,
      })
      if (!result.sent) {
        await log(r.email, 'suppressed')
        return { email: r.email, status: 'suppressed' }
      }
      await log(r.email, 'sent')
      return { email: r.email, status: 'sent' }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to send email'
      console.error('Failed to send affiliate invite', { message })
      await log(r.email, 'failed', message)
      return { email: r.email, status: 'failed' }
    }
  }

  const results: Outcome[] = []
  for (let i = 0; i < recipients.length; i += CONCURRENCY) {
    results.push(...(await Promise.all(recipients.slice(i, i + CONCURRENCY).map(sendOne))))
  }

  console.log('Affiliate invites sent', {
    sent: results.filter((r) => r.status === 'sent').length,
    total: results.length,
  })
  return json(200, { success: true, results })
})
