/**
 * Book editor > people who read free: typing lists matching people, a tap adds one.
 */
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { BadgedName } from '@/components/app/BadgedName';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { apiCall } from '@/lib/api/dehub/core';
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
  const { data: found = NOBODY, isFetching, isError } = useQuery({
    queryKey: ['book-reader-search', debounced],
    // Not the message search: that one leaves out people who take no messages.
    queryFn: () => apiCall<{ result?: DeHubUser[] }>('/api/users/mention_search', { params: { q: debounced } }).then((answer) => answer?.result ?? NOBODY),
    enabled: debounced.length > 1 && query === debounced,
    staleTime: 30_000,
  });
  const people = found.filter((person) => person.address && person.username && !exclude.has(person.address.toLowerCase())).slice(0, 6);
  const loading = query !== debounced || isFetching;
  const showing = query.length > 1;
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // Phones: the field goes up, so the keyboard does not cover the names under
    // it. Again when they land, the page is taller then.
    if (showing && window.matchMedia('(pointer: coarse)').matches) field.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [showing, loading]);
  const pick = (person: DeHubUser) => {
    onPick({
      address: person.address!.toLowerCase(), username: person.username ?? null, displayName: person.displayName ?? null,
      avatar: person.avatarImageUrl ? buildAvatarUrl(person.address!, person.avatarImageUrl, 80) ?? null : null,
    });
    setInput('');
  };

  return (
    <>
      <input ref={field} value={input} onChange={(e) => setInput(e.target.value.slice(0, 40))} placeholder={placeholder} aria-label={label}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (people[0] && !loading) pick(people[0]); } }}
        autoCapitalize="none" autoCorrect="off" spellCheck={false}
        className="mt-2 h-10 w-full scroll-mt-24 rounded-xl bg-transparent px-3 text-[16px] text-white outline-none" style={fieldStyle} />
      {showing ? (
        <div className="mt-1 [@media(pointer:coarse)]:min-h-[50dvh]">
          {loading ? <PageRowsLoading rows={3} /> : people.length ? people.map((person) => {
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
          }) : <p className="py-2 text-sm text-zinc-400">{isError ? t('common.failedToLoad', "Couldn't load") : t('follow.noResults', { defaultValue: 'No results found' })}</p>}
        </div>
      ) : null}
    </>
  );
}
