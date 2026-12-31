import { redactDiagnostic } from '../lib/redactDiagnostic';
import { TranslationText } from '@/components/TranslationText';
/**
 * Error Boundary Component
 * =========================
 * Catches JavaScript errors anywhere in the child component tree,
 * logs errors, and shows what happened with a way on.
 * 
 * @example
 * ```tsx
 * <ErrorBoundary fallback={<ErrorPage />}>
 *   <App />
 * </ErrorBoundary>
 * ```
 */

import { Component, type ReactNode, type ErrorInfo } from 'react';
import { Button } from '@/components/ui/button';
import { CHUNK_RECOVERY_MAX_MS, isChunkLoadError, recoverFromChunkError } from '@/lib/lazy-with-retry';

/**
 * Signatures already reported this page load. Every page in the app stays
 * mounted forever and they all re-render together on login/theme changes, so a
 * single fault can be caught over and over — without this, one broken surface
 * would write a row per re-render.
 */
const reportedErrors = new Set<string>();

/**
 * Ship the caught error to `client_error_logs`. Until now componentDidCatch
 * only wrote to the console, so nothing about a real user's crash left their
 * machine and there was no way to tell an occasional stale-deploy chunk miss
 * from a genuine bug in page code.
 *
 * Fire-and-forget, and the supabase client is imported lazily so the error path
 * costs the entry bundle nothing.
 */
function reportError(error: Error, errorInfo: ErrorInfo, label?: string): void {
  if (!import.meta.env.PROD) return;
  const signature = `${label ?? ''}:${error.name}:${error.message}`;
  if (reportedErrors.has(signature)) return;
  reportedErrors.add(signature);

  // Through the client-logs endpoint, not a direct table insert — the anon-key
  // INSERT policy on client_error_logs is going away, and the endpoint is where
  // the size caps and rate limiting live.
  import('@/integrations/supabase/client')
    .then(({ supabase }) =>
      supabase.functions.invoke('client-logs', {
        body: {
          logs: [redactDiagnostic({
            level: 'error',
            message: `${error.name || 'Error'}: ${error.message || 'Unknown error'}`.slice(0, 500),
            component: label ? `ErrorBoundary/${label}` : 'ErrorBoundary',
            stack_trace: error.stack?.slice(0, 2000) ?? undefined,
            metadata: {
              path: window.location.pathname,
              isChunkError: isChunkLoadError(error),
              componentStack: errorInfo.componentStack?.slice(0, 1000),
              userAgent: navigator.userAgent,
            },
          })],
        },
      }),
    )
    .catch(() => {
      // Diagnostics must never be able to deepen an existing failure.
    });
}

/**
 * How long a page may sit on the quiet loading state waiting for a recovery
 * reload before the crash screen (with its manual buttons) takes over. The
 * reload waits out the leave check and then for the missing file (up to
 * CHUNK_RECOVERY_MAX_MS), so this must outlast that; anything past it means the
 * browser never navigated.
 */
const RECOVERY_FALLBACK_MS = CHUNK_RECOVERY_MAX_MS + 6_000;

/**
 * What a page shows while it reloads onto the new version: the same skeleton
 * a page shows while its code downloads, so the swap reads as a slow load,
 * not an error.
 */
function RecoveringScreen({ compact }: { compact?: boolean }) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading"
      data-chunk-recovering
      className={compact ? 'min-h-[50vh] w-full px-4 py-8' : 'min-h-[100dvh] w-full px-4 py-16'}
    >
      <div aria-hidden="true" className="mx-auto max-w-xl space-y-4">
        <div className="theme-skeleton h-10 w-2/3 rounded-xl" />
        <div className="theme-skeleton h-48 w-full rounded-xl" />
        <div className="theme-skeleton h-4 w-4/5 rounded" />
        <div className="theme-skeleton h-4 w-3/5 rounded" />
      </div>
    </div>
  );
}

interface ErrorBoundaryProps {
  children: ReactNode;
  /** Custom fallback UI to show when an error occurs */
  fallback?: ReactNode;
  /**
   * Render a compact, CONTAINED error card (fits inside a page/surface) instead
   * of the full-screen takeover. Use for page/route-level boundaries so one
   * faulting surface can't white-screen the whole app.
   */
  compact?: boolean;
  /** Optional label for the compact fallback (e.g. the page name). */
  label?: string;
  /**
   * When this value changes, the boundary clears any caught error and retries
   * rendering its children. Pass the current route (e.g. `location.pathname`)
   * so a transient error self-heals as soon as the user navigates — the app's
   * pages stay mounted forever, so without this a one-off throw would stick.
   */
  resetKey?: unknown;
  /** Callback when an error is caught */
  onError?: (error: Error, errorInfo: ErrorInfo) => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  /**
   * A missing code file (an older tab after a deploy) is being fixed by
   * reloading the page. Show a plain loading state meanwhile, not the crash
   * screen: the reload lands on the new version a moment later and the person
   * should never see "Something went wrong" for what is routine.
   */
  recovering: boolean;
  /** Last `resetKey` we reconciled against (for auto-recovery on change). */
  lastResetKey: unknown;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null, recovering: false, lastResetKey: props.resetKey };
  }

  /** Shows the crash screen after all if a recovery reload never happened. */
  private recoveryTimer: ReturnType<typeof setTimeout> | null = null;

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { hasError: true, error, recovering: isChunkLoadError(error) };
  }

  static getDerivedStateFromProps(
    props: ErrorBoundaryProps,
    state: ErrorBoundaryState,
  ): Partial<ErrorBoundaryState> | null {
    // Auto-recover when the reset key (route) changes.
    if (props.resetKey !== state.lastResetKey) {
      return { hasError: false, error: null, recovering: false, lastResetKey: props.resetKey };
    }
    return null;
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('ErrorBoundary caught an error:', error, errorInfo);

    // Auto-recover from chunk load failures (stale deploys) rather than showing
    // a crash screen: reload, and if that already failed once, purge the caches
    // and service worker and reload again. Detection and the recovery ladder are
    // shared with lazyWithRetry and main.tsx's vite:preloadError handler — see
    // lib/lazy-with-retry.
    if (isChunkLoadError(error)) {
      this.clearRecoveryTimer();
      if (recoverFromChunkError(error) === 'exhausted') {
        // Both reloads already ran and the file is still missing: only now is
        // the crash screen (with its manual buttons) the right thing to show.
        this.setState({ recovering: false });
      } else {
        // Keep a way out if the browser never navigates (blocked reload,
        // storage disabled, a tab that stays hidden).
        this.recoveryTimer = setTimeout(() => {
          this.recoveryTimer = null;
          if (this.state.recovering) this.setState({ recovering: false });
        }, RECOVERY_FALLBACK_MS);
      }
    }

    reportError(error, errorInfo, this.props.label);
    this.props.onError?.(error, errorInfo);
  }

  componentWillUnmount(): void {
    this.clearRecoveryTimer();
  }

  private clearRecoveryTimer(): void {
    if (this.recoveryTimer) clearTimeout(this.recoveryTimer);
    this.recoveryTimer = null;
  }

  handleReset = (): void => {
    // A missing code file cannot be fixed by drawing the page again: React keeps
    // the failed lazy import and throws it straight back, so "Try Again" used to
    // land on this same screen. Only a fresh page load fetches the code again.
    if (isChunkLoadError(this.state.error)) {
      window.location.reload();
      return;
    }
    this.setState({ hasError: false, error: null });
  };

  handleGoHome = (): void => {
    window.location.href = '/app';
  };

  render(): ReactNode {
    if (this.state.hasError && this.state.recovering) {
      // Widgets with their own fallback (often null) keep it.
      if (this.props.fallback !== undefined) return this.props.fallback;
      return <RecoveringScreen compact={this.props.compact} />;
    }

    if (this.state.hasError) {
      if (this.props.fallback !== undefined) {
        return this.props.fallback;
      }

      // Compact: inside its page, the rest of the app stays alive. Full: the
      // app itself fell over, where only a fresh load is sure to help.
      const { compact } = this.props;
      const Title = compact ? 'p' : 'h1';
      return (
        <div className={compact
          ? 'flex min-h-[50vh] w-full flex-col items-center justify-center p-4'
          : 'flex min-h-screen flex-col items-center justify-center bg-zinc-950 p-6'}
        >
          <div data-scene-pane className="flex w-full max-w-sm flex-col items-center gap-4 rounded-2xl p-6 text-center">
            <Title className={compact ? 'text-sm font-medium text-foreground' : 'text-xl font-semibold text-white'}>
              {compact
                ? <TranslationText name="copy.91465aefbd47" fallback={"This part didn't load"} />
                : <TranslationText name="copy.ab827e3fe17d" fallback={"Something went wrong"} />}
            </Title>
            <div className="flex gap-2">
              <Button onClick={compact ? this.handleReset : () => window.location.reload()} variant="glass" size="sm">
                <TranslationText name="copy.d8b8392e2c54" fallback={"Try again"} />
              </Button>
              <Button onClick={this.handleGoHome} quiet variant="glass" size="sm">
                <TranslationText name="copy.3a78695388b3" fallback={"Home"} />
              </Button>
            </div>
            {/* People get plain words: the report itself is sent by reportError. */}
            {import.meta.env.DEV && this.state.error && (
              <pre className="max-h-64 w-full overflow-auto whitespace-pre-wrap break-all text-left text-[11px] text-zinc-400">{this.state.error.stack || this.state.error.message}</pre>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

/**
 * One row of a feed or a chat, walled off: a row that can't be drawn is left
 * out and the list around it stays. Without this, one odd post or message
 * takes the page down for everybody who loads it. `item` is what the row
 * shows; a changed item gets a fresh try.
 */
export function walledRow<P extends object>(Row: (props: P) => ReactNode, item: (props: P) => unknown, label: string) {
  return function WalledRow(props: P) {
    return (
      <ErrorBoundary label={label} fallback={null} resetKey={item(props)}>
        <Row {...props} />
      </ErrorBoundary>
    );
  };
}
