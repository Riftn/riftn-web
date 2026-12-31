import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import { CC_LICENSE_NAMES, CC_LICENSE_URLS, ccLicense } from '@/lib/post-license';

/**
 * "CC BY" beside a post's time and views: the creator put a Creative Commons
 * license on it. Opens the license's own page. Nothing for all rights reserved.
 */
export function LicenseBadge({ license, className }: { license?: string | null; className?: string }) {
  const { t } = useTranslation();
  const cc = ccLicense(license);
  if (!cc) return null;
  const name = CC_LICENSE_NAMES[cc];
  return (
    <a
      href={CC_LICENSE_URLS[cc]}
      target="_blank"
      rel="license noopener noreferrer"
      data-no-navigate
      data-post-license={cc}
      onClick={(e) => e.stopPropagation()}
      title={t('postLicense.badge', { license: name, defaultValue: 'Licensed {{license}}. Open to read what it allows.' })}
      aria-label={t('postLicense.badge', { license: name, defaultValue: 'Licensed {{license}}. Open to read what it allows.' })}
      className={cn(
        'inline-flex items-center rounded-lg px-1.5 py-0.5 -my-0.5 bg-white/10 text-[11px] font-semibold tracking-wide text-white/80 transition-colors [@media(hover:hover)]:hover:bg-white/15 [@media(hover:hover)]:hover:text-white',
        className,
      )}
    >
      {name}
    </a>
  );
}
