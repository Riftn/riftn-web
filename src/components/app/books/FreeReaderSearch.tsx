/**
 * Book editor > people who read free: typing lists matching people, a tap adds one.
 */
import { useState, type CSSProperties } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { BadgedName } from '@/components/app/BadgedName';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { searchUsersForDM } from '@/lib/api/dehub/dm';
import type { DeHubUser } from '@/lib/api/dehub/types';
import { buildAvatarUrl } from '@/lib/media-url';
import { personName } from '@/lib/person-name';

const NOBODY: DeHubUser[] = [];

export function FreeReaderSearch({ label, placeholder, fieldStyle, exclude, onPick }: {
  label: string;
  placeholder: string;
  fieldStyle?: CSSProperties;
  /** Lowercase wallets already on the list, and your own. */
  exclude: ReadonlySet<string>;
  onPick: (person: { address: string; username: string | null; displayName: string | null; avatar: string | null }) => void;
}) {
  const { t } = useTranslation();
  const [input, setInput] = useState('');
  const query = input.trim().replace(/^@/, '');
  const debounced = useDebouncedValue(query, 250);
  const { data: found = NOBODY, isFetching } = useQuery({
    queryKey: ['book-reader-search', debounced],
    queryFn: () => searchUsersForDM(debounced, 0, 12).then((result) => result.items),
    enabled: debounced.length > 1 && query === debounced,
    staleTime: 30_000,
  });
  const people = found.filter((person) => person.address && person.username && !exclude.has(person.address.toLowerCase())).slice(0, 6);
  const pick = (person: DeHubUser) => {
    onPick({
      address: person.address!.toLowerCase(), username: person.username ?? null, displayName: person.displayName ?? null,
      avatar: person.avatarImageUrl ? buildAvatarUrl(person.address!, person.avatarImageUrl, 80) ?? null : null,
    });
    setInput('');
  };

  return (
    <>
      <input value={input} onChange={(e) => setInput(e.target.value.slice(0, 40))} placeholder={placeholder} aria-label={label}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (people[0] && query === debounced && !isFetching) pick(people[0]); } }}
        autoCapitalize="none" autoCorrect="off" spellCheck={false}
        className="mt-2 h-10 w-full rounded-xl bg-transparent px-3 text-[16px] text-white outline-none" style={fieldStyle} />
      {query.length > 1 ? (
        <div className="mt-1">
          {query !== debounced || isFetching ? <PageRowsLoading rows={3} /> : people.length ? people.map((person) => {
            const name = personName(person);
            return (
              <button key={person.address} type="button" onClick={() => pick(person)} className="flex w-full items-center gap-3 py-2 text-left">
                <Avatar className="size-9">
                  <AvatarImage src={person.avatarImageUrl ? buildAvatarUrl(person.address!, person.avatarImageUrl, 80) : undefined} />
                  <AvatarFallback className="bg-zinc-700 text-xs text-white">{name[0]?.toUpperCase() || '?'}</AvatarFallback>
                </Avatar>
                <span className="min-w-0">
                  <BadgedName address={person.address} username={person.username} className="text-sm font-medium text-white">{name}</BadgedName>
                  <span className="block truncate text-xs text-zinc-400">@{person.username}</span>
                </span>
              </button>
            );
          }) : <p className="py-2 text-sm text-zinc-400">{t('follow.noResults', { defaultValue: 'No results found' })}</p>}
        </div>
      ) : null}
    </>
  );
}
