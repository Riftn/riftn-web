/**
 * /botcheck: does an X account's engagement look real?
 *
 * One box takes a handle (meter + reasons), a post link (that post's likes
 * against its replies), or two handles side by side. The address keeps the
 * check, so ?q=@name and ?q=@name&vs=@other can be shared.
 */
import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { SEOHead } from '@/components/SEOHead';
import { IslandAction, KitButton, PageBody, PageIsland, PageSection } from '@/components/app/page-kit/PageKit';
import Share from '@/components/ui/cut-icons/share';
import { BotCheckCompare, BotCheckResult, useBotCheckCopy } from '@/components/app/botcheck/BotCheckResult';
import { BotCheckError, isPostLink, tidyQuery, useBotCheck, type CheckProblem } from '@/lib/botcheck';
import type { BotCheckCopyKey } from '@/lib/botcheck-copy';
import '@/components/app/botcheck/botcheck.css';

const PAGE_URL = 'https://riftn.com/botcheck';
const OG_IMAGE = 'https://riftn.com/og/botcheck.jpg';
const FIELD_STYLE = { background: 'var(--kit-chip-bg)', boxShadow: 'inset 0 0 0 1px var(--kit-hairline)' };
const PROBLEM_COPY: Record<CheckProblem, BotCheckCopyKey> = {
  input: 'errInput', few: 'errFew', busy: 'errBusy', fast: 'errFast', failed: 'errFailed',
};

function Field({ value, onChange, label, placeholder }: { value: string; onChange: (v: string) => void; label: string; placeholder: string }) {
  return (
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={label}
      placeholder={placeholder}
      autoComplete="off"
      autoCapitalize="off"
      autoCorrect="off"
      spellCheck={false}
      enterKeyHint="search"
      dir="ltr"
      maxLength={200}
      className="h-[42px] w-full min-w-0 shrink-0 sm:w-auto sm:flex-1 rounded-[10px] px-3 text-[16px] text-white outline-none sm:text-[14px]"
      style={FIELD_STYLE}
    />
  );
}

function Loading() {
  const tx = useBotCheckCopy();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 12_000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <PageSection className="mt-3" aria-busy="true">
      <div aria-hidden="true" className="animate-pulse motion-reduce:animate-none">
        <div className="mx-auto h-[150px] max-w-[290px] rounded-t-[145px]" style={{ background: 'var(--kit-chip-bg)' }} />
        <div className="mt-5 flex items-center gap-3">
          <div className="h-11 w-11 rounded-[20%]" style={{ background: 'var(--kit-chip-bg)' }} />
          <div className="h-4 w-40 rounded-[8px]" style={{ background: 'var(--kit-chip-bg)' }} />
        </div>
      </div>
      <p role="status" className="mt-4 text-[13px] leading-snug opacity-80">{tx(slow ? 'loadingSlow' : 'loading')}</p>
    </PageSection>
  );
}

export default function BotCheckPage() {
  const tx = useBotCheckCopy();
  const [params, setParams] = useSearchParams();
  const q = params.get('q')?.trim() ?? '';
  const vs = params.get('vs')?.trim() ?? '';
  const [first, setFirst] = useState(q);
  const [second, setSecond] = useState(vs);
  const [comparing, setComparing] = useState(!!vs);
  const one = useBotCheck(q);
  const two = useBotCheck(vs);

  // Back, forward and taps on a result change the address: the boxes follow.
  useEffect(() => {
    setFirst(q);
    setSecond(vs);
    setComparing(!!vs);
  }, [q, vs]);

  const open = (nextQ: string, nextVs = '') => {
    const p = new URLSearchParams(params);
    p.set('q', nextQ);
    if (nextVs) p.set('vs', nextVs);
    else p.delete('vs');
    setParams(p);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const a = tidyQuery(first);
    const b = comparing ? tidyQuery(second) : '';
    if (!a || (comparing && !b)) return;
    if (a === q && b === vs) {
      if (one.isError) void one.refetch();
      if (vs && two.isError) void two.refetch();
      return;
    }
    open(a, b);
  };

  const share = () => {
    const url = q ? `${PAGE_URL}?${new URLSearchParams(vs ? { q, vs } : { q })}` : PAGE_URL;
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    if (nav.share) {
      void nav.share({ url, title: tx('metaTitle'), text: tx('shareText') }).catch(() => undefined);
      return;
    }
    void navigator.clipboard?.writeText(url).then(() => toast.success(tx('copied')));
  };

  const checks = vs ? [one, two] : [one];
  const failed = checks.find((c) => c.isError);
  const loading = !!q && !failed && checks.some((c) => c.isPending);
  const problem: CheckProblem = failed?.error instanceof BotCheckError ? failed.error.problem : 'failed';

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'Riftn Engagement checker',
    applicationCategory: 'UtilitiesApplication',
    operatingSystem: 'Any',
    description: tx('metaDescription'),
    url: PAGE_URL,
    image: OG_IMAGE,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    publisher: { '@type': 'Organization', name: 'Riftn', url: 'https://riftn.com' },
  };

  return (
    <div className="min-h-screen">
      <SEOHead title={tx('metaTitle')} description={tx('metaDescription')} url={PAGE_URL} image={OG_IMAGE} jsonLd={jsonLd} />
      <PageIsland
        className="max-w-2xl mx-auto"
        back
        backFallback="/app"
        icon="botcheck"
        title={tx('title')}
        actions={
          <IslandAction label={tx('share')} onClick={share}>
            <Share className="h-4 w-4" />
          </IslandAction>
        }
      />
      <PageBody measure className="mx-auto" data-botcheck>
        <h1 className="sr-only">{tx('title')}</h1>
        <PageSection>
          <p className="text-[14px] leading-snug opacity-85">{tx('intro')}</p>
          <form onSubmit={submit} className="mt-3" data-botcheck-form>
            <div className={comparing ? 'flex flex-col gap-2 sm:flex-row' : 'grid grid-cols-[minmax(0,1fr)_auto] gap-2'}>
              <Field value={first} onChange={setFirst} label={tx('inputLabel')} placeholder={tx('placeholder')} />
              {comparing ? (
                <Field value={second} onChange={setSecond} label={tx('secondLabel')} placeholder={tx('secondPlaceholder')} />
              ) : null}
              <KitButton type="submit" disabled={loading || !first.trim() || (comparing && !second.trim())}>
                {tx(comparing ? 'compare' : 'check')}
              </KitButton>
            </div>
          </form>
          <button
            type="button"
            onClick={() => setComparing((v) => !v)}
            className="-mb-2 mt-1 min-h-11 text-[13px] font-semibold text-white underline underline-offset-4 active:opacity-70"
          >
            {tx(comparing ? 'compareRemove' : 'compareAdd')}
          </button>
        </PageSection>

        {loading ? <Loading /> : null}
        {failed ? (
          <PageSection className="mt-3" role="alert">
            <p className="text-[14px] leading-snug text-white">{tx(PROBLEM_COPY[problem])}</p>
            {problem === 'input' || problem === 'few' ? null : (
              <KitButton variant="quiet" className="mt-3" onClick={() => checks.forEach((c) => c.isError && void c.refetch())}>
                {tx('tryAgain')}
              </KitButton>
            )}
          </PageSection>
        ) : null}
        {!loading && !failed && one.data && vs && two.data ? (
          <BotCheckCompare a={one.data} b={two.data} onOpen={(handle) => open(`@${handle}`)} />
        ) : null}
        {!loading && !failed && one.data && !vs ? (
          <BotCheckResult
            check={one.data}
            single={isPostLink(q)}
            onOpenPost={(p) => open(`x.com/${p.author.handle}/status/${p.id}`)}
          />
        ) : null}

        <PageSection title={tx('howTitle')} className="mt-3">
          <ul className="space-y-2">
            {(['how1', 'how2', 'how3', 'how4'] as const).map((key) => (
              <li key={key} className="flex gap-2 text-[13px] leading-snug opacity-85">
                <span aria-hidden="true" className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: 'var(--tint-accent, currentColor)' }} />
                <span>{tx(key)}</span>
              </li>
            ))}
          </ul>
        </PageSection>
      </PageBody>
    </div>
  );
}
