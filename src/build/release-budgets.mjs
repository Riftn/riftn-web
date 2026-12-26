// Page weight and requests barely vary between runs, so they catch a heavy
// picture or a chatty row that a noisy timing would hide.
export const limits = { jsBytes: 1048576, tbt: 150, bootMs: 2000, lcp: 2500, pageBytes: 2097152, requests: 100 };
export const categories = ['performance', 'accessibility', 'best-practices', 'seo', 'agentic-browsing'];

export function measure(report, device) {
  if (report.runtimeError || report.configSettings?.formFactor !== device ||
      report.finalDisplayedUrl !== 'https://riftn.com/') throw Error('Invalid production report');
  const result = {};
  for (const key of categories) {
    const score = report.categories?.[key]?.score;
    if (!Number.isFinite(score) || score < 0 || score > 1) throw Error('Invalid ' + key);
    result[key] = Math.round(score * 100);
  }
  const scripts = report.audits['resource-summary'].details.items.find(item => item.resourceType === 'script');
  const styles = report.audits['network-requests'].details.items
    .filter(item => item.resourceType === 'Stylesheet' && item.statusCode === 200)
    .map(item => new URL(item.url).pathname);
  result.duplicateStyles = styles.some(path => path.startsWith('/assets/phone-shell-')) &&
    styles.some(path => /^\/assets\/index-[\w.-]+\.css$/.test(path)) ? 1 : 0;
  result.jsBytes = scripts?.transferSize;
  result.tbt = report.audits['total-blocking-time'].numericValue;
  result.bootMs = report.audits['bootup-time'].numericValue;
  result.lcp = report.audits['largest-contentful-paint'].numericValue;
  result.pageBytes = report.audits['total-byte-weight'].numericValue;
  result.requests = report.audits['network-requests'].details.items.length;
  if (!Object.values(result).every(value => Number.isFinite(value) && value >= 0) ||
      !result.jsBytes || !result.bootMs) throw Error('Incomplete production measurements');
  return result;
}

export function failures(rows) {
  if (rows.length !== 3) throw Error('Expected three cold loads');
  const failed = [];
  if (rows.some(row => row.duplicateStyles)) failed.push('duplicate Home stylesheet');
  for (const key of categories) {
    if (!rows.every(row => Number.isFinite(row[key]) && row[key] > 90)) failed.push(key);
  }
  for (const [key, limit] of Object.entries(limits)) {
    const values = rows.map(row => row[key]);
    if (!values.every(Number.isFinite) || values.sort((a, b) => a - b)[1] > limit) failed.push(key);
  }
  return failed;
}
