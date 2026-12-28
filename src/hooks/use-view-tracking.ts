/**
 * View Tracking Hooks
 * ===================
 * React hooks for integrating view tracking into components.
 * Uses a shared IntersectionObserver singleton for performance.
 *
 * These hooks do not check auth. Signed-out visitors count too — view-tracker
 * decides which backend a view goes to (the Riftn API when there is a session,
 * the anon-views edge function when there is not).
 */

import { useEffect, useRef, useCallback } from 'react';
import { videoViewTracker, feedViewTracker } from '@/lib/view-tracker';
import { queueReach } from '@/lib/view-source';

// ============================================================================
// SHARED INTERSECTION OBSERVER SINGLETON
// ============================================================================

/**
 * Shared observer for all feed items - reduces CPU overhead from N observers to 1
 */
class SharedViewObserver {
  private observer: IntersectionObserver | null = null;
  private elementMap = new Map<Element, string>(); // element -> tokenId
  
  private getObserver(): IntersectionObserver {
    if (!this.observer) {
      this.observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            const tokenId = this.elementMap.get(entry.target);
            if (!tokenId) return;
            
            if (entry.isIntersecting) {
              feedViewTracker.onVisible(tokenId);
            } else {
              feedViewTracker.onHidden(tokenId);
            }
          });
        },
        { 
          threshold: 0.5, // Item is "visible" when 50%+ is in viewport
          rootMargin: '0px',
        }
      );
    }
    return this.observer;
  }
  
  observe(element: Element, tokenId: string) {
    this.elementMap.set(element, tokenId);
    this.getObserver().observe(element);
  }
  
  unobserve(element: Element) {
    const tokenId = this.elementMap.get(element);
    if (tokenId) {
      feedViewTracker.onHidden(tokenId);
    }
    this.elementMap.delete(element);
    this.observer?.unobserve(element);
  }
  
  disconnect() {
    this.observer?.disconnect();
    this.elementMap.clear();
    this.observer = null;
  }
}

// Single shared instance
const sharedViewObserver = new SharedViewObserver();

// ============================================================================
// VIDEO VIEW TRACKING HOOK
// ============================================================================

/**
 * Hook to track video watch progress and fire view once threshold is met.
 * 
 * @example
 * ```tsx
 * const { onTimeUpdate } = useVideoViewTracking(video.id);
 * 
 * <video
 *   onTimeUpdate={(e) => onTimeUpdate(e.currentTarget.currentTime, e.currentTarget.duration)}
 * />
 * ```
 */
export function useVideoViewTracking(tokenId: string) {
  const onTimeUpdate = useCallback((currentTime: number, duration: number, loops = false) => {
    if (!tokenId || !duration || duration <= 0) return;

    videoViewTracker.updateProgress(tokenId, currentTime, duration, loops);
  }, [tokenId]);
  
  // Cleanup on unmount
  useEffect(() => {
    return () => {
      videoViewTracker.reset(tokenId);
    };
  }, [tokenId]);
  
  return {
    onTimeUpdate,
    hasViewed: videoViewTracker.hasViewed(tokenId),
  };
}

// ============================================================================
// FEED ITEM VIEW TRACKING HOOK (OPTIMIZED)
// ============================================================================

/**
 * Hook to track feed item visibility for batch view recording.
 * Uses a shared IntersectionObserver singleton for better performance.
 * 
 * @example
 * ```tsx
 * const viewRef = useFeedViewTracking(post.id);
 * 
 * <div ref={viewRef}>
 *   <PostCard post={post} />
 * </div>
 * ```
 */
export function useFeedViewTracking(tokenId: string) {
  const elementRef = useRef<HTMLDivElement>(null);
  const observedRef = useRef(false);

  useEffect(() => {
    if (!tokenId) return;

    const element = elementRef.current;
    if (!element) return;
    
    // Use shared observer
    sharedViewObserver.observe(element, tokenId);
    observedRef.current = true;
    
    return () => {
      if (observedRef.current && element) {
        sharedViewObserver.unobserve(element);
        observedRef.current = false;
      }
    };
  }, [tokenId]);

  return elementRef;
}

/**
 * Hook that returns a ref callback for tracking feed item views.
 * Alternative API that works better with some component patterns.
 * Uses shared IntersectionObserver for performance.
 * 
 * @example
 * ```tsx
 * const trackViewRef = useFeedViewTrackingCallback(post.id);
 * 
 * <div ref={trackViewRef}>
 *   <ImageCard post={post} />
 * </div>
 * ```
 */
export function useFeedViewTrackingCallback(tokenId: string) {
  const currentElement = useRef<Element | null>(null);
  
  // Cleanup function
  useEffect(() => {
    return () => {
      if (currentElement.current) {
        sharedViewObserver.unobserve(currentElement.current);
      }
    };
  }, [tokenId]);
  
  const refCallback = useCallback((element: HTMLDivElement | null) => {
    // Disconnect previous element
    if (currentElement.current) {
      sharedViewObserver.unobserve(currentElement.current);
    }
    
    if (!element || !tokenId) {
      currentElement.current = null;
      return;
    }

    currentElement.current = element;
    sharedViewObserver.observe(element, tokenId);
  }, [tokenId]);
  
  return refCallback;
}

// ============================================================================
// IMPRESSIONS (thumbnails and tiles that are not views)
// ============================================================================

/**
 * One observer for every tile that should count an impression without
 * counting a view: profile grids, shorts strips, search tiles, video cards
 * before they play. Each time half of it comes on screen is one impression.
 */
class SharedImpressionObserver {
  private observer: IntersectionObserver | null = null;
  private elementMap = new Map<Element, string>();
  private onScreen = new Set<Element>();

  private getObserver(): IntersectionObserver | null {
    if (typeof IntersectionObserver === 'undefined') return null;
    if (!this.observer) {
      this.observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          const tokenId = this.elementMap.get(entry.target);
          if (!tokenId) return;
          if (entry.isIntersecting) {
            if (this.onScreen.has(entry.target)) return;
            this.onScreen.add(entry.target);
            queueReach('imp', tokenId);
          } else {
            this.onScreen.delete(entry.target);
          }
        });
      }, { threshold: 0.5 });
    }
    return this.observer;
  }

  observe(element: Element, tokenId: string) {
    this.elementMap.set(element, tokenId);
    this.getObserver()?.observe(element);
  }

  unobserve(element: Element) {
    this.elementMap.delete(element);
    this.onScreen.delete(element);
    this.observer?.unobserve(element);
  }
}

const sharedImpressionObserver = new SharedImpressionObserver();

/**
 * Ref callback that counts an impression each time the element is half on
 * screen. For tiles and thumbnails; feed cards already count through
 * useFeedViewTracking.
 *
 * @example
 * const impressionRef = useImpressionRef(post.tokenId);
 * <div ref={impressionRef}>...</div>
 */
export function useImpressionRef(tokenId: string | number | null | undefined) {
  const current = useRef<Element | null>(null);
  const id = tokenId == null ? '' : String(tokenId);

  useEffect(() => () => {
    if (current.current) sharedImpressionObserver.unobserve(current.current);
    current.current = null;
  }, [id]);

  return useCallback((element: Element | null) => {
    if (current.current) sharedImpressionObserver.unobserve(current.current);
    current.current = element;
    if (element && id) sharedImpressionObserver.observe(element, id);
  }, [id]);
}

const tileRefs = new Map<string, (element: Element | null) => void>();

/**
 * The same as useImpressionRef for use inside a .map() where a hook can't go.
 * Returns one stable ref callback per post, so re-renders don't re-observe.
 *
 * @example
 * {posts.map(p => <button ref={impressionRef(p.id)} ... />)}
 */
export function impressionRef(tokenId: string | number | null | undefined): ((element: Element | null) => void) | undefined {
  if (tokenId == null || tokenId === '') return undefined;
  const id = String(tokenId);
  let ref = tileRefs.get(id);
  if (!ref) {
    let el: Element | null = null;
    ref = (element: Element | null) => {
      if (el && el !== element) sharedImpressionObserver.unobserve(el);
      el = element;
      if (element) sharedImpressionObserver.observe(element, id);
    };
    if (tileRefs.size > 2000) tileRefs.clear();
    tileRefs.set(id, ref);
  }
  return ref;
}
