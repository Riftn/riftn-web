/**
 * How fast the page was for this visitor, sent to PostHog as `web_vitals`.
 *
 * Search Console only gives one 28-day number for the whole site. This sends
 * the same three measures per visit, with what caused them: which element was
 * the largest paint, which one jumped (in which sheet, from where to where, and
 * whether a keyboard had just resized the page), which tap was slow and which
 * script took the time, and how long the page was blocked before it painted.
 * One event per page load, when the tab is first hidden.
 *
 * Loaded lazily with the rest of analytics; the observers read buffered
 * entries, so starting late loses nothing. No text content is ever read:
 * elements are named by tag, role, data-* attribute names and two classes.
 */
import { trackVitals } from '@/lib/analytics-client';

declare const __BUILD_ID__: string;

type ShiftEntry = PerformanceEntry & { value: number; hadRecentInput: boolean; sources?: ShiftSource[] };
type LcpEntry = PerformanceEntry & { element?: Element | null; url?: string; size: number };
type EventEntry = PerformanceEntry & { interactionId?: number; processingStart: number; processingEnd: number; target?: Node | null };
type ScriptTiming = { invoker?: string; invokerType?: string; sourceURL?: string; sourceFunctionName?: string; duration: number; forcedStyleAndLayoutDuration?: number };
type FrameEntry = PerformanceEntry & { blockingDuration?: number; scripts?: ScriptTiming[] };
type ShiftSource = { node?: Node | null; previousRect?: DOMRectReadOnly; currentRect?: DOMRectReadOnly };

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

/**
 * Which sheet or dialog an element is in, by the data-* names inside it:
 * `menu-search,menu-footer,menu-tile`. Every sheet shares one wrapper, so the
 * wrapper alone cannot say which one moved or was slow.
 */
export function describeDialog(node: Node | null | undefined): string | null {
  const el = node && node.nodeType !== 1 ? node.parentElement : (node as Element | null | undefined);
  const dialog = el?.closest('[role="dialog"], [role="alertdialog"], [role="menu"]');
  if (!dialog) return null;
  const names = new Set<string>();
  for (const inner of dialog.querySelectorAll('*')) {
    for (const name of inner.getAttributeNames()) {
      if (!name.startsWith('data-') || /^data-(state|vaul|radix|orientation|side|align|disabled|highlighted)/.test(name)) continue;
      names.add(name.slice(5));
    }
    if (names.size >= 6) break;
  }
  return [...names].slice(0, 6).join(',') || (dialog.getAttribute('role') ?? null);
}

/** `index.js#onClick`: the build hash is dropped so one script groups across deploys. */
function describeScript(script: ScriptTiming): string {
  const file = (script.sourceURL || '').split('/').pop()?.split('?')[0].replace(/-[\w-]{8}(?=\.)/, '') || (script.invokerType ?? 'script');
  // `BUTTON.onclick`, `TimerHandler:setTimeout`. A script named by address is the file above, and a page address is not kept.
  const how = script.invoker && !script.invoker.includes('/') ? script.invoker.slice(0, 40) : '';
  return `${how}>${file}#${script.sourceFunctionName || ''}`.slice(0, 120);
}

/** `/post/123` -> `/post/:id`, so pages group by kind. */
export function routeShape(pathname: string): string {
  return pathname.replace(/\/(?:\d+|0x[0-9a-f]{6,})(?=\/|$)/gi, '/:id').slice(0, 80) || '/';
}

type Tap = { at: number; element: string | null; route: string; type: string };

export function tapNear(taps: readonly Tap[], time: number, type: string) {
  let best: Tap | undefined;
  for (const tap of taps) {
    if (tap.type !== type || Math.abs(tap.at - time) >= 250) continue;
    if (!best || Math.abs(tap.at - time) < Math.abs(best.at - time)) best = tap;
  }
  return best;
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
  // What the page was doing when the worst jump happened: a keyboard opening
  // resizes the page on Android and moves every bottom sheet with it.
  let shiftContext: Record<string, unknown> = {};
  const heightAtStart = window.innerHeight;
  let lastInputAt = 0;
  // Frames that ran long, with the script that took the time: kept short.
  const frames: FrameEntry[] = [];
  // A fast welcome paint can precede the Home commit by several seconds.
  // Keep scalar totals independent of the rolling interaction buffer.
  let startupBlocked = 0;
  let startupCount = 0;
  let startupScriptMs = 0;
  let startupScript: string | null = null;
  const interactions = new Map<number, { entry: EventEntry; route: string; source?: string; element: string | null }>();
  // Elements are described the moment they are seen: by the time the report is sent most are gone.
  const taps: Tap[] = [];
  const noteTap = (event: Event) => {
    taps.push({ at: event.timeStamp, type: event.type, route: routeShape(location.pathname), element: describeElement(event.target as Node | null) });
    lastInputAt = event.timeStamp;
    if (taps.length > 20) taps.shift();
  };
  for (const type of ['pointerdown', 'pointerup', 'click', 'keydown', 'keyup']) addEventListener(type, noteTap, { capture: true, passive: true });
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
      const source = entry.sources?.[0];
      shiftElement = describeElement(source?.node);
      const active = document.activeElement;
      shiftContext = {
        cls_dialog: describeDialog(source?.node),
        cls_from: source?.previousRect ? `${round(source.previousRect.y)},${round(source.previousRect.height)}` : null,
        cls_to: source?.currentRect ? `${round(source.currentRect.y)},${round(source.currentRect.height)}` : null,
        cls_sources: entry.sources?.length ?? 0,
        cls_viewport_height: window.innerHeight,
        cls_viewport_resized: window.innerHeight !== heightAtStart,
        cls_typing: active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement || (active instanceof HTMLElement && active.isContentEditable),
        cls_since_input_ms: lastInputAt ? round(entry.startTime - lastInputAt) : null,
      };
    }
  });
  watch('event', (raw) => {
    const entry = raw as EventEntry;
    if (!entry.interactionId) return;
    const known = interactions.get(entry.interactionId);
    if (!known) interactionCount++;
    if (!known || entry.duration > known.entry.duration) {
      // History may already have changed when Event Timing delivers the entry.
      const tap = tapNear(taps, entry.startTime, entry.name);
      interactions.set(entry.interactionId, {
        source: known?.source ?? tap?.route,
        entry,
        route: known?.route ?? routeShape(location.pathname),
        element: describeElement(entry.target) ?? known?.element ?? tap?.element ?? null,
      });
    }
    // Only the slowest few matter.
    if (interactions.size > 12) {
      let least: number | null = null;
      for (const [id, item] of interactions) if (least === null || item.entry.duration < interactions.get(least)!.entry.duration) least = id;
      if (least !== null) interactions.delete(least);
    }
  }, { durationThreshold: 40 });

  watch('long-animation-frame', (raw) => {
    const entry = raw as FrameEntry;
    if (entry.startTime < 10_000) {
      startupCount++;
      startupBlocked += entry.blockingDuration ?? 0;
      for (const script of entry.scripts ?? []) {
        if (script.duration > startupScriptMs) {
          startupScriptMs = script.duration;
          startupScript = describeScript(script);
        }
      }
    }
    if (entry.duration < 100) return;
    frames.push(entry);
    if (frames.length > 60) frames.splice(0, 1);
  });
  /** The script that took longest in the frames overlapping a span of time. */
  const slowestScript = (from: number, to: number) => {
    let best: ScriptTiming | null = null;
    let frameMs = 0;
    for (const frame of frames) {
      if (frame.startTime > to || frame.startTime + frame.duration < from) continue;
      frameMs = Math.max(frameMs, frame.duration);
      for (const script of frame.scripts ?? []) if (!best || script.duration > best.duration) best = script;
    }
    return { script: best as ScriptTiming | null, frameMs };
  };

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
    const slowWork = slow ? slowestScript(slow.entry.startTime, slow.entry.startTime + slow.entry.duration) : null;
    // Before the largest paint, or the first ten seconds when there is none.
    const bootEnd = lcpEntry?.startTime ?? 10_000;
    const bootFrames = frames.filter((frame) => frame.startTime < bootEnd);
    const bootWork = slowestScript(0, bootEnd);
    trackVitals({
      build_id: typeof __BUILD_ID__ === 'string' ? __BUILD_ID__ : null,
      startup_window_ms: Math.min(10_000, round(performance.now())),
      startup_loaf_supported: typeof PerformanceObserver !== 'undefined' && !!PerformanceObserver.supportedEntryTypes?.includes('long-animation-frame'),
      startup_long_frames: startupCount,
      startup_blocked_ms: round(startupBlocked),
      startup_script: startupScript,
      startup_script_ms: round(startupScriptMs),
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
      ...shiftContext,
      interactions: interactionCount,
      inp_ms: slow ? round(slow.entry.duration) : null,
      inp_event: slow?.entry.name ?? null,
      inp_element: slow?.element ?? null,
      inp_route: slow?.route ?? null,
      inp_source_route: slow?.source ?? null,
      inp_timing_anomaly: slow ? slow.entry.startTime + slow.entry.duration > performance.now() + 16 : null,
      inp_at_ms: slow ? round(slow.entry.startTime) : null,
      inp_wait_ms: slow ? round(slow.entry.processingStart - slow.entry.startTime) : null,
      inp_handler_ms: slow ? round(slow.entry.processingEnd - slow.entry.processingStart) : null,
      inp_paint_ms: slow ? round(slow.entry.startTime + slow.entry.duration - slow.entry.processingEnd) : null,
      inp_dialog: slow ? describeDialog(slow.entry.target) : null,
      inp_script: slowWork?.script ? describeScript(slowWork.script) : null,
      inp_script_ms: slowWork?.script ? round(slowWork.script.duration) : null,
      inp_layout_ms: slowWork?.script ? round(slowWork.script.forcedStyleAndLayoutDuration ?? 0) : null,
      inp_frame_ms: slowWork ? round(slowWork.frameMs) : null,
      boot_long_frames: bootFrames.length,
      boot_blocked_ms: round(bootFrames.reduce((total, frame) => total + (frame.blockingDuration ?? 0), 0)),
      boot_script: bootWork.script ? describeScript(bootWork.script) : null,
      boot_script_ms: bootWork.script ? round(bootWork.script.duration) : null,
      boot_layout_ms: bootWork.script ? round(bootWork.script.forcedStyleAndLayoutDuration ?? 0) : null,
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
