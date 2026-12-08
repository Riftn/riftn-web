/**
 * How fast the page was for this visitor, sent to PostHog as `web_vitals`.
 *
 * Search Console only gives one 28-day number for the whole site. This sends
 * the same three measures per visit, with what caused them: which element was
 * the largest paint, which one jumped, and which tap was slow and where its
 * time went. One event per page load, when the tab is first hidden.
 *
 * Loaded lazily with the rest of analytics; the observers read buffered
 * entries, so starting late loses nothing. No text content is ever read:
 * elements are named by tag, role, data-* attribute names and two classes.
 */
import { trackVitals } from '@/lib/analytics-client';

type ShiftEntry = PerformanceEntry & { value: number; hadRecentInput: boolean; sources?: { node?: Node | null }[] };
type LcpEntry = PerformanceEntry & { element?: Element | null; url?: string; size: number };
type EventEntry = PerformanceEntry & { interactionId?: number; processingStart: number; processingEnd: number; target?: Node | null };

let started = false;

/** `button[role=tab][data-feed-nav].flex.h-11`: enough to find it, nothing a person typed. */
export function describeElement(node: Node | null | undefined): string | null {
  let el = node && node.nodeType !== 1 ? node.parentElement : (node as Element | null | undefined);
  if (!el) return null;
  // The thing a person meant to tap, not the icon inside it.
  el = el.closest('button, a, [role="button"], [role="tab"], [role="menuitem"], input, textarea, video') ?? el;
  let out = el.localName;
  const role = el.getAttribute('role');
  if (role) out += `[role=${role}]`;
  const marks = el.getAttributeNames().filter((name) => name.startsWith('data-') && name !== 'data-state').slice(0, 3);
  for (const name of marks) out += `[${name}]`;
  const classes = typeof el.className === 'string' ? el.className.split(/\s+/).filter(Boolean).slice(0, 2) : [];
  for (const name of classes) out += `.${name}`;
  return out.slice(0, 120);
}

/** `/post/123` -> `/post/:id`, so pages group by kind. */
export function routeShape(pathname: string): string {
  return pathname.replace(/\/(?:\d+|0x[0-9a-f]{6,})(?=\/|$)/gi, '/:id').slice(0, 80) || '/';
}

const round = (value: number) => Math.round(value);

export function startWebVitals(): void {
  if (started || typeof PerformanceObserver === 'undefined' || typeof document === 'undefined') return;
  started = true;
  // A tab opened in the background paints whenever it is first looked at.
  const openedHidden = document.visibilityState === 'hidden';
  const landed = routeShape(location.pathname);

  let lcp: LcpEntry | null = null;
  let lcpElement: string | null = null;
  let shiftElement: string | null = null;
  let lcpOpen = true;
  let cls = 0;
  let windowValue = 0;
  let windowStart = 0;
  let windowLast = 0;
  let worstShift: ShiftEntry | null = null;
  const interactions = new Map<number, { entry: EventEntry; route: string; element: string | null }>();
  // Elements are described the moment they are seen: by the time the report is sent most are gone.
  const taps: { at: number; element: string | null }[] = [];
  const noteTap = (event: Event) => {
    taps.push({ at: event.timeStamp, element: describeElement(event.target as Node | null) });
    if (taps.length > 20) taps.shift();
  };
  for (const type of ['pointerdown', 'click', 'keydown']) addEventListener(type, noteTap, { capture: true, passive: true });
  const tapNear = (time: number) => {
    let best: { at: number; element: string | null } | null = null;
    for (const tap of taps) if (Math.abs(tap.at - time) < 250 && (!best || Math.abs(tap.at - time) < Math.abs(best.at - time))) best = tap;
    return best?.element ?? null;
  };
  let interactionCount = 0;

  const watch = (type: string, read: (entry: PerformanceEntry) => void, extra: Record<string, unknown> = {}) => {
    try {
      new PerformanceObserver((list) => { for (const entry of list.getEntries()) read(entry); })
        .observe({ type, buffered: true, ...extra } as PerformanceObserverInit);
    } catch { /* this browser does not report it */ }
  };

  watch('largest-contentful-paint', (entry) => {
    if (!lcpOpen) return;
    lcp = entry as LcpEntry;
    lcpElement = describeElement(lcp.element) ?? lcpElement;
  });
  watch('layout-shift', (raw) => {
    const entry = raw as ShiftEntry;
    if (entry.hadRecentInput) return;
    // The score is the worst burst: shifts under a second apart, five seconds at most.
    if (windowValue && entry.startTime - windowLast < 1000 && entry.startTime - windowStart < 5000) windowValue += entry.value;
    else { windowValue = entry.value; windowStart = entry.startTime; }
    windowLast = entry.startTime;
    if (windowValue > cls) cls = windowValue;
    if (!worstShift || entry.value > worstShift.value) {
      worstShift = entry;
      shiftElement = describeElement(entry.sources?.[0]?.node);
    }
  });
  watch('event', (raw) => {
    const entry = raw as EventEntry;
    if (!entry.interactionId) return;
    const known = interactions.get(entry.interactionId);
    if (!known) interactionCount++;
    if (!known || entry.duration > known.entry.duration) {
      interactions.set(entry.interactionId, {
        entry,
        route: known?.route ?? routeShape(location.pathname),
        element: describeElement(entry.target) ?? known?.element ?? tapNear(entry.startTime),
      });
    }
    // Only the slowest few matter.
    if (interactions.size > 12) {
      let least: number | null = null;
      for (const [id, item] of interactions) if (least === null || item.entry.duration < interactions.get(least)!.entry.duration) least = id;
      if (least !== null) interactions.delete(least);
    }
  }, { durationThreshold: 40 });

  // The largest paint is settled by the first tap or key.
  const closeLcp = () => { lcpOpen = false; };
  addEventListener('pointerdown', closeLcp, { once: true, capture: true, passive: true });
  addEventListener('keydown', closeLcp, { once: true, capture: true, passive: true });

  let sent = false;
  const send = () => {
    if (sent) return;
    sent = true;
    lcpOpen = false;
    const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    const fcp = performance.getEntriesByName('first-contentful-paint')[0];
    // As Chrome scores it: the slowest, or the next slowest per 50 interactions.
    const ranked = [...interactions.values()].sort((a, b) => b.entry.duration - a.entry.duration);
    const slow = ranked[Math.min(ranked.length - 1, Math.floor(interactionCount / 50))];
    const connection = (navigator as { connection?: { effectiveType?: string; saveData?: boolean } }).connection;
    const lcpEntry = lcp as LcpEntry | null;
    trackVitals({
      route: landed,
      opened_hidden: openedHidden,
      navigation_type: navigation?.type ?? null,
      ttfb_ms: navigation ? round(navigation.responseStart) : null,
      fcp_ms: !openedHidden && fcp ? round(fcp.startTime) : null,
      lcp_ms: !openedHidden && lcpEntry ? round(lcpEntry.startTime) : null,
      lcp_element: lcpElement,
      lcp_is_image: lcpEntry ? !!lcpEntry.url : null,
      cls: Math.round(cls * 1000) / 1000,
      cls_element: shiftElement,
      cls_at_ms: worstShift ? round((worstShift as ShiftEntry).startTime) : null,
      interactions: interactionCount,
      inp_ms: slow ? round(slow.entry.duration) : null,
      inp_event: slow?.entry.name ?? null,
      inp_element: slow?.element ?? null,
      inp_route: slow?.route ?? null,
      inp_at_ms: slow ? round(slow.entry.startTime) : null,
      inp_wait_ms: slow ? round(slow.entry.processingStart - slow.entry.startTime) : null,
      inp_handler_ms: slow ? round(slow.entry.processingEnd - slow.entry.processingStart) : null,
      inp_paint_ms: slow ? round(slow.entry.startTime + slow.entry.duration - slow.entry.processingEnd) : null,
      visible_ms: round(performance.now()),
      signed_in: (() => { try { return !!localStorage.getItem('dehub_token'); } catch { return null; } })(),
      theme: document.documentElement.dataset.theme ?? null,
      viewport_width: window.innerWidth,
      network: connection?.effectiveType ?? null,
      save_data: connection?.saveData ?? null,
      cpu_cores: navigator.hardwareConcurrency ?? null,
      memory_gb: (navigator as { deviceMemory?: number }).deviceMemory ?? null,
    });
  };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') send(); });
  addEventListener('pagehide', send);
}
