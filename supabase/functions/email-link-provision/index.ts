// Resolves (or creates) the Supabase identity behind an email address for
// email login linking.
//
// Called server-to-server by the NestJS backend during POST
// account/email-link/confirm, after the 6-digit code has already been
// verified in Mongo. Authenticated with the EMAIL_LINK_SERVICE_SECRET shared
// secret (x-email-link-secret header) — not a Supabase JWT, so verify_jwt is
// off in config.toml.
//
// Phone and Telegram signups already have an identity. A phoneSubject request
// may only replace its own placeholder mailbox, never create or transfer an ID.
//
// For wallet signups the backend owns all policy: exclusivity checks against Mongo accounts,
// what gets written to web3AuthMeta. This function answers one question —
// "which auth.users row does this email belong to?" — creating the row when
// nobody has it yet. The created user intentionally gets NO password, so it
// cannot sign in through any path except the Supabase-session exchange the
// backend performs with a real emailed code.
//
// createUser-first rather than listUsers-first: the happy path (fresh email)
// is one call. The 422 "already registered" fallback paginates listUsers by
// email match — capped, because an unbounded scan of auth.users on every
// confirm would be its own DoS.
import { createClient } from 'npm:@supabase/supabase-js@2'

const MAX_LOOKUP_PAGES = 20 // 20 pages × 50 = 1000 users scanned before giving up

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

/** Enough of an address to follow one sign-in through the logs, not enough to read it. */
function maskEmail(value: unknown): string {
  const [name, domain] = String(value ?? '').split('@');
  if (!name || !domain) return '(none)';
  return `${name.slice(0, 1)}***@${domain}`;
}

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

  let body: { email?: string; phoneSubject?: string; newEmail?: string }
  try {
    body = await req.json()
  } catch {
    return json(400, { error: 'Invalid JSON' })
  }

  const phoneLink = body?.phoneSubject !== undefined || body?.newEmail !== undefined
  const target = phoneLink ? body?.newEmail : body?.email
  const email = typeof target === 'string' ? target.trim().toLowerCase() : ''
  if (email.endsWith('.dehub.internal')) return json(400, { error: 'Invalid email' })
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json(400, { error: 'Invalid email' })
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  )

  if (phoneLink) {
    const subject = body.phoneSubject
    if (typeof subject !== 'string' || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(subject)) {
      return json(400, { error: 'Invalid subject' })
    }
    const { data, error } = await supabase.auth.admin.getUserById(subject)
    const user = data?.user
    if (error || !user || user.id !== subject) return json(503, { error: 'Identity unavailable' })
    const digits = user.phone?.replace(/^\+/, '')
    const hasPhone = !!digits && /^\d{7,15}$/.test(digits) && !!user.phone_confirmed_at
    // A Telegram sign-up is filed under a made-up mailbox too.
    const telegramId = /^tg(\d{1,20})@telegram\.dehub\.internal$/.exec(user.email ?? '')?.[1]
    // Recover from a lost response after the first successful write.
    if (user.email === email && user.email_confirmed_at) {
      return json(200, { userId: subject, phoneLinked: true })
    }
    if (!hasPhone && !telegramId) {
      return json(409, { error: 'Confirmed phone required' })
    }
    if ((!telegramId && user.email !== 'p' + digits + '@phone.dehub.internal') || user.new_email) {
      return json(409, { error: 'Email already set' })
    }
    if (telegramId) {
      // The made-up mailbox is how Telegram finds this person. Write the link
      // that replaces it first, or their next Telegram login opens an empty
      // new account. The username is only a label, so it can stay empty.
      const { error: linkError } = await supabase.from('login_telegram_links')
        .upsert({ telegram_id: telegramId, user_id: subject, username: user.user_metadata?.telegram_username ?? null }, { onConflict: 'telegram_id' })
      if (linkError) return json(503, { error: 'Could not attach email' })
    }
    const updated = await supabase.auth.admin.updateUserById(subject, { email, email_confirm: true })
    if (updated.error) {
      const taken = updated.error.code === 'email_exists' || updated.error.code === 'user_already_exists'
      return json(taken ? 409 : 503, { error: 'Could not attach email' })
    }
    const linked = updated.data?.user
    if (linked?.id !== subject || linked.email !== email || !linked.email_confirmed_at) {
      return json(503, { error: 'Email confirmation incomplete' })
    }
    return json(200, { userId: subject, phoneLinked: true })
  }

  const created = await supabase.auth.admin.createUser({
    email,
    email_confirm: true,
  })

  if (!created.error && created.data?.user) {
    console.log('email-link-provision: created identity', { email: maskEmail(email) })
    return json(200, { userId: created.data.user.id, existed: false })
  }

  // Anything other than "email taken" is a real failure — don't fall through.
  if (!/already|registered|exists/i.test(created.error?.message || '')) {
    console.error('email-link-provision: createUser failed', {
      message: created.error?.message,
      status: created.error?.status,
      email: maskEmail(email),
    })
    return json(502, { error: 'Provisioning failed' })
  }

  // Identity exists — find it. listUsers paginates newest-first; a genuinely
  // old account may sit deep, hence the page cap and the eventual failure.
  let foundId: string | null = null
  for (let page = 1; page <= MAX_LOOKUP_PAGES && !foundId; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({
      page,
      perPage: 50,
    })
    if (error) {
      console.error('email-link-provision: listUsers failed', { message: error.message, page })
      return json(502, { error: 'Provisioning failed' })
    }
    const users = data?.users ?? []
    const match = users.find((u) => (u.email || '').toLowerCase() === email)
    if (match) foundId = match.id
    if (users.length < 50) break
  }

  if (!foundId) {
    console.error('email-link-provision: identity claimed but not found', { email: maskEmail(email) })
    return json(502, { error: 'Provisioning failed' })
  }

  console.log('email-link-provision: resolved existing identity', { email: maskEmail(email) })
  return json(200, { userId: foundId, existed: true })
})
