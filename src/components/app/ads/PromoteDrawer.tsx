/** Make an ad: add a picture, add a link, choose a budget, pay. */
import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ImagePlus, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Switch } from '@/components/ui/switch';
import { KitButton, PageEmpty } from '@/components/app/page-kit/PageKit';
import { AdCropDialog } from '@/components/app/ads/AdCropDialog';
import { AdPicture } from '@/components/app/ads/AdPicture';
import { AdSizes } from '@/components/app/ads/AdSizes';
import { AdTopUpPanel } from '@/components/app/ads/AdTopUpPanel';
import { FieldError } from '@/components/app/ads/FieldError';
import { SponsoredAdCard } from '@/components/app/cards/SponsoredAdCard';
import { TokenAmount } from '@/components/app/DhbAmount';
import { useAuth } from '@/contexts/AuthContext';
import { uploadAdArt, useAbTestsReady, useAdAccount, useCreateCampaign, useCreateCreative, useEnsureAdAccount, useUpdateCampaign, useUpdateCreative } from '@/hooks/use-ads';
import { getMyPosts } from '@/lib/api/dehub/feed';
import type { DeHubNFT } from '@/lib/api/dehub/types';
import { dehubLinkFor, shareOrigin } from '@/lib/dehub-links';
import { buildFeedImageUrls, buildVideoUrl } from '@/lib/media-url';
import { adLink } from '@/lib/ads/ad-media';
import { SMALL_SIDE, shapeOf, type AdShapeId } from '@/lib/ads/ad-shapes';
import { DAILY_BUDGETS, RUN_DAYS, TOKENS_PER_USD, postAd, stillOwed, type AdArt } from '@/lib/ads/manager';
import { rememberPendingAd } from '@/lib/ads/pending-ad';
import { spreadBudget, viewsFor } from '@/lib/ads/plan';
import { AD_CPM_USD, formatCompact, type AdCampaign, type AdCreative, type ServedAd } from '@/lib/ads/povr';
import './ads-manager.css';

const DAY = 86_400_000;
const money = (usd: number) => `$${Number(usd.toFixed(2))}`;
const isPublic = (post: DeHubNFT) => !post.isHidden && !post.is_ppv && !post.is_locked;

export interface PromoteDraft { campaign: AdCampaign; creative?: AdCreative }

export function PromoteDrawer({ onClose, onLaunched, draft, budget }: {
  onClose: () => void;
  onLaunched: () => void;
  /** An ad that was started before, to carry on with. */
  draft?: PromoteDraft;
  /** A whole budget picked on /advertise. */
  budget?: number;
}) {
  const { t } = useTranslation();
  const { walletAddress, user } = useAuth();
  const planned = budget ? spreadBudget(budget) : null;
  const runs = draft?.campaign.end_at ? Math.max(1, Math.round((Date.parse(draft.campaign.end_at) - Date.parse(draft.campaign.start_at)) / DAY)) : null;
  const [open, setOpen] = useState(true);
  const [art, setArt] = useState<AdArt | null>(draft?.creative ?? null);
  /** The picture as it was picked, so every crop starts from the whole of it. */
  const [original, setOriginal] = useState<File | null>(null);
  const [cropping, setCropping] = useState<AdShapeId | null>(null);
  const [post, setPost] = useState(false);
  const [words, setWords] = useState(draft?.creative?.headline ?? '');
  const [link, setLink] = useState(draft?.creative?.cta_url ?? (user?.username ? `${shareOrigin()}/${user.username}` : ''));
  const [daily, setDaily] = useState(planned?.daily ?? (draft ? Number(draft.campaign.daily_budget_usd) : 10));
  const [days, setDays] = useState(planned?.days ?? runs ?? 7);
  const [testing, setTesting] = useState(draft?.campaign.ab_test ?? false);
  const [other, setOther] = useState<{ headline: string; art: AdArt | null }>({ headline: '', art: null });
  const [working, setWorking] = useState<'art' | 'other' | 'launch' | null>(null);
  const [problem, setProblem] = useState('');
  const [tried, setTried] = useState(false);
  const [owed, setOwed] = useState(0);
  const [paying, setPaying] = useState(false);

  const posts = useQuery({ queryKey: ['ads', 'my-posts', walletAddress], queryFn: () => getMyPosts(1, 30), enabled: !!walletAddress && !art });
  const account = useAdAccount();
  const abReady = useAbTestsReady();
  const ensureAccount = useEnsureAdAccount();
  const createCampaign = useCreateCampaign();
  const createCreative = useCreateCreative();
  const updateCampaign = useUpdateCampaign();
  const updateCreative = useUpdateCreative();

  const button = post ? t('ads.seePost', 'See post') : draft?.creative?.cta_label || t('ads.learnMore');
  const total = Math.round(daily * days * 100) / 100;
  const address = adLink(link);
  const versionB = other.art ?? art;
  const missing = {
    link: address === null ? t('ads.needLink', 'Add the link people open when they tap your ad.')
      : address === false ? t('ads.badLink', "This link doesn't work. Try one like https://example.com.") : '',
    words: art?.kind === 'text' && !words.trim() ? t('ads.needWords', 'This post has no picture, so your ad needs a few words.') : '',
    other: testing && !(other.art || (other.headline.trim() && other.headline.trim() !== words.trim()))
      ? t('ads.needOther', 'Give version B a different picture or different words.') : '',
  };

  // The ad is saved the moment it has a picture. Saves run one after the other,
  // and a retry carries on with what is there, so there is never a second ad.
  const made = useRef<{ campaign?: string; a?: string; b?: string }>({ campaign: draft?.campaign.id, a: draft?.creative?.id });
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const save = (next: AdArt, seen: { link: string; headline: string; post: boolean }) => {
    const run = async () => {
      const cta_url = adLink(seen.link) || null;
      const headline = seen.headline.trim();
      const plan = {
        name: headline || draft?.campaign.name || t('ads.adFrom', { defaultValue: 'Ad from {{date}}', date: new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) }),
        daily_budget_usd: daily, total_budget_usd: total, cta_url, targeting: draft?.campaign.targeting ?? {},
        end_at: new Date(Date.now() + days * DAY).toISOString(), ...(abReady ? { ab_test: testing } : {}),
      };
      const ad = {
        ...pickArt(next), headline, cta_url,
        cta_label: seen.post ? t('ads.seePost', 'See post') : button,
      };
      const now = made.current;
      if (now.campaign) await updateCampaign.mutateAsync({ id: now.campaign, start_at: new Date().toISOString(), ...plan });
      else {
        await ensureAccount.mutateAsync(undefined);
        now.campaign = (await createCampaign.mutateAsync({ ...plan, objective: 'engagement', status: 'draft', frequency_cap: 4 })).id;
      }
      if (now.a) await updateCreative.mutateAsync({ id: now.a, ...ad });
      else now.a = (await createCreative.mutateAsync({ ...ad, campaign_id: now.campaign })).id;
      return now.campaign;
    };
    const turn = queue.current.then(run, run);
    queue.current = turn.catch(() => undefined);
    return turn;
  };

  const place = (next: AdArt, seen = { link, headline: words, post }) => {
    setArt(next);
    // Saving says what went wrong itself, and Launch tries again.
    void save(next, seen).catch(() => undefined);
  };
  const upload = async (file: File | undefined, where: 'art' | 'other', keep = true) => {
    if (!file || !walletAddress) return;
    setWorking(where);
    setProblem('');
    try {
      const ready = await uploadAdArt(walletAddress, file);
      if (where === 'other') return setOther((now) => ({ ...now, art: ready }));
      if (keep) setOriginal(ready.kind === 'image' && file.type !== 'image/gif' ? file : null);
      place(ready);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : t('ads.uploadFailed'));
    } finally { setWorking(null); }
  };

  const mine = (posts.data?.result ?? []).filter(isPublic).map((item) => ({
    id: String(item.tokenId),
    ad: postAd(item, buildFeedImageUrls(item.imageUrl ? [item.imageUrl] : item.imageUrls, 1080)?.[0], buildVideoUrl(item.tokenId)),
  })).filter(({ ad }) => ad.headline || ad.media_url);
  const choose = ({ id, ad }: (typeof mine)[number]) => {
    const to = dehubLinkFor.post(id);
    setWords(ad.headline);
    setLink(to);
    setPost(true);
    setOriginal(null);
    place(ad, { link: to, headline: ad.headline, post: true });
    // Read the picture itself too, so it can be cropped. Without it the ad still works.
    if (ad.kind === 'image' && ad.media_url) {
      void fetch(ad.media_url).then((answer) => (answer.ok ? answer.blob() : null)).then(async (blob) => {
        if (!blob?.type.startsWith('image/') || blob.type === 'image/gif') return;
        const { width, height } = await createImageBitmap(blob);
        setOriginal(new File([blob], 'post', { type: blob.type }));
        setArt((now) => (now?.media_url === ad.media_url ? { ...now, width, height } : now));
      }).catch(() => undefined);
    }
  };

  const done = () => {
    rememberPendingAd(null);
    toast.success(t('ads.launched', 'Your ad is in. It starts once we have checked it.'));
    onLaunched();
    setOpen(false);
  };
  const launch = async () => {
    if (!art) return;
    if (missing.link || missing.words || missing.other) return setTried(true);
    setWorking('launch');
    try {
      const campaign = await save(art, { link, headline: words, post });
      if (testing) {
        const b = {
          ...pickArt(versionB!), headline: other.headline.trim() || words.trim(),
          cta_url: address || null, cta_label: button,
        };
        if (made.current.b) await updateCreative.mutateAsync({ id: made.current.b, ...b });
        else made.current.b = (await createCreative.mutateAsync({ ...b, campaign_id: campaign })).id;
      }
      const balance = Number((await account.refetch()).data?.balance_usd ?? 0);
      if (balance >= total) {
        await updateCampaign.mutateAsync({ id: campaign, status: 'pending_review' });
        return done();
      }
      const usd = stillOwed({ total_budget_usd: total, spent_usd: 0 }, balance);
      rememberPendingAd({ id: campaign, status: 'pending_review', usd });
      setOwed(usd);
    } catch { /* Each step says what went wrong itself. */ } finally { setWorking(null); }
  };
  const paid = () => updateCampaign.mutate({ id: made.current.campaign!, status: 'pending_review' }, { onSuccess: done });
  const later = () => { rememberPendingAd(null); setOpen(false); };

  const busy = !!working || paying;
  const close = (next: boolean) => {
    if (next || busy || cropping) return;
    if (art && !owed) void save(art, { link, headline: words, post }).catch(() => undefined);
    if (art) toast(t('ads.keptDraft', 'Saved as a draft. Open it any time to pay and start.'));
    if (owed) rememberPendingAd(null);
    setOpen(false);
  };

  const preview: ServedAd | null = art && {
    serveId: 'preview', token: '', campaignId: '', creativeId: '', kind: art.kind, mediaUrl: art.media_url, thumbnailUrl: art.thumbnail_url,
    headline: words.trim(), body: null, ctaLabel: button, ctaUrl: address || null,
    advertiser: walletAddress ?? '', advertiserWallet: walletAddress ?? undefined, width: art.width, height: art.height, durationSeconds: art.duration_seconds,
  };
  const small = art?.kind === 'image' && !!art.width && !!art.height && Math.min(art.width, art.height) < SMALL_SIDE;
  const picker = (label: string, className: string, where: 'art' | 'other' = 'art') => (
    <label className={className} data-busy={working === where || undefined}>
      {working === where ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <ImagePlus className="size-5" aria-hidden />}
      <span>{working === where ? t('ads.uploading', 'Uploading...') : label}</span>
      <input type="file" accept="image/*,video/mp4,video/webm,video/quicktime" className="sr-only" disabled={busy}
        onChange={(event) => { if (where === 'art') setPost(false); void upload(event.target.files?.[0], where); event.target.value = ''; }} />
    </label>
  );

  return (
    <>
      <Drawer open={open} dismissible={!cropping} onOpenChange={close} onAnimationEnd={(isOpen) => { if (!isOpen) onClose(); }}>
        <DrawerContent column glass className="max-h-[88dvh]">
          <DrawerHeader className="text-left">
            <DrawerTitle className="text-white">{owed ? t('ads.payTitle', 'Pay for your ad') : t('ads.newAd', 'New ad')}</DrawerTitle>
            <DrawerDescription className="text-white/80">
              {owed ? t('ads.payHint', 'Pay in Tokens or $. Only views use it up, the rest stays in your ads balance.')
                : art ? t('ads.buildHint', { defaultValue: 'This is how people see it between posts. {{amount}} for every 1,000 views.', amount: `$${AD_CPM_USD}` })
                  : t('ads.startHint', 'Start with a picture or a video. That is all your ad needs.')}
            </DrawerDescription>
          </DrawerHeader>
          <div className="overflow-y-auto px-4 pb-6">
            {owed ? (
              <AdTopUpPanel suggestedUsd={owed} onBusyChange={setPaying} onCredited={paid} onCancel={later} cancelLabel={t('ads.payLater', 'Pay later')} />
            ) : !art ? (
              <div className="ads-form text-white">
                {picker(t('ads.addPicture', 'Add a picture or video'), 'ads-drop')}
                <FieldError text={problem} />
                <AdSizes />
                <p className="ads-muted">{t('ads.sizesHint', 'Any size works and is never cut. Square fits best everywhere. Videos up to 100 MB. Keep words and logos away from the edges.')}</p>
                <p className="ads-strong">{t('ads.orPost', 'Or use one of your posts')}</p>
                {posts.isLoading ? (
                  <div className="ads-posts" aria-hidden>
                    {[0, 1, 2, 3].map((n) => <div key={n} className="theme-skeleton aspect-video rounded-xl" />)}
                  </div>
                )
                  : !mine.length ? <PageEmpty icon="ads" title={posts.isError ? t('ads.postsFailed', 'Your posts did not load') : t('ads.noPosts', 'You have no posts yet')}
                    action={posts.isError ? <KitButton onClick={() => void posts.refetch()}>{t('ads.retry')}</KitButton> : undefined} />
                    : (
                      <div className="ads-posts">
                        {mine.map((item) => (
                          <button key={item.id} type="button" disabled={busy} onClick={() => choose(item)}>
                            <AdPicture creative={item.ad} wide />
                            <span className="ads-cut">{item.ad.headline || t('ads.untitledPost', 'Untitled post')}</span>
                          </button>
                        ))}
                      </div>
                    )}
              </div>
            ) : (
              <div className="ads-form text-white">
                <div className="ads-preview"><div className="pointer-events-none">{preview && <SponsoredAdCard ad={preview} />}</div></div>
                {original && <AdSizes value={shapeOf(art.width, art.height)} disabled={busy} onPick={setCropping} />}
                {small && <p role="status" className="ads-muted">{t('ads.smallPicture', { defaultValue: 'This picture is small ({{size}}) and may look blurry. 1080 wide or more looks sharp.', size: `${art.width} x ${art.height}` })}</p>}
                {picker(art.kind === 'text' ? t('ads.addPicture', 'Add a picture or video') : t('ads.changeArt', 'Change picture or video'), 'ads-swap')}
                <FieldError text={problem} />
                <label className="ads-field">
                  <span>{t('ads.linkField', 'Link')}</span>
                  <input value={link} inputMode="url" autoCapitalize="none" placeholder="https://" onChange={(event) => setLink(event.target.value)} aria-invalid={tried && !!missing.link} />
                  <FieldError text={tried && missing.link} />
                </label>
                <label className="ads-field">
                  <span>{art.kind === 'text' ? t('ads.adWords', 'Words on the ad') : t('ads.adWordsOptional', 'Words under it (optional)')}</span>
                  <input value={words} maxLength={90} onChange={(event) => setWords(event.target.value)} aria-invalid={tried && !!missing.words} />
                  <FieldError text={tried && missing.words} />
                </label>
                <div className="ads-field">
                  <span>{t('ads.dailyBudgetWord', 'Daily budget')}</span>
                  <div className="ads-chips" role="group" aria-label={t('ads.dailyBudgetWord', 'Daily budget')}>
                    {withOwn(DAILY_BUDGETS, planned?.daily ?? (draft && Number(draft.campaign.daily_budget_usd))).map((usd) => <button key={usd} type="button" aria-pressed={daily === usd} onClick={() => setDaily(usd)}>{money(usd)}</button>)}
                  </div>
                </div>
                <div className="ads-field">
                  <span>{t('ads.runFor', 'Run for')}</span>
                  <div className="ads-chips" role="group" aria-label={t('ads.runFor', 'Run for')}>
                    {withOwn(RUN_DAYS, planned?.days ?? runs).map((length) => <button key={length} type="button" aria-pressed={days === length} onClick={() => setDays(length)}>{t('ads.daysCount', { count: length, defaultValue: '{{count}} days' })}</button>)}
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
                            <AdPicture creative={art} wide />
                            <p className="ads-version">{t('ads.versionA', 'Version A')} · 50%</p>
                          </div>
                          <div className="min-w-0">
                            <AdPicture creative={versionB} wide />
                            <p className="ads-version">{t('ads.versionB', 'Version B')} · 50%</p>
                          </div>
                        </div>
                        {picker(t('ads.pictureB', 'Picture for version B'), 'ads-swap', 'other')}
                        <label className="ads-field">
                          <span>{t('ads.wordsB', 'Words on version B')}</span>
                          <input value={other.headline} maxLength={90} placeholder={t('ads.wordsBHint', 'Try different words')} onChange={(event) => setOther({ ...other, headline: event.target.value })} />
                        </label>
                        <FieldError text={tried && missing.other} />
                        <p className="ads-muted">{t('ads.winnerHint', 'After 3 days the winner gets all the budget.')}</p>
                      </>
                    )}
                  </div>
                )}
                <div className="ads-total">
                  <span>{t('ads.upToViews', { defaultValue: 'Up to {{views}} views', views: formatCompact(viewsFor(total)) })}</span>
                  <span><b>{money(total)}</b><TokenAmount amount={formatCompact(total * TOKENS_PER_USD)} coinClassName="size-3.5" /></span>
                </div>
                <KitButton disabled={busy} onClick={() => void launch()}>
                  {working === 'launch' ? t('ads.launching', 'Launching...') : t('ads.launchAd', 'Launch ad')}
                </KitButton>
                <FieldError text={tried && (missing.link || missing.words || missing.other)} />
              </div>
            )}
          </div>
        </DrawerContent>
      </Drawer>
      {cropping && original && (
        <AdCropDialog file={original} shape={cropping} onCancel={() => setCropping(null)}
          onApply={(file) => { setCropping(null); void upload(file, 'art', false); }} />
      )}
    </>
  );
}

const pickArt = ({ kind, media_url, thumbnail_url, width, height, duration_seconds }: AdArt): AdArt =>
  ({ kind, media_url, thumbnail_url, width, height, duration_seconds });

/** The usual choices, with the ad's own number among them. */
const withOwn = (usual: readonly number[], own: number | null | undefined) =>
  own ? [...new Set([...usual, own])].sort((a, b) => a - b) : usual;
