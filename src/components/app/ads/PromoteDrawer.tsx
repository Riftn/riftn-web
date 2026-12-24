/** Turn one of your posts into an ad: pick it, set a budget, launch. */
import { useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Switch } from '@/components/ui/switch';
import { KitButton, PageEmpty } from '@/components/app/page-kit/PageKit';
import { AdMoney } from '@/components/app/ads/AdMoney';
import { AdPicture } from '@/components/app/ads/AdPicture';
import { AdSegment } from '@/components/app/ads/AdSegment';
import { AdTopUpPanel } from '@/components/app/ads/AdTopUpPanel';
import { useAuth } from '@/contexts/AuthContext';
import { uploadAdMedia, useAbTestsReady, useAdAccount, useAudienceEstimate, useCreateCampaign, useCreateCreative, useEnsureAdAccount, useUpdateCampaign } from '@/hooks/use-ads';
import { getMyPosts } from '@/lib/api/dehub/feed';
import { dehubLinkFor } from '@/lib/dehub-links';
import { buildFeedImageUrls } from '@/lib/media-url';
import { DAILY_BUDGETS, MIN_PAY_USD, RUN_DAYS, postAd, viewRange, type PostAd } from '@/lib/ads/manager';
import { useAdPayWith } from '@/lib/ads/pay-with';
import { rememberPendingAd } from '@/lib/ads/pending-ad';
import { formatCompact } from '@/lib/ads/povr';
import { useFeedRates } from '@/lib/ads/use-feed-rates';
import './ads-manager.css';

const EVERYONE = {};
interface Picked { id: string; ad: PostAd }

export function PromoteDrawer({ onClose, onLaunched }: { onClose: () => void; onLaunched: () => void }) {
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  const [open, setOpen] = useState(true);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [headline, setHeadline] = useState('');
  const [daily, setDaily] = useState<number>(10);
  const [days, setDays] = useState<number>(7);
  const [testing, setTesting] = useState(false);
  const [other, setOther] = useState<{ headline: string; picture: string | null }>({ headline: '', picture: null });
  const [uploading, setUploading] = useState(false);
  const [payWith, setPayWith] = useAdPayWith();
  const [owed, setOwed] = useState(0);
  const [paying, setPaying] = useState(false);

  const posts = useQuery({ queryKey: ['ads', 'my-posts', walletAddress], queryFn: () => getMyPosts(1, 30), enabled: !!walletAddress });
  const account = useAdAccount();
  const abReady = useAbTestsReady();
  const audience = useAudienceEstimate(EVERYONE, !!picked);
  const rates = useFeedRates(!!picked);
  const ensureAccount = useEnsureAdAccount();
  const createCampaign = useCreateCampaign();
  const createCreative = useCreateCreative();
  const updateCampaign = useUpdateCampaign();

  const total = daily * days;
  const range = viewRange(total, audience.data?.byTier ?? {}, rates.data ?? []);
  const versionB = { headline: other.headline.trim(), picture: other.picture ?? picked?.ad.media_url ?? null };
  const testReady = !testing || (!!versionB.headline && (versionB.headline !== headline.trim() || !!other.picture));

  // What is already saved, so a retry after a failed step never makes a second ad.
  const made = useRef<{ campaign?: string; a?: boolean; b?: boolean }>({});
  const launch = useMutation({
    mutationFn: async (post: Picked) => {
      const link = dehubLinkFor.post(post.id);
      await ensureAccount.mutateAsync(undefined);
      const now = Date.now();
      const plan = {
        name: headline.trim(), daily_budget_usd: daily, total_budget_usd: total, cta_url: link, targeting: EVERYONE,
        end_at: new Date(now + days * 86_400_000).toISOString(), ...(abReady ? { ab_test: testing } : {}),
      };
      if (made.current.campaign) await updateCampaign.mutateAsync({ id: made.current.campaign, ...plan });
      else made.current.campaign = (await createCampaign.mutateAsync({ ...plan, objective: 'engagement', status: 'draft', frequency_cap: 4 })).id;
      const campaign = made.current.campaign;
      const ad = { campaign_id: campaign, cta_label: t('ads.seePost', 'See post'), cta_url: link };
      if (!made.current.a) await createCreative.mutateAsync({ ...ad, kind: post.ad.kind, media_url: post.ad.media_url, headline: headline.trim() });
      made.current.a = true;
      if (testing && !made.current.b) {
        await createCreative.mutateAsync({ ...ad, kind: versionB.picture ? 'image' : 'text', media_url: versionB.picture, headline: versionB.headline });
        made.current.b = true;
      }
      const { data: fresh } = await account.refetch();
      const short = total - Number(fresh?.balance_usd ?? 0);
      if (short <= 0) await updateCampaign.mutateAsync({ id: campaign, status: 'pending_review' });
      return { campaign, short };
    },
    onSuccess: ({ campaign, short }) => {
      if (short <= 0) return done();
      const usd = Math.max(MIN_PAY_USD, Math.ceil(short));
      rememberPendingAd({ id: campaign, status: 'pending_review', usd });
      setOwed(usd);
    },
    // Each step says what went wrong itself.
    onError: () => undefined,
  });

  const done = () => {
    rememberPendingAd(null);
    toast.success(t('ads.launched', 'Your ad is in. It starts once we have checked it.'));
    onLaunched();
    setOpen(false);
  };
  const paid = () => updateCampaign.mutate({ id: made.current.campaign!, status: 'pending_review' }, { onSuccess: done });
  const later = () => {
    rememberPendingAd(null);
    toast(t('ads.keptDraft', 'Saved as a draft. Open it any time to pay and start.'));
    setOpen(false);
  };

  const choose = (post: Picked) => { setPicked(post); setHeadline(post.ad.headline); };
  const upload = async (file: File | undefined) => {
    if (!file || !walletAddress) return;
    setUploading(true);
    try {
      const picture = await uploadAdMedia(walletAddress, file, file.type);
      setOther((now) => ({ ...now, picture }));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('ads.uploadFailed'));
    } finally { setUploading(false); }
  };

  const busy = launch.isPending || paying;
  const mine = (posts.data?.result ?? []).filter((post) => !post.isHidden).map((post) => ({
    id: String(post.tokenId), ad: postAd(post, buildFeedImageUrls(post.imageUrl ? [post.imageUrl] : post.imageUrls, 1080)?.[0]),
  })).filter((post) => post.ad.headline || post.ad.media_url);

  return (
    <Drawer open={open} onOpenChange={(next) => { if (!busy) setOpen(next); }} onAnimationEnd={(isOpen) => { if (!isOpen) onClose(); }}>
      <DrawerContent column glass className="max-h-[88dvh]">
        <DrawerHeader className="text-left">
          <DrawerTitle className="text-white">{owed ? t('ads.payTitle', 'Pay for your ad') : t('ads.promotePost', 'Promote a post')}</DrawerTitle>
          <DrawerDescription className="text-white/80">
            {owed ? t('ads.payHint', 'Pay in Tokens or $. Only views use it up, the rest stays in your ads balance.')
              : picked ? t('ads.promoteBody', 'We show it between posts to people on Riftn.') : t('ads.pickPost', 'Pick the post you want more people to see.')}
          </DrawerDescription>
        </DrawerHeader>
        <div className="overflow-y-auto px-4 pb-6">
          {owed ? (
            <AdTopUpPanel suggestedUsd={owed} onBusyChange={setPaying} onCredited={paid} onCancel={later} cancelLabel={t('ads.payLater', 'Pay later')} />
          ) : !picked ? (
            posts.isLoading ? <div className="flex justify-center py-12 text-white"><Loader2 className="size-6 animate-spin" /></div>
              : !mine.length ? <PageEmpty icon="ads" title={posts.isError ? t('ads.postsFailed', 'Your posts did not load') : t('ads.noPosts', 'You have no posts yet')}
                action={posts.isError ? <KitButton onClick={() => void posts.refetch()}>{t('ads.retry')}</KitButton> : undefined} />
                : (
                  <div className="ads-posts text-white">
                    {mine.map((post) => (
                      <button key={post.id} type="button" onClick={() => choose(post)}>
                        <AdPicture creative={{ ...post.ad, thumbnail_url: null }} wide />
                        <span className="ads-cut">{post.ad.headline || t('ads.untitledPost', 'Untitled post')}</span>
                      </button>
                    ))}
                  </div>
                )
          ) : (
            <div className="ads-form text-white">
              <div className="ads-card-top">
                <AdPicture creative={{ ...picked.ad, thumbnail_url: null }} />
                <label className="ads-field min-w-0 flex-1">
                  <span>{t('ads.adWords', 'Words on the ad')}</span>
                  <input value={headline} maxLength={90} onChange={(event) => setHeadline(event.target.value)} />
                </label>
              </div>
              <AdSegment value={payWith} onChange={setPayWith} label={t('ads.payWith', 'Pay with')} options={[
                { id: 'tokens', label: t('ads.payTokens', 'Pay in Tokens') }, { id: 'usd', label: t('ads.payUsd', 'Pay in $') },
              ]} />
              <div className="ads-field">
                <span>{t('ads.dailyBudgetWord', 'Daily budget')}</span>
                <div className="ads-chips" role="group" aria-label={t('ads.dailyBudgetWord', 'Daily budget')}>
                  {DAILY_BUDGETS.map((usd) => <button key={usd} type="button" aria-pressed={daily === usd} onClick={() => setDaily(usd)}>{payWith === 'tokens' ? formatCompact(usd * 1000) : `$${usd}`}</button>)}
                </div>
              </div>
              <div className="ads-field">
                <span>{t('ads.runFor', 'Run for')}</span>
                <div className="ads-chips" role="group" aria-label={t('ads.runFor', 'Run for')}>
                  {RUN_DAYS.map((length) => <button key={length} type="button" aria-pressed={days === length} onClick={() => setDays(length)}>{t('ads.daysCount', { count: length, defaultValue: '{{count}} days' })}</button>)}
                </div>
              </div>
              {abReady && (
                <div className="ads-test">
                  <label className="ads-between">
                    <span className="ads-strong">{t('ads.testTwo', 'Test two versions')}</span>
                    <Switch checked={testing} onCheckedChange={setTesting} aria-label={t('ads.testTwo', 'Test two versions')} />
                  </label>
                  {testing && (
                    <>
                      <div className="ads-pair">
                        <div className="min-w-0">
                          <AdPicture creative={{ ...picked.ad, thumbnail_url: null }} wide />
                          <p className="ads-version">{t('ads.versionA', 'Version A')} · 50%</p>
                        </div>
                        <div className="min-w-0">
                          <label className="ads-upload">
                            <AdPicture creative={{ kind: versionB.picture ? 'image' : 'text', media_url: versionB.picture, thumbnail_url: null }} wide />
                            <span>{uploading ? <Loader2 className="size-4 animate-spin" /> : t('ads.changePicture', 'Change picture')}</span>
                            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={uploading} onChange={(event) => { void upload(event.target.files?.[0]); event.target.value = ''; }} />
                          </label>
                          <p className="ads-version">{t('ads.versionB', 'Version B')} · 50%</p>
                        </div>
                      </div>
                      <label className="ads-field">
                        <span>{t('ads.wordsB', 'Words on version B')}</span>
                        <input value={other.headline} maxLength={90} placeholder={t('ads.wordsBHint', 'Try different words')} onChange={(event) => setOther({ ...other, headline: event.target.value })} />
                      </label>
                    </>
                  )}
                  <p className="ads-muted">{t('ads.winnerHint', 'After 3 days the winner gets all the budget.')}</p>
                </div>
              )}
              <div className="ads-between">
                <span className="ads-muted">{range ? t('ads.aboutViews', { defaultValue: 'About {{from}} to {{to}} views', from: formatCompact(range[0]), to: formatCompact(range[1]) }) : ' '}</span>
                <b className="ads-inline">{t('ads.totalWord', 'Total')} <AdMoney usd={total} /></b>
              </div>
              <KitButton disabled={launch.isPending || uploading || !headline.trim() || !testReady} onClick={() => launch.mutate(picked)}>
                {launch.isPending ? t('ads.launching', 'Launching...') : t('ads.launchAd', 'Launch ad')}
              </KitButton>
              {!made.current.campaign && <KitButton variant="quiet" disabled={busy} onClick={() => setPicked(null)}>{t('ads.pickOther', 'Pick another post')}</KitButton>}
            </div>
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
