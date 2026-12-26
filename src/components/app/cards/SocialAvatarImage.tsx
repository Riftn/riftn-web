import { AvatarImage } from '@/components/ui/avatar';
import { useSocialAvatar } from '@/hooks/use-social-avatar';

export function SocialAvatarImage({ address, fallback, alt }: {
  address: string;
  fallback?: string;
  alt: string;
}) {
  const src = useSocialAvatar(address, fallback);
  return src ? <AvatarImage src={src} alt={alt} /> : null;
}
