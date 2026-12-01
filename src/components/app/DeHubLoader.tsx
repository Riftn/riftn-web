import type { CSSProperties } from "react";
import { useTranslation as _useCopy } from 'react-i18next';

import '@/styles/skeleton.css';

const lockedSquare = (size: number): CSSProperties => ({
  width: size,
  height: size,
  minWidth: size,
  minHeight: size,
  flex: "none",
  aspectRatio: "1 / 1",
  objectFit: "contain",
});

interface DeHubLoaderProps {
  /** Rendered size in px (square). Default 64. */
  size?: number;
  className?: string;
}

interface DeHubPageLoaderProps extends DeHubLoaderProps {
  /** Optional caption under the mark (e.g. "Joining stage…"). */
  label?: string;
  /** Height of the centring box. Default "100%" of a full-viewport wrapper. */
  minHeight?: string;
  /** Fill the viewport instead of the parent box. */
  fullScreen?: boolean;
}

/**
 * Centred page-level preloader. Transparent background so it sits on whatever
 * surface it lands in (paper, black, or glass-over-canvas).
 */
export const DeHubPageLoader = ({
  label,
  minHeight = "60vh",
  fullScreen = false,
  className = "",
}: DeHubPageLoaderProps) => {
  const { t: _copy } = _useCopy();
  return (
  <div
    role="status"
    aria-label={label ?? _copy("copy.dc380888c4e2", { defaultValue: "Loading" })}
    className={`flex flex-col items-center justify-start py-4 gap-3 ${
      fullScreen ? "min-h-[100dvh] w-full" : "w-full"
    } ${className}`}
    style={fullScreen ? undefined : { minHeight }}
  >
    <div data-page-loading aria-hidden="true" className="w-full max-w-xl space-y-4 px-4">
      {[0, 1, 2].map(row => (
        <div key={row} className="flex items-center gap-3">
          <div className="theme-skeleton size-10 shrink-0 rounded-lg" />
          <div className="flex-1 space-y-2">
            <div className={`theme-skeleton h-3 rounded ${row === 1 ? 'w-1/2' : 'w-2/3'}`} />
            <div className="theme-skeleton h-2.5 w-1/3 rounded" />
          </div>
        </div>
      ))}
    </div>
    {label && <span className="text-sm text-zinc-500">{label}</span>}
  </div>
  );
};


export const ButtonLoader = ({ size = 16, className = "" }: DeHubLoaderProps) => (
  <img
    src="/dehub-loader-240.webp"
    alt=""
    aria-hidden="true"
    decoding="async"
    width={size}
    height={size}
    style={lockedSquare(size)}
    data-dehub-loader
    className={`select-none pointer-events-none shrink-0 ${className}`}
  />
);

export default DeHubPageLoader;
