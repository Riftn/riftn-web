import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Keep request bodies, URL parameters, script arguments and screenshots on
// the ephemeral runner. Only the event types and public asset names leave it.
function resource(request) {
  try {
    const url = new URL(request.url);
    if (url.protocol !== 'https:') return request.resourceType;
    if (url.origin !== 'https://riftn.com') return url.hostname;
    if (url.pathname === '/') return 'document';
    if (url.pathname === '/cdn-cgi/rum') return 'Cloudflare RUM';
    const file = url.pathname.split('/').pop();
    return /^[\w.-]+\.(js|css|woff2|webp|jpg|png|svg|json)$/.test(file) ? file : request.resourceType;
  } catch { return request.resourceType; }
}

export function summarizeNode(node, timing, events) {
  const ms = n => Math.round(n * 10) / 10;
  const row = { start: ms(timing.startTime), duration: ms(timing.duration), end: ms(timing.endTime) };
  if (node.type === 'network') return { ...row, request: resource(node.request) };
  const task = node.event;
  const spans = events.filter(e => e.pid === task.pid && e.tid === task.tid &&
    e.ts >= task.ts && e.ts < task.ts + task.dur && e.dur >= 250 &&
    e.name !== 'RunTask' && /^[\w.: -]+$/.test(e.name) &&
    (e.cat?.includes('devtools.timeline') || /^(?:v8\.|RunMicrotasks$|Parse|Blink\.|HTMLDocumentParser::)/i.test(e.name)))
    .sort((a, b) => b.dur - a.dur).slice(0, 8).map(e => {
      const span = [e.name, ms(e.dur / 1000)];
      const args = e.args;
      const url = args?.data?.url ?? args?.data?.scriptName ?? args?.fileName ?? args?.url;
      if (typeof url === 'string' && /^https:\/\/riftn\.com\/assets\/[\w.-]+\.js(?:[?#]|$)/.test(url)) {
        span.push(resource({ url }));
      }
      return span;
    });
  return { ...row, observed: ms(task.dur / 1000), spans };
}

// Reconstruct both simulations from the same navigation as the score. The
// long-tasks diagnostic uses a different graph from the LCP estimates.
export async function paintDiagnostics(root, directory, report) {
  const load = name => import(pathToFileURL(join(root, 'node_modules/lighthouse/core', name + '.js')).href);
  const { loadArtifacts } = await load('lib/asset-saver');
  const { Audit } = await load('audits/audit');
  const { getComputationDataParams } = await load('computed/metrics/lantern-metric');
  const { LanternLargestContentfulPaint } = await load('computed/metrics/lantern-largest-contentful-paint');
  const artifacts = await loadArtifacts(directory);
  const context = { settings: report.configSettings, computedCache: new Map() };
  const data = Audit.makeMetricComputationDataInput(artifacts, context);
  const events = data.trace.traceEvents;
  const lcp = await LanternLargestContentfulPaint.request(data, context);
  const { graph, simulator } = await getComputationDataParams(data, context);
  const estimate = result => ({
    ms: Math.round(result.timeInMs),
    last: [...result.nodeTimings].sort((a, b) => b[1].endTime - a[1].endTime)
      .slice(0, 8).map(([node, timing]) => summarizeNode(node, timing, events)),
  });
  const tasks = [];
  for (const [node, timing] of simulator.simulate(graph, { label: 'long-tasks-diagnostic' }).nodeTimings) {
    if (node.type !== 'cpu' || timing.duration < 50) continue;
    const match = report.audits['long-tasks'].details.items.find(item =>
      Math.abs(item.startTime - timing.startTime) < 1 && Math.abs(item.duration - timing.duration) < 1);
    if (match) tasks.push({ ...summarizeNode(node, timing, events), unnamed: !match.url?.startsWith('https:') });
  }
  return { lcp: Math.round(lcp.timing), optimistic: estimate(lcp.optimisticEstimate),
    pessimistic: estimate(lcp.pessimisticEstimate), tasks };
}
