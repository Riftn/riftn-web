import { useTranslation } from 'react-i18next';
import type { useBrowseUsernames } from '@/hooks/use-username-market';

const examples = ['@orbit_x7', '@mint_v4', '@dusk_n8', '@fern_p2', '@luna_z6', '@echo_k3'];

export function UsernameExamples({ query }: { query: ReturnType<typeof useBrowseUsernames> }) {
  const { t } = useTranslation();
  if (!query.isSuccess || query.isPlaceholderData) return null;
  const { total, listings } = query.data;
  if (!Number.isInteger(total) || total < 0 || total >= 5 || listings.length >= 5) return null;

  return (
    <div className="mt-4 min-w-0 border-t border-zinc-500/30 px-3 pt-3 text-center text-sm">
      <p className="break-words font-medium">{t('usernames.examplesHeading', { defaultValue: 'Examples only' })}</p>
      <ul dir="ltr" className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1">
        {examples.map(name => <li key={name} className="max-w-full break-all">{name}</li>)}
      </ul>
    </div>
  );
}
