import React, { Suspense, useEffect, useState } from 'react';
import { useDownloadStore } from '@/lib/downloads/store';

const DownloadDock = React.lazy(() => import('./DownloadDock'));

/**
 * Loads the download dock on the first download and keeps it mounted after,
 * so it can animate out and stays put across route changes. Nothing of the
 * dock is fetched at boot.
 */
export function DownloadDockMount() {
  const hasItems = useDownloadStore((s) => s.items.length > 0);
  const [wanted, setWanted] = useState(hasItems);
  useEffect(() => {
    if (hasItems) setWanted(true);
  }, [hasItems]);
  if (!wanted) return null;
  return (
    <Suspense fallback={null}>
      <DownloadDock />
    </Suspense>
  );
}
