import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PageRowsLoading } from '@/components/app/page-kit/PageKit';
import { useConnector, type Activity } from '@/lib/account-connector';
import { errorLine } from '@/lib/error-line';

/** The last things connected apps did on this account. */
export default function WhatTheyDid({ preview }: { preview?: Activity[] }) {
  const { t, i18n } = useTranslation();
  const call = useConnector();
  const [activity, setActivity] = useState<Activity[] | null>(preview ?? null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (preview) return;
    let active = true;
    call('activity').then(data => { if (active) setActivity(data.activity); }, e => { if (active) setError(errorLine(e, t('accountConnect.failed'))); });
    return () => { active = false; };
  }, [call, preview, t]);
  const when = (ms: number) => new Date(ms).toLocaleString(i18n.language.replace('_', '-'), { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

  if (error) return <p role="alert" className="text-sm text-red-300">{error}</p>;
  if (!activity) return <PageRowsLoading rows={3} label={t('accountConnect.whatTheyDid', { defaultValue: 'What they did' })} />;
  if (!activity.length) return <p className="text-sm text-white/70">{t('plugIn.nothingYet', { defaultValue: 'Nothing yet.' })}</p>;
  return (
    <ul className="space-y-2.5">
      {activity.slice(0, 50).map((row, index) => (
        <li key={`${row.at}-${index}`} className="text-sm">
          <p dir="auto" className="break-words">
            {row.url?.startsWith('https://riftn.com/') ? <a href={row.url} className="underline hover:opacity-80">{row.title}</a> : row.title}
            {!row.ok && <span className="text-white/70"> · {t('accountConnect.didNotWork', { defaultValue: 'did not work' })}</span>}
          </p>
          <p className="text-[13px] text-white/70">{[row.app, row.as && `@${row.as}`, when(row.at)].filter(Boolean).join(' · ')}</p>
        </li>
      ))}
    </ul>
  );
}
