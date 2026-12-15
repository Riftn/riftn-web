import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const modal = readFileSync('src/components/app/modals/GoLiveModal.tsx', 'utf8');
const publisher = readFileSync('src/components/app/modals/GoLiveBroadcaster.tsx', 'utf8');

it('keeps an unsupported screen selection out of the camera flow', () => {
  expect(modal).toContain("const startSource: StreamSource = initialSource ?? 'camera'");
  expect(modal).toContain("const screenInApp = source === 'screen' && !canShareScreen");
  expect(modal).toContain('if (screenInApp) return;');
  expect(modal).toContain('disabled={screenInApp ||');
});

it('ends a screen-first broadcast before the camera restoration path', () => {
  const stop = publisher.slice(publisher.indexOf('const stopScreenShare ='), publisher.indexOf('const watchForShareStop ='));
  expect(stop).toMatch(/if \(initialScreenRef.current\)[\s\S]*?onEndRef.current\(\);[\s\S]*?return;[\s\S]*?getUserMedia/);
  expect(publisher).toContain('if (handed && !screenTrack)');
  expect(publisher).toContain("if (screenTrack.readyState !== 'live')");
});
