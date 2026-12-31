// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { phoneMixerAsset } from './phone-mixer-asset';
import { shortNames } from './steady-names';

describe('the native co-host player', () => {
  it('ships a standalone module at the exact name the WebView loads', async () => {
    const root = process.cwd();
    const asset = await phoneMixerAsset(root);
    expect(asset.fileName).toBe('assets/riftn-live-mixer-v1.js');
    expect(shortNames({ [asset.fileName]: asset }, root).size).toBe(0);
    const code = new TextDecoder().decode(asset.source);
    for (const part of ['ReactNativeWebView', 'receiveLiveMix', 'createMediaStreamDestination',
      'captureStream', 'createCustomVideoTrack', 'createCustomAudioTrack', 'setCodecPreferences']) {
      expect(code.includes(part), part).toBe(true);
    }
    expect(code.includes('import.meta.env')).toBe(false);
  }, 30000);
});
