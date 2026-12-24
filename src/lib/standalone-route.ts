/**
 * Pages drawn without the app's sidebars (the routes outside AppLayout in
 * App.tsx). index.html keeps its own copy of this pattern for the first paint;
 * src/test/page-bones.test.ts checks that the two agree.
 */
const STANDALONE = /^\/(?:creators?|editor|premium|pricing|depin|raffle|connect|download|apk|stream|dehub-app|admin-manual|advertise|builder|feedbuilder|guide|delete-account|auth|oauth|arcade\/.+|apps\/(?!dev$).+)(?:\/|$)/i;

export function isStandalonePath(pathname: string): boolean {
  return STANDALONE.test(pathname.replace(/\/+$/, ''));
}
