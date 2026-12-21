/**
 * /<username>/2026wrapup: someone's year, in the story viewer.
 *
 * Link only for now, and only its owner can open it: the hours and people in
 * it are nobody else's business. Closing it lands on their profile.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { SEOHead } from '@/components/SEOHead';
import { KitButton, PageBody, PageEmpty, PageIsland, PageSection } from '@/components/app/page-kit/PageKit';
import { drawYearCard, shareYearCard } from '@/components/app/stories/year/year-card';
import { yearEntry, yearSlides } from '@/components/app/stories/year/year';
import { useAuth } from '@/contexts/AuthContext';
import { findAffiliateCode } from '@/lib/affiliate';
import { getYourYear } from '@/lib/api/dehub/your-year';
import { buildInviteUrl } from '@/lib/inviteLink';
import { buildAvatarCdnFallbackUrl, buildAvatarUrl } from '@/lib/media-url';
import { personName } from '@/lib/person-name';
import { getBadgeName } from '@/lib/staking-badges';
import { useStoriesStore } from '@/store/storiesStore';

const YEAR = 2026;
const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

export default function YourYearPage() {
  const { username = '' } = useParams();
  const handle = username.replace(/^@/, '');
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user, walletAddress, isLoading: authLoading, connect } = useAuth();
  const me = walletAddress?.toLowerCase() ?? null;
  const own = !!me && (handle.toLowerCase() === user?.username?.toLowerCase() || handle.toLowerCase() === me);
  const waiting = authLoading || (!!me && !user);

  const year = useQuery({
    queryKey: ['your-year', YEAR, me],
    enabled: own,
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const [data, code] = await Promise.all([getYourYear(me!, YEAR, timeZone()), findAffiliateCode(me!).catch(() => null)]);
      return { data, code: code?.code ?? null };
    },
  });

  const name = user ? personName(user) : handle;
  const face = (me && (user?.avatarImageUrl ? buildAvatarUrl(me, user.avatarImageUrl) : buildAvatarCdnFallbackUrl(me))) || null;
  const slides = useMemo(() => {
    if (!own || !year.data || !user) return null;
    const invite = year.data.code ? buildInviteUrl('https://riftn.com', year.data.code, name) : `https://riftn.com/${user.username || me}`;
    return yearSlides(year.data.data, {
      tier: getBadgeName(user.badgeBalance, user.username, { lock: user.badgeLock }),
      hideBadge: user.hideBadgeAndBalance === true,
      invite,
    });
  }, [own, year.data, user, name, me]);

  // Drawn as soon as the numbers are in: a share sheet only opens right inside a tap.
  const card = useRef<Promise<File | null> | null>(null);
  const file = useRef<File | null>(null);
  useEffect(() => {
    const last = slides?.[slides.length - 1];
    if (last?.type !== 'card') return;
    file.current = null;
    const drawing = drawYearCard(last, { name, face, year: YEAR }, t).catch(() => null);
    card.current = drawing;
    void drawing.then(done => { if (card.current === drawing) file.current = done; });
  }, [slides, name, face, t]);

  const openViewer = useStoriesStore(s => s.openViewer);
  const closeViewer = useStoriesStore(s => s.closeViewer);
  const viewer = useStoriesStore(s => s.viewer);
  const [opened, setOpened] = useState(false);
  const leaving = useRef(false);

  useEffect(() => {
    if (!slides || opened || !me) return;
    const share = async () => {
      const ready = file.current ?? await card.current;
      if (!ready) return void toast.error(t('year.shareFailed', { defaultValue: "Couldn't make your card. Try again." }));
      const result = await shareYearCard(ready, t('year.shareText', { year: YEAR, defaultValue: 'My {{year}} on Riftn' }));
      if (result === 'saved') toast.success(t('year.saved', { defaultValue: 'Your card is saved' }));
    };
    const open = (path: string) => {
      leaving.current = true;
      closeViewer();
      navigate(path);
    };
    const author = { address: me, username: user?.username ?? null, displayName: user?.displayName ?? null, avatarImageUrl: user?.avatarImageUrl ?? null };
    openViewer([yearEntry(author, YEAR, slides, { share: () => void share(), open }, t)], 0, { item: 0 });
    setOpened(true);
  }, [slides, opened, me, user, openViewer, closeViewer, navigate, t]);

  useEffect(() => () => closeViewer(), [closeViewer]);
  useEffect(() => {
    if (opened && !viewer && !leaving.current) navigate(`/${handle}`, { replace: true });
  }, [opened, viewer, navigate, handle]);

  const title = t('year.pageTitle', { year: YEAR, defaultValue: 'Your {{year}}' });
  const body = () => {
    if (waiting || (own && !year.isError)) {
      return <div data-page-loading className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-zinc-500" /></div>;
    }
    if (!me) {
      return <PageEmpty icon="trophy" title={t('year.signIn', { year: YEAR, defaultValue: 'Sign in to see your {{year}}' })}
        action={<KitButton onClick={() => void connect()}>{t('myWeek.signInAction', { defaultValue: 'Sign in' })}</KitButton>} />;
    }
    if (!own) {
      return <PageEmpty icon="lock" title={t('year.private', { name: handle, defaultValue: 'Only @{{name}} can open this' })}
        action={user?.username ? <KitButton onClick={() => navigate(`/${user.username}/${YEAR}wrapup`, { replace: true })}>{t('year.seeYours', { defaultValue: 'See yours' })}</KitButton> : undefined} />;
    }
    return <PageEmpty icon="trophy" title={t('year.loadFailed', { defaultValue: "Couldn't load your year" })}
      action={<KitButton variant="quiet" onClick={() => void year.refetch()}>{t('common.retry', { defaultValue: 'Retry' })}</KitButton>} />;
  };

  return (
    <div className="min-h-screen">
      <SEOHead
        title={t('year.seoTitle', { name: handle, year: YEAR, defaultValue: "@{{name}}'s {{year}} on Riftn" })}
        description={t('year.seoDescription', { year: YEAR, defaultValue: 'A look back at {{year}} on Riftn: hours watched, favourite people, the biggest post and more.' })}
        url={`https://riftn.com/${handle}/${YEAR}wrapup`}
        noindex
      />
      <div className="mx-auto max-w-3xl">
        <PageIsland back backFallback={`/${handle}`} icon="trophy" title={title} />
        <PageBody><PageSection>{body()}</PageSection></PageBody>
      </div>
    </div>
  );
}
