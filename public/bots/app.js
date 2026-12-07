const byId = (id) => document.getElementById(id)
const reviewer = byId('review')
const form = byId('compose')
const body = byId('body')
const sendTime = byId('run-at')
const schedule = byId('schedule')
const statuses = {
  pending: 'queued', sending: 'sending', sent: 'delivered', skipped: 'skipped',
  blocked: 'blocked', failed: 'failed', unknown: 'unconfirmed', cancelled: 'cancelled'
}
const number = new Intl.NumberFormat()
const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const formatDate = (epoch) => date.format(epoch * 1000)
let state
let draft
let timer
let refreshing = false
let fingerprint = ''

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

const storageKey = 'dehub-relayboard-demo-v1'
const maxMessage = 4096 - '\n\nSend /stop to unsubscribe.'.length
const startedAt = Math.floor(Date.now() / 1000)
const subscribers = [
  { name: 'Alex Morgan', state: 'active', changed: startedAt },
  { name: 'Sam Rivera', state: 'active', changed: startedAt },
  { name: 'Jamie Chen', state: 'active', changed: startedAt },
  { name: 'Taylor Brooks', state: 'stopped', changed: startedAt },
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

function snapshot() {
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
    subscribers, totals: { active: 3, stopped: 1 }, campaigns, sentCount, pendingCount,
    demo: true, bot: 'broadcast_demo_bot', health: 'Demo mode', maxMessage,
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
      number.format(count) + ' ' + (key === 'sent' && state.demo ? 'simulated' : statuses[key])
    ).join(' · '))
    if (campaign.counts.pending) {
      const button = append(row, 'button', 'Cancel pending', 'secondary')
      button.dataset.campaign = campaign.id
      button.addEventListener('click', async () => {
        if (!window.confirm('Cancel the remaining queued messages for this broadcast?')) return
        button.disabled = true
        try {
          cancelDemoBroadcast(campaign.id)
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

function renderSubscribers() {
  const list = byId('subscribers')
  list.replaceChildren()
  if (!state.subscribers.length) append(list, 'p', 'Share your subscription link to build an audience.', 'empty')
  for (const subscriber of state.subscribers) {
    const row = append(list, 'div', '', 'row')
    const content = append(row, 'div', '')
    append(content, 'strong', subscriber.name)
    append(content, 'p', 'Updated ' + formatDate(subscriber.changed))
    append(row, 'span', { active: 'Subscribed', stopped: 'Unsubscribed', blocked: 'Blocked' }[subscriber.state], 'pill')
  }
}

function updatePreview() {
  byId('preview-body').textContent = body.value || 'Your message will appear here.'
  byId('length').textContent = number.format(body.value.length) + ' / ' + number.format(body.maxLength)
}

async function refresh() {
  if (refreshing) return
  refreshing = true
  try {
    state = snapshot()
    byId('connection').textContent = state.health
    const nextFingerprint = JSON.stringify([state.campaigns, state.subscribers, state.totals, state.demo, state.bot, state.sentCount, state.pendingCount])
    if (fingerprint === nextFingerprint) return
    fingerprint = nextFingerprint
    const active = state.totals.active || 0
    byId('active').textContent = number.format(active)
    byId('pending').textContent = number.format(state.pendingCount)
    byId('sent').textContent = number.format(state.sentCount)
    byId('sent-label').textContent = state.demo ? 'Simulated deliveries' : 'Messages delivered'
    byId('audience-note').textContent = number.format(active) + (active === 1 ? ' active subscriber' : ' active subscribers')
    byId('submit').disabled = active === 0
    byId('bot-name').textContent = '@' + state.bot
    const link = byId('bot-link')
    link.hidden = state.demo
    if (!state.demo) link.href = 'https://t.me/' + encodeURIComponent(state.bot)
    body.maxLength = state.maxMessage
    updatePreview()
    renderCampaigns()
    renderSubscribers()
  } catch {
    byId('connection').textContent = 'Dashboard unavailable'
  } finally {
    refreshing = false
  }
}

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
  byId('confirmation').textContent = '“' + title + '” will ' + (state.demo ? 'simulate sending' : 'send') +
    ' to active subscribers ' + (epoch ? 'on ' + formatDate(epoch) : 'as soon as it is queued') + '.'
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
    queueDemoBroadcast(draft)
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
    const selected = event.key === 'Home' ? tabs[0] : event.key === 'End' ? tabs.at(-1) : tabs.find((item) => item !== tab)
    selectTab(selected)
    selected.focus()
  })
}
refresh()
setInterval(refresh, 3000)
