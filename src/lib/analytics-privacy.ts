// Analytics can attach both the current page and a previous landing page
// to unrelated events. Never send URL credentials, fragments or invite codes.
function clean(value: unknown, depth: number): unknown {
  if (depth > 10) return null;
  if (typeof value === 'string' && /^(?:https?:)?\//i.test(value)) {
    try {
      const url = new URL(value, 'https://riftn.com');
      const path = url.pathname.replace(/^(\/(?:overlay|communities\/join|r))\/.*$/i, '$1/[redacted]');
      return value.startsWith('/') ? path : url.origin + path;
    } catch {
      return null;
    }
  }
  if (Array.isArray(value)) return value.map(item => clean(item, depth + 1));
  if (!value || typeof value !== 'object' || value instanceof Date) return value;
  return Object.fromEntries(Object.entries(value)
    .filter(([key]) => !/^(?:\$?(?:initial_)?(?:search|hash|query_string)|access_token|refresh_token|token_hash)$/i.test(key))
    .map(([key, child]) => [key, clean(child, depth + 1)]));
}

export function scrubAnalyticsProperties(properties: Record<string, unknown>) {
  return clean(properties, 0) as Record<string, unknown>;
}
