// Pure parsing, Telegram outcome mapping and export helpers for the dashboard.

const USERNAME = /^[A-Za-z][A-Za-z0-9_]{3,31}$/;

export function groupReference(value, publicOnly = false) {
  const raw = String(value ?? '').trim();
  if (!raw) throw new Error('Enter a group link or @username.');
  if (/^-?\d+$/.test(raw)) {
    if (publicOnly) throw new Error('Sources must be public @usernames or t.me links.');
    return raw;
  }
  let handle = '';
  if (raw.startsWith('@')) {
    handle = raw.slice(1);
  } else if (raw.startsWith('tg://resolve?')) {
    handle = new URL(raw).searchParams.get('domain') || '';
  } else {
    const url = new URL(raw);
    if (!['https:', 'http:'].includes(url.protocol) || !['t.me', 'www.t.me', 'telegram.me', 'www.telegram.me', 'telegram.dog', 'www.telegram.dog'].includes(url.hostname)) {
      throw new Error('Use a public @username or t.me group link.');
    }
    const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
    if (parts[0] === 's') parts.shift();
    handle = parts[0] || '';
  }
  if (!USERNAME.test(handle)) throw new Error('Not a public group username.');
  return '@' + handle;
}

export function sourceList(value) {
  const sources = [...new Set(String(value).split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => groupReference(line, true)))];
  if (!sources.length) throw new Error('Add at least one public source group.');
  return sources;
}

export function isSupergroup(entity, Api) {
  // The broadcast bit is definitive. megagroup may be omitted on valid
  // supergroups, while large supergroups use the separate gigagroup bit.
  return entity instanceof Api.Channel && entity.broadcast !== true;
}

export function displayName(user) {
  return [user.firstName, user.lastName].filter(Boolean).join(' ') || null;
}

export function classifyError(error) {
  const code = String(error?.errorMessage || error?.message || error?.name || 'UNKNOWN').toUpperCase();
  const wait = Math.max(1, Number(error?.seconds) || Number(code.match(/_(\d+)$/)?.[1]) || 1);
  if (/^(FLOOD_WAIT|FLOOD_PREMIUM_WAIT|SESSION_TOO_FRESH|SLOWMODE_WAIT)/.test(code)) {
    return { status: 'pending', waitSeconds: wait, stop: true, destinationError: false };
  }
  if (code.startsWith('PEER_FLOOD')) return { status: 'pending', waitSeconds: 86400, stop: true, destinationError: false };
  if (['USER_PRIVACY_RESTRICTED', 'USER_NOT_MUTUAL_CONTACT'].includes(code)) return { status: 'privacy_restricted', stop: false };
  if (code === 'PREMIUM_ACCOUNT_REQUIRED') return { status: 'premium_required', stop: false };
  if (code === 'USER_ALREADY_PARTICIPANT') return { status: 'already_member', stop: false };
  if (code === 'USER_CHANNELS_TOO_MUCH') return { status: 'too_many_groups', stop: false };
  if (['USER_BLOCKED', 'USER_IS_BLOCKED', 'YOU_BLOCKED_USER'].includes(code)) return { status: 'blocked', stop: false };
  if (code === 'USER_KICKED') return { status: 'kicked', stop: false };
  if (code === 'INPUT_USER_DEACTIVATED') return { status: 'deactivated', stop: false };
  if (['USER_ID_INVALID', 'PEER_ID_INVALID'].includes(code)) return { status: 'unavailable', stop: false };
  if (['USER_BOT', 'BOT_GROUPS_BLOCKED'].includes(code)) return { status: 'bot', stop: false };
  if ([
    'CHAT_ADMIN_REQUIRED', 'CHAT_ADMIN_INVITE_REQUIRED', 'CHAT_WRITE_FORBIDDEN',
    'CHANNELS_TOO_MUCH', 'USERS_TOO_MUCH',
    'CHANNEL_PRIVATE', 'CHANNEL_INVALID', 'CHAT_INVALID',
  ].includes(code)) return { status: 'pending', stop: true, destinationError: true };
  if (code === 'USER_BANNED_IN_CHANNEL') return { status: 'kicked', stop: false, destinationError: false };
  if (code === 'CHAT_MEMBER_ADD_FAILED') return { status: 'failed', stop: false, destinationError: false };
  if (/^(SERVER_ERROR|RPC_CALL_FAIL|TIMEOUT)/.test(code)) {
    return { status: 'pending', waitSeconds: 300, stop: true, destinationError: false };
  }
  // Unknown transport and deserialization errors are retryable, not proof that
  // this invitee failed. Genuine per-user failures are mapped explicitly above.
  return { status: 'pending', waitSeconds: 300, stop: true, destinationError: false };
}

export function missingInviteeStatus(result, userId) {
  for (const missing of result?.missingInvitees || []) {
    if (String(missing.userId) !== String(userId)) continue;
    if (missing.premiumWouldAllowInvite) return 'premium_required';
    if (missing.premiumRequiredForPm) return 'premium_required_for_pm';
    return 'privacy_restricted';
  }
  return null;
}

export function spreadsheetText(value) {
  if (value === null || value === undefined) return '';
  const text = String(value);
  return /^\s*[=+\-@]/.test(text) ? "'" + text : text;
}

function csvCell(value) {
  return '"' + spreadsheetText(value).replaceAll('"', '""') + '"';
}

export function buildCsv(members) {
  const rows = [['user_id', 'username', 'display_name', 'sources', 'status', 'attempts', 'last_error']];
  for (const member of members) {
    rows.push([
      member.userId, member.username, member.displayName || [member.firstName, member.lastName].filter(Boolean).join(' '), (member.sources || []).join('; '),
      member.status, member.attempts || 0, member.lastError,
    ]);
  }
  return '﻿' + rows.map(row => row.map(csvCell).join(',')).join('\r\n');
}
