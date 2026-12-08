import { initConsolidator } from './consolidator.js';

// Relayboard — the dashboard behind dehub.io/bots.
//
// Two modes, one page. With no Riftn session in localStorage it is the demo it
// has always been: sample subscribers, campaigns in localStorage, sends
// simulated in the browser. With a session it talks to the telegram-broadcast
// edge function, which owns the bot token, the subscriber list and the actual
// sending. Nothing secret ever reaches this file.

const byId = (id) => document.getElementById(id)
const reviewer = byId('review')
const form = byId('compose')
const body = byId('body')
const sendTime = byId('run-at')
const schedule = byId('schedule')

const API_ORIGIN = 'https://api.dehub.io'
const API_URL = API_ORIGIN + '/api/telegram-broadcast'
const TOKEN_KEY = 'dehub_token'
const REFRESH_KEY = 'dehub_refresh_token'
const EXPIRES_KEY = 'dehub_token_expires_at'
const REFRESH_LOCK = 'dehub-refresh-token'
const UNSUBSCRIBE = '\n\nSend /stop to unsubscribe.'

const statuses = {
  pending: 'queued', sending: 'sending', sent: 'delivered', skipped: 'skipped',
  blocked: 'blocked', failed: 'failed', unknown: 'unconfirmed', cancelled: 'cancelled'
}
const number = new Intl.NumberFormat()
const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const formatDate = (epoch) => (epoch ? date.format(epoch * 1000) : '—')

let state
let mode = 'demo'
let draft
let timer
let refreshing = false
let lastError = ''

// ─── Demo mode ──────────────────────────────────────────────────────────────

const storageKey = 'dehub-relayboard-demo-v1'
const maxMessage = 4096 - UNSUBSCRIBE.length
const startedAt = Math.floor(Date.now() / 1000)
const demoSubscribers = [
  { name: 'Alex Morgan', state: 'active', reachable: true, changed: startedAt },
  { name: 'Sam Rivera', state: 'active', reachable: true, changed: startedAt },
  { name: 'Jamie Chen', state: 'active', reachable: true, changed: startedAt },
  { name: 'Taylor Brooks', state: 'stopped', reachable: false, changed: startedAt },
]
let memoryCampaigns = null

function loadCampaigns() {
  if (memoryCampaigns !== null) return memoryCampaigns
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || '[]')
    return Array.isArray(saved) && saved.every((item) => item?.counts) ? saved : []
  } catch {
    return []
  }
}

function saveCampaigns(campaigns) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(campaigns))
    memoryCampaigns = null
  } catch {
    memoryCampaigns = campaigns
  }
}

function demoState() {
  const campaigns = loadCampaigns()
  const now = Math.floor(Date.now() / 1000)
  let changed = false
  let sentCount = 0
  let pendingCount = 0
  for (const campaign of campaigns) {
    if (campaign.counts.pending && campaign.run_at <= now) {
      campaign.counts = { sent: campaign.counts.pending }
      changed = true
    }
    sentCount += campaign.counts.sent || 0
    pendingCount += Number(Boolean(campaign.counts.pending))
  }
  if (changed) saveCampaigns(campaigns)
  return {
    subscribers: demoSubscribers,
    totals: { active: 3, stopped: 1, reachable: 3, captured: 0, blocked: 0 },
    campaigns, sentCount, pendingCount, groups: [],
    demo: true, connected: false, owner: true,
    bot: 'broadcast_demo_bot', health: 'Demo mode', maxMessage,
  }
}

function queueDemoBroadcast(payload) {
  const campaigns = loadCampaigns()
  if (campaigns.some((item) => item.id === payload.request_id)) return
  const now = Math.floor(Date.now() / 1000)
  if (payload.run_at && (payload.run_at <= now || payload.run_at > now + 366 * 86400)) {
    throw new Error('Choose a future time within the next year.')
  }
  campaigns.unshift({
    id: payload.request_id, title: payload.title, run_at: payload.run_at || now,
    counts: { pending: 3 },
  })
  saveCampaigns(campaigns)
}

function cancelDemoBroadcast(id) {
  const campaigns = loadCampaigns()
  const campaign = campaigns.find((item) => item.id === id)
  if (!campaign?.counts.pending || campaign.run_at <= Math.floor(Date.now() / 1000)) {
    throw new Error('This broadcast has no queued deliveries.')
  }
  campaign.cancelled = true
  campaign.counts = { cancelled: campaign.counts.pending }
  saveCampaigns(campaigns)
}

// ─── Live mode ──────────────────────────────────────────────────────────────
//
// The bot lives in the platform API (api.dehub.io), not in this page: the token,
// the subscriber list and the sending are all server-side. The page sends the
// same session the app already stores, and refreshes it under the same
// origin-wide Web Lock the app uses — a second, unscoped refresh would replay a
// rotated token and trip the server's reuse detection.

function readStore(key) {
  try {
    return localStorage.getItem(key) || ''
  } catch {
    return ''
  }
}

function writeStore(key, value) {
  try {
    if (value) localStorage.setItem(key, value)
    else localStorage.removeItem(key)
  } catch {
    // Private mode with storage disabled: the next request just 401s.
  }
}

function sessionToken() {
  return readStore(TOKEN_KEY)
}

async function rawCall(path, token, payload) {
  const response = await fetch(path ? API_URL + '/' + path : API_URL, {
    method: path ? 'POST' : 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: path ? JSON.stringify(payload || {}) : undefined,
  })
  const data = await response.json().catch(() => ({}))
  return { status: response.status, ok: response.ok, data }
}

/** The API answers errors as { statusCode, message }, sometimes a list of them. */
function messageOf(data, fallback) {
  const message = data && data.message
  if (Array.isArray(message)) return message[0] || fallback
  return message || fallback
}

async function rotateSession(before) {
  const current = readStore(REFRESH_KEY)
  // A sibling tab in the app refreshed while we waited for the lock. Its pair
  // is already in storage; submitting the spent token would look like a replay.
  if (current && before && current !== before) return readStore(TOKEN_KEY)
  if (!current) return ''

  try {
    const response = await fetch(API_ORIGIN + '/api/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: current }),
    })
    if (!response.ok) return ''
    const data = await response.json().catch(() => ({}))
    if (!data.accessToken) return ''
    writeStore(TOKEN_KEY, data.accessToken)
    if (data.refreshToken) writeStore(REFRESH_KEY, data.refreshToken)
    if (data.expiresIn) writeStore(EXPIRES_KEY, String(Date.now() + Number(data.expiresIn) * 1000))
    return data.accessToken
  } catch {
    return ''
  }
}

async function refreshSession() {
  const before = readStore(REFRESH_KEY)
  if (typeof navigator !== 'undefined' && navigator.locks && navigator.locks.request) {
    return navigator.locks.request(REFRESH_LOCK, () => rotateSession(before))
  }
  return rotateSession(before)
}

async function callApi(path, payload) {
  let token = sessionToken()
  if (!token) throw new Error('Sign in to Riftn to manage a live bot.')

  let result = await rawCall(path, token, payload)
  if (result.status === 401) {
    token = await refreshSession()
    if (token) result = await rawCall(path, token, payload)
  }
  if (result.status === 401) {
    const error = new Error('Your session expired. Open the app, then reload this page.')
    error.status = 401
    throw error
  }
  if (!result.ok) throw new Error(messageOf(result.data, 'The bot is not answering right now.'))
  return result.data
}

async function refresh() {
  if (refreshing) return
  refreshing = true
  try {
    if (!sessionToken()) {
      mode = 'demo'
      state = demoState()
      lastError = ''
      render()
      return
    }
    try {
      state = await callApi()
      mode = 'live'
      lastError = ''
    } catch (error) {
      // A dead session or an unreachable function should not leave the page
      // looking live and empty: fall back to the demo and say why.
      lastError = error.status === 401
        ? 'Your session expired. Open the app, then reload this page.'
        : error.message + ' Showing the demo meanwhile.'
      mode = 'demo'
      state = demoState()
    }
    render()
  } finally {
    refreshing = false
  }
}

// ─── Rendering ──────────────────────────────────────────────────────────────

function append(parent, type, text, className) {
  const node = document.createElement(type)
  node.textContent = text
  if (className) node.className = className
  parent.append(node)
  return node
}

function notify(message) {
  byId('status').textContent = message
  clearTimeout(timer)
  timer = setTimeout(() => { byId('status').textContent = '' }, 6500)
}

function renderCampaigns() {
  const list = byId('campaigns')
  const focused = document.activeElement?.dataset.campaign
  list.replaceChildren()
  if (!state.campaigns.length) append(list, 'p', 'Your broadcasts will appear here.', 'empty')
  for (const campaign of state.campaigns) {
    const row = append(list, 'article', '', 'row')
    const content = append(row, 'div', '')
    append(content, 'strong', campaign.title)
    append(content, 'p', (campaign.cancelled ? 'Cancelled · ' : '') + formatDate(campaign.run_at))
    append(content, 'small', Object.entries(campaign.counts).map(([key, count]) =>
      number.format(count) + ' ' + (key === 'sent' && mode === 'demo' ? 'simulated' : statuses[key] || key)
    ).join(' · '))
    if (campaign.counts.pending) {
      const button = append(row, 'button', 'Cancel pending', 'secondary')
      button.dataset.campaign = campaign.id
      button.addEventListener('click', async () => {
        if (!window.confirm('Cancel the remaining queued messages for this broadcast?')) return
        button.disabled = true
        try {
          if (mode === 'live') await callApi('cancel', { id: campaign.id })
          else cancelDemoBroadcast(campaign.id)
          notify('Pending messages cancelled.')
          await refresh()
        } catch (error) {
          notify(error.message)
          button.disabled = false
        }
      })
      if (button.dataset.campaign === focused) button.focus()
    }
  }
}

function subscriberLabel(subscriber) {
  if (subscriber.state === 'active') return subscriber.reachable ? 'Subscribed' : 'Seen in group'
  return { stopped: 'Unsubscribed', blocked: 'Blocked' }[subscriber.state] || subscriber.state
}

function renderSubscribers() {
  const list = byId('subscribers')
  list.replaceChildren()
  if (!state.subscribers.length) append(list, 'p', 'Share your subscription link to build an audience.', 'empty')
  for (const subscriber of state.subscribers) {
    const row = append(list, 'div', '', 'row')
    const content = append(row, 'div', '')
    append(content, 'strong', subscriber.name + (subscriber.username ? ' · @' + subscriber.username : ''))
    append(content, 'p', (subscriber.state === 'active' && !subscriber.reachable
      ? 'Has not pressed Start yet · '
      : '') + 'Updated ' + formatDate(subscriber.changed))
    append(row, 'span', subscriberLabel(subscriber), 'pill' + (subscriber.reachable ? '' : ' muted'))
  }

  const hint = byId('subscriber-hint')
  const captured = state.totals.captured || 0
  hint.hidden = !captured
  hint.textContent = captured
    ? number.format(captured) + ' of these have not pressed Start, so Telegram will not deliver to them yet.'
    : ''
}

function renderGroups() {
  const list = byId('groups')
  list.replaceChildren()
  byId('group-hint').hidden = mode !== 'live' || !state.groups.length
  if (!state.groups.length) {
    append(list, 'p', mode === 'live'
      ? 'Add the bot to a group and it starts recording who is there.'
      : 'Connect a bot to see the groups it is in.', 'empty')
    return
  }
  for (const group of state.groups) {
    const row = append(list, 'div', '', 'row')
    const content = append(row, 'div', '')
    append(content, 'strong', group.title + (group.username ? ' · @' + group.username : ''))
    append(content, 'p', number.format(group.captured) + ' seen · ' + number.format(group.reachable) +
      ' can be messaged · added ' + formatDate(group.added))
    append(row, 'span', group.admin ? 'Admin' : group.kind || 'Group', 'pill')
  }
}

function updatePreview() {
  byId('preview-body').textContent = body.value || 'Your message will appear here.'
  byId('length').textContent = number.format(body.value.length) + ' / ' + number.format(body.maxLength)
}

function render() {
  const live = mode === 'live'
  const connected = live && state.connected
  const reachable = state.totals.reachable || 0

  byId('connection').textContent = state.health
  const sessionNote = byId('session-note')
  sessionNote.hidden = mode !== 'demo' || !lastError
  sessionNote.textContent = lastError || ''
  byId('active').textContent = number.format(reachable)
  byId('pending').textContent = number.format(state.pendingCount)
  byId('sent').textContent = number.format(state.sentCount)
  byId('sent-label').textContent = live ? 'Messages delivered' : 'Simulated deliveries'

  byId('audience-note').textContent = reachable
    ? number.format(reachable) + (reachable === 1 ? ' person can be messaged' : ' people can be messaged')
    : 'Nobody can be messaged yet'
  byId('submit').disabled = reachable === 0

  const panel = byId('connect-panel')
  panel.hidden = !live || connected
  byId('connect-form').hidden = live && !state.owner
  byId('connect-note').textContent = state.owner
    ? 'Kept server-side. It is never sent back to this page.'
    : 'This dashboard is already connected to a different wallet.'

  byId('bot-link').hidden = !connected
  byId('disconnect').hidden = !connected
  if (connected) {
    byId('bot-link').href = 'https://t.me/' + encodeURIComponent(state.bot)
    byId('bot-name').textContent = '@' + state.bot
  } else {
    byId('bot-name').textContent = live ? 'Your bot' : '@broadcast_demo_bot'
  }
  byId('preview-hint').textContent = live
    ? 'Messages go out from your bot through Telegram, with /stop appended.'
    : 'This demo simulates scheduled delivery while you use the dashboard.'

  body.maxLength = state.maxMessage
  updatePreview()
  renderCampaigns()
  renderSubscribers()
  renderGroups()
}

// ─── Events ─────────────────────────────────────────────────────────────────

body.addEventListener('input', updatePreview)
schedule.addEventListener('change', () => {
  byId('schedule-field').hidden = !schedule.checked
  sendTime.disabled = !schedule.checked
  sendTime.required = schedule.checked
  if (schedule.checked) sendTime.focus()
})

form.addEventListener('submit', (event) => {
  event.preventDefault()
  const title = byId('title').value.trim()
  const message = body.value.trim()
  const epoch = schedule.checked ? Math.floor(new Date(sendTime.value).getTime() / 1000) : null
  if (!title || !message) return notify('Enter a campaign name and message.')
  if (message.length > maxMessage) return notify('Shorten the message to fit the Telegram limit.')
  if (schedule.checked && !(epoch > Date.now() / 1000)) return notify('Choose a future send time.')
  if (!draft || draft.title !== title || draft.body !== message || draft.run_at !== epoch) {
    draft = { title, body: message, run_at: epoch, request_id: crypto.randomUUID() }
  }
  byId('confirmation').textContent = '“' + title + '” will ' + (mode === 'live' ? 'send' : 'simulate sending') +
    ' to ' + number.format(state.totals.reachable || 0) + ' people ' +
    (epoch ? 'on ' + formatDate(epoch) : 'as soon as it is queued') + '.'
  reviewer.showModal()
  byId('back').focus()
})

byId('back').addEventListener('click', () => reviewer.close())
reviewer.addEventListener('cancel', (event) => {
  if (byId('confirm').disabled) event.preventDefault()
})

byId('confirm').addEventListener('click', async () => {
  const confirm = byId('confirm')
  confirm.disabled = true
  byId('back').disabled = true
  try {
    if (mode === 'live') await callApi('queue', draft)
    else queueDemoBroadcast(draft)
    reviewer.close()
    draft = undefined
    form.reset()
    schedule.dispatchEvent(new Event('change'))
    updatePreview()
    notify('Broadcast queued.')
    await refresh()
  } catch (error) {
    reviewer.close()
    notify(error.message)
  } finally {
    confirm.disabled = false
    byId('back').disabled = false
  }
})

byId('connect-form').addEventListener('submit', async (event) => {
  event.preventDefault()
  const input = byId('token')
  const button = byId('connect-submit')
  const token = input.value.trim()
  if (!token) return
  button.disabled = true
  try {
    await callApi('connect', { token })
    input.value = ''
    notify('Bot connected. Sending is live.')
    await refresh()
  } catch (error) {
    notify(error.message)
  } finally {
    button.disabled = false
  }
})

byId('disconnect').addEventListener('click', async () => {
  if (!window.confirm('Disconnect this bot? Queued broadcasts stop and the webhook is removed.')) return
  try {
    await callApi('disconnect')
    notify('Bot disconnected.')
    await refresh()
  } catch (error) {
    notify(error.message)
  }
})

const tabs = Array.from(document.querySelectorAll('[role=tab]'))
function selectTab(selected) {
  for (const tab of tabs) {
    const active = tab === selected
    tab.setAttribute('aria-selected', String(active))
    tab.tabIndex = active ? 0 : -1
    byId(tab.getAttribute('aria-controls')).hidden = !active
  }
}
for (const tab of tabs) {
  tab.addEventListener('click', () => selectTab(tab))
  tab.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const index = tabs.indexOf(tab)
    const selected = event.key === 'Home'
      ? tabs[0]
      : event.key === 'End'
        ? tabs.at(-1)
        : tabs[(index + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length]
    selectTab(selected)
    selected.focus()
  })
}

refresh()
// Live state changes on the server (a cron send, a /start), so it is polled
// slower than the demo, whose clock is local.
setInterval(() => { if (mode === 'demo') refresh() }, 3_000)
setInterval(() => { if (mode === 'live') refresh() }, 10_000)

initConsolidator()
