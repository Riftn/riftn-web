/**
 * /gpu: rent a GPU machine with your own network account and make Unreal
 * Engine games on it. The same machines answer to the connector (/connect).
 */
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { SEOHead } from '@/components/SEOHead';
import { LoadFailed } from '@/components/app/LoadFailed';
import { GpuAccounts } from '@/components/app/gpu/GpuAccounts';
import { GpuFreePicture } from '@/components/app/gpu/GpuFreePicture';
import { GpuMachines } from '@/components/app/gpu/GpuMachines';
import { GpuRent } from '@/components/app/gpu/GpuRent';
import { IslandAction, PageBody, PageIsland, PageRowsLoading, PageSection } from '@/components/app/page-kit/PageKit';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import Share from '@/components/ui/cut-icons/share';
import { useAuth } from '@/contexts/AuthContext';
import { isLive, useGpuLinks, useGpuMachines, useGpuText } from '@/hooks/use-gpu';

const PAGE_URL = 'https://riftn.com/gpu';
const OG_IMAGE = 'https://riftn.com/og/gpu.jpg';

export default function GpuPage() {
  const tx = useGpuText();
  const { walletAddress, isAuthenticated, openLoginModal } = useAuth();
  const signedIn = isAuthenticated && !!walletAddress;
  const links = useGpuLinks(), machines = useGpuMachines();
  const newcomer = !signedIn || (!!links.data && !links.data.some((l) => l.connected));

  const live = machines.data?.filter(isLive).length ?? 0;
  // Someone new connects first. After that the accounts are only looked at now and then.
  const accounts = signedIn && (
    <PageSection title={tx('connectTitle')}>
      {links.data ? <GpuAccounts links={links.data} /> : links.isLoadingError ? <LoadFailed onRetry={links.refetch} busy={links.isFetching} /> : <PageRowsLoading rows={1} />}
    </PageSection>
  );

  const share = () => {
    if (navigator.share) return void navigator.share({ url: PAGE_URL, title: tx('metaTitle') }).catch(() => undefined);
    void navigator.clipboard?.writeText(PAGE_URL).then(() => toast.success(tx('copied')));
  };

  return (
    <div className="min-h-screen">
      <SEOHead
        title={tx('metaTitle')} description={tx('metaDescription')} url={PAGE_URL} image={OG_IMAGE}
        jsonLd={{ '@context': 'https://schema.org', '@type': 'WebPage', name: tx('heading'), description: tx('metaDescription'), url: PAGE_URL, image: OG_IMAGE, publisher: { '@type': 'Organization', name: 'Riftn', url: 'https://riftn.com' } }}
      />
      <PageIsland
        className="max-w-2xl mx-auto" back backFallback="/app" icon="gpu" title={tx('title')}
        actions={<IslandAction label={tx('share')} onClick={share}><Share className="h-4 w-4" /></IslandAction>}
      />
      <PageBody measure className="mx-auto">
        {!live && (
          <PageSection>
            <div className="flex items-start gap-3">
              <ThemedIcon icon="gpu" alt="" className="h-14 w-14 shrink-0 object-contain" />
              <div className="min-w-0">
                <h1 className="text-[22px] font-bold leading-tight text-white">{tx('heading')}</h1>
                <p className="mt-1.5 text-[14px] leading-snug opacity-80">{tx('intro')}</p>
              </div>
            </div>
            {!signedIn && (
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" data-kit-button="primary" onClick={() => openLoginModal({ intent: 'signup', path: '/gpu' })}>{tx('signUp')}</button>
                <button type="button" data-kit-button="quiet" onClick={() => openLoginModal({ intent: 'login', path: '/gpu' })}>{tx('signIn')}</button>
              </div>
            )}
          </PageSection>
        )}

        {!!machines.data?.length && (
          <PageSection id="gpu-machines" title={tx(live > 1 ? 'machinesTitle' : 'machineTitle')}><GpuMachines machines={machines.data} /></PageSection>
        )}

        {newcomer && (
          <PageSection title={tx('howTitle')}>
            <ol className="space-y-3">
              {([['how1T', 'how1'], ['how2T', 'how2'], ['how3T', 'how3']] as const).map(([title, body], i) => (
                <li key={title} className="flex gap-3">
                  <span aria-hidden className="w-4 shrink-0 text-[14px] font-semibold tabular-nums opacity-80">{i + 1}</span>
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold leading-snug text-white">{tx(title)}</p>
                    <p className="mt-0.5 text-[13px] leading-snug opacity-80">{tx(body)}</p>
                  </div>
                </li>
              ))}
            </ol>
          </PageSection>
        )}

        {newcomer && accounts}
        {signedIn && links.data && <PageSection title={tx(live ? 'moreTitle' : 'rentTitle')}><GpuRent links={links.data} /></PageSection>}
        {!newcomer && accounts}

        <PageSection title={tx('aiTitle')}>
          <p className="text-[13px] leading-snug opacity-80">{tx('aiBody')}</p>
          <Link to="/connect" data-kit-button="quiet" className="mt-3 inline-flex items-center">{tx('aiButton')}</Link>
        </PageSection>
        {signedIn && <PageSection title={tx('freeTitle')}><GpuFreePicture /></PageSection>}
        <PageSection><p className="text-[12px] leading-snug opacity-80">{tx('trademark')}</p></PageSection>
      </PageBody>
    </div>
  );
}
