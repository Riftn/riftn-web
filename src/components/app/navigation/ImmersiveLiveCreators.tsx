import { useTranslation } from 'react-i18next';
import { AudioLines } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { faceUrlOf, useLiveNowItems } from '../feeds/LiveNowBar';

export default function ImmersiveLiveCreators() {
  const { t } = useTranslation();
  const { items, open } = useLiveNowItems();
  const seen = new Set<string>();
  const creators = items.filter(item => {
    const key = item.wallet?.toLowerCase() || item.username || item.id;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 3);
  if (!creators.length) return null;
  return <>
    <div data-im-guide-heading>{t('sidebar.liveNow', 'Live now')}</div>
    {creators.map(item => {
      const name = item.displayName || item.username || item.title;
      return <button type="button" key={item.kind + item.id} data-im-creator onClick={() => open(item)}>
        <Avatar className="size-8 shrink-0">
          <AvatarImage src={faceUrlOf(item)} alt="" />
          <AvatarFallback aria-hidden>{name.slice(0, 1)}</AvatarFallback>
        </Avatar>
        <span>{name}</span>
        <AudioLines aria-hidden />
      </button>;
    })}
  </>;
}
