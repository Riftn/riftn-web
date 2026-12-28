/**
 * riftn.com/share
 *
 * With ?url= or ?text= it is where a "Share to Riftn" button on another
 * website lands: the words are kept and the chat picker opens (lib/shared-in).
 * On its own it is the page that hands out the button.
 */
import { useCallback, useMemo, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { SEOHead } from '@/components/SEOHead';
import { IslandAction, KitButton, PageBody, PageIsland, PageSection, PageTabs } from '@/components/app/page-kit/PageKit';
import Share from '@/components/ui/cut-icons/share';
import {
  SHARE_BUTTON_LOOKS, SHARE_MARK, SHARE_PAGE_URL, shareButtonCode, shareLink, type ShareButtonLook,
} from '@/lib/share-button';
import { SHARE_PAGE_COPY, type SharePageCopyKey } from '@/lib/share-page-copy';
import { keepShareLink, SHARED_IN_PARAM, shareLinkWords, webAddress } from '@/lib/shared-in';

const OG_IMAGE = 'https://riftn.com/og/share.jpg';
const FIELD_STYLE = { background: 'var(--kit-chip-bg)', boxShadow: 'inset 0 0 0 1px var(--kit-hairline)' };
const FIELD = 'block w-full min-w-0 rounded-[10px] px-3 text-white';
const LINK_FORMAT = `${SHARE_PAGE_URL}?url=…&text=…&title=…`;

function useShareCopy() {
  const { t } = useTranslation();
  return useCallback((key: SharePageCopyKey) => t(`sharePage.${key}`, { defaultValue: SHARE_PAGE_COPY[key] }), [t]);
}

export default function SharePage() {
  const { search } = useLocation();
  const shared = useMemo(() => shareLinkWords(search), [search]);
  if (!shared) return <ShareButtonPage />;
  // Kept before the picker mounts, which reads it once.
  keepShareLink(shared);
  return <Navigate to={`/app/messages?${SHARED_IN_PARAM}=1`} replace />;
}

function Field({ value, onChange, label, placeholder, type }: { value: string; onChange: (v: string) => void; label: string; placeholder: string; type: 'url' | 'text' }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-semibold text-white">{label}</span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        autoCapitalize={type === 'url' ? 'off' : undefined}
        spellCheck={type === 'text'}
        dir={type === 'url' ? 'ltr' : 'auto'}
        maxLength={type === 'url' ? 2000 : 500}
        className={`${FIELD} h-[42px] text-[16px] outline-none sm:text-[14px]`}
        style={FIELD_STYLE}
      />
    </label>
  );
}

function ShareButtonPage() {
  const tx = useShareCopy();
  const [look, setLook] = useState<ShareButtonLook>('dark');
  const [page, setPage] = useState('');
  const [message, setMessage] = useState('');
  const wrong = !!page.trim() && !webAddress(page.trim());
  const url = wrong ? '' : page.trim();
  const code = shareButtonCode({ url, text: message, label: tx('button'), look });

  const copy = async (value: string, done: SharePageCopyKey) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(tx(done));
    } catch {
      toast.error(tx('copyFailed'));
    }
  };
  const sharePage = () => {
    if (navigator.share) {
      void navigator.share({ url: SHARE_PAGE_URL, title: tx('metaTitle') }).catch(() => undefined);
      return;
    }
    void copy(SHARE_PAGE_URL, 'copied');
  };

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: tx('metaTitle'),
    description: tx('metaDescription'),
    url: SHARE_PAGE_URL,
    image: OG_IMAGE,
    publisher: { '@type': 'Organization', name: 'Riftn', url: 'https://riftn.com' },
  };
  const tried = new URL(shareLink({ url: url || SHARE_PAGE_URL, text: message, title: url ? '' : tx('title') }));

  return (
    <div className="min-h-screen">
      <SEOHead title={tx('metaTitle')} description={tx('metaDescription')} url={SHARE_PAGE_URL} image={OG_IMAGE} jsonLd={jsonLd} />
      <PageIsland
        className="max-w-2xl mx-auto"
        back
        backFallback="/app"
        icon="share"
        title={tx('title')}
        actions={
          <IslandAction label={tx('share')} onClick={sharePage}>
            <Share className="h-4 w-4" />
          </IslandAction>
        }
      />
      <PageBody measure className="mx-auto" data-share-page>
        <h1 className="sr-only">{tx('title')}</h1>
        <PageSection>
          <p className="text-[14px] leading-snug opacity-85">{tx('intro')}</p>
          <div className="mt-3 flex flex-col items-center gap-3 rounded-[12px] px-3 py-6" style={FIELD_STYLE}>
            <Link
              to={`/share${tried.search}`}
              data-share-button={look}
              data-keep-dark={look === 'dark' || undefined}
              data-keep-white={look === 'light' || undefined}
              className="inline-flex h-[42px] items-center gap-2 rounded-[10px] px-3.5 text-[14px] font-semibold leading-none no-underline transition-transform active:scale-[0.97]"
              style={SHARE_BUTTON_LOOKS[look]}
            >
              <svg width="18" height="18" viewBox="0 0 48 48" fill="currentColor" aria-hidden="true"><path d={SHARE_MARK} /></svg>
              {tx('button')}
            </Link>
            <p className="text-[13px] leading-snug opacity-80">{tx('tryIt')}</p>
          </div>
          <div className="mt-3" role="group" aria-label={tx('lookLabel')}>
            <PageTabs
              tabs={[{ id: 'dark', label: tx('dark') }, { id: 'light', label: tx('light') }]}
              value={look}
              onChange={setLook}
            />
          </div>
        </PageSection>

        <PageSection title={tx('codeTitle')} className="mt-3">
          <div className="space-y-3">
            <div>
              <Field type="url" value={page} onChange={setPage} label={tx('pageLabel')} placeholder={tx('pagePlaceholder')} />
              <p role={wrong ? 'alert' : undefined} className="mt-1.5 text-[13px] leading-snug opacity-80">{tx(wrong ? 'pageWrong' : 'pageHint')}</p>
            </div>
            <Field type="text" value={message} onChange={setMessage} label={tx('messageLabel')} placeholder={tx('messagePlaceholder')} />
            <pre
              dir="ltr"
              tabIndex={0}
              aria-label={tx('codeTitle')}
              className={`${FIELD} max-h-40 select-text overflow-y-auto whitespace-pre-wrap break-all py-3 text-left font-mono text-[12px] leading-relaxed`}
              style={FIELD_STYLE}
            >{code}</pre>
            <KitButton disabled={wrong} onClick={() => void copy(code, 'codeCopied')}>{tx('copyCode')}</KitButton>
          </div>
        </PageSection>

        <PageSection title={tx('howTitle')} className="mt-3">
          <ol className="space-y-2">
            {(['how1', 'how2', 'how3'] as const).map((key, i) => (
              <li key={key} className="flex gap-2 text-[14px] leading-snug">
                <span aria-hidden="true" className="w-4 shrink-0 font-semibold text-white">{i + 1}</span>
                <span className="opacity-85">{tx(key)}</span>
              </li>
            ))}
          </ol>
        </PageSection>

        <PageSection title={tx('linkTitle')} className="mt-3">
          <p className="text-[14px] leading-snug opacity-85">{tx('linkIntro')}</p>
          <code dir="ltr" className={`${FIELD} mt-3 select-text break-all py-3 text-left font-mono text-[12px] leading-relaxed`} style={FIELD_STYLE}>{LINK_FORMAT}</code>
          <dl className="mt-3 space-y-1.5 text-[13px] leading-snug">
            {([['url', 'linkUrl'], ['text', 'linkText'], ['title', 'linkName']] as const).map(([name, key]) => (
              <div key={name} className="flex gap-2">
                <dt dir="ltr" className="w-10 shrink-0 font-mono font-semibold text-white">{name}</dt>
                <dd className="opacity-85">{tx(key)}</dd>
              </div>
            ))}
          </dl>
          <KitButton variant="quiet" className="mt-3" onClick={() => void copy(LINK_FORMAT, 'copied')}>{tx('copyLink')}</KitButton>
        </PageSection>
      </PageBody>
    </div>
  );
}
