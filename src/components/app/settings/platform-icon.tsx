import { SOCIAL_CONFIGS } from '@/components/app/profile/ProfileSocialLinks';
import { PLATFORM_NAMES } from '@/lib/multipost';

const ICON_KEY: Record<string, string> = {
  twitter: 'twitterLink', instagram: 'instagramLink', tiktok: 'tiktokLink',
  youtube: 'youtubeLink', discord: 'discordLink', facebook: 'facebookLink',
};

const FARCASTER_ICON = (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M4 3h16v3h-1.5v14H20v1h-5.5v-1H16v-6.2a4 4 0 0 0-8 0V20h1.5v1H4v-1h1.5V6H4V3Z" />
  </svg>
);

export function PlatformIcon({ platform }: { platform: string }) {
  if (platform === 'farcaster') return <span className="[&_svg]:h-4 [&_svg]:w-4">{FARCASTER_ICON}</span>;
  const config = SOCIAL_CONFIGS.find((c) => c.key === ICON_KEY[platform]);
  if (config) return <span className="[&_svg]:h-4 [&_svg]:w-4">{config.icon}</span>;
  return (
    <span className="flex h-4 w-4 items-center justify-center rounded bg-white/15 text-xs font-bold">
      {(PLATFORM_NAMES[platform] ?? platform).charAt(0)}
    </span>
  );
}

export const MULTIPOST_QUERY_KEY = ['multipost', 'status'];
