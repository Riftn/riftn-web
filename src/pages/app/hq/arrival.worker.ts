import type { Way } from './arrival';
import { view, type Tell } from './arrival-view';

/** The loading picture on a thread of its own. */
let shown: ReturnType<typeof view> | undefined;
self.onmessage = ({ data }: MessageEvent<Tell & { canvas?: OffscreenCanvas; way?: Way }>) => {
  if (data.canvas && data.way) shown = view(data.canvas, data.way, heard => self.postMessage(heard));
  shown?.tell(data);
};
