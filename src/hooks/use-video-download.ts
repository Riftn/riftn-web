import { useCallback } from "react";
import { enqueueDownload } from "@/lib/downloads/store";
import type { VideoDownloadRequest } from "@/lib/editor/downloadProject";

/**
 * Queues a video download. Progress shows in the download dock (tray on
 * desktop, strip under the top nav on phones); several can run side by side.
 */
export function useVideoDownload() {
  return useCallback(async (request: VideoDownloadRequest) => {
    enqueueDownload(request);
  }, []);
}
