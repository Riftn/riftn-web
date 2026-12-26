import { useEffect, useRef, useState } from 'react';

/**
 * Auto-retries a feed refetch when data comes back empty.
 * Returns `isAutoRetrying` which should show skeleton instead of empty state.
 * 
 * @param itemCount - Number of items currently loaded
 * @param isLoading - Whether the feed is currently loading
 * @param isError - Whether the feed encountered an error
 * @param refetch - Function to refetch the feed data
 * @param maxRetries - Maximum number of auto-retry attempts (default: 3)
 * @param retryDelay - Delay between retries in ms (default: 2000)
 */
export function useAutoRetryFeed({
  itemCount,
  isLoading,
  isError,
  refetch,
  maxRetries = 3,
  retryDelay = 2000,
}: {
  itemCount: number;
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
  maxRetries?: number;
  retryDelay?: number;
}) {
  const [attempts, setAttempts] = useState(0);
  // Query result objects change on renders. Keep the deadline independent
  // of callback identity, but always retry the current query.
  const latest = useRef(refetch);
  useEffect(() => { latest.current = refetch; }, [refetch]);

  useEffect(() => {
    if (itemCount > 0) {
      setAttempts(0);
      return;
    }
    if (isLoading || isError || attempts >= maxRetries) return;
    const timer = setTimeout(() => {
      setAttempts(count => count + 1);
      latest.current();
    }, retryDelay);
    return () => clearTimeout(timer);
  }, [itemCount, isLoading, isError, attempts, maxRetries, retryDelay]);

  return {
    isAutoRetrying: !isLoading && !isError && itemCount === 0 && attempts < maxRetries,
    retriesExhausted: attempts >= maxRetries && itemCount === 0,
  };
}
