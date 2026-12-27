/**
 * Token Stage pieces for /creator
 * ===============================
 * The hero's wall of community work, the "Pick a medium" tiles and the tools
 * bento. Each surface is liquid glass and every icon is the active theme's own
 * artwork, so the page belongs to whichever theme is on.
 */
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { ThemedIcon, type ThemeIconKey } from '@/components/app/war/WarHudIcon';
import { DHB_USD_PEG, formatDhb } from '@/hooks/use-ai-quote';
import { IMAGE_MODELS, getImageCostUsd } from '@/constants/image-models.constants';
import { VIDEO_MODELS, getVideoCostUsd } from '@/constants/video-models.constants';
import { MODEL3D_MODELS, getModel3dCostUsd } from '@/constants/model3d-models.constants';
import dehubCoin from '@/assets/dehub-coin.png';
import { useAppTheme } from '@/contexts/ThemeContext';
import { isLightChoice } from '@/lib/theme-light';

export type GalleryItem = { id: string; image_url: string | null; video_url: string | null; created_at: string };

/**
 * The hero's backdrop: a silent loop of Maboroshi before/after swaps (no text in
 * it), dimmed and faded into the page. Phones get a vertical cut. With
 * reduced motion only the still poster shows. Decorative, so hidden from
 * assistive tech.
 */
export function CreatorHeroWall() {
  const { theme, themeChoice } = useAppTheme();
  const isLightTheme = isLightChoice(themeChoice);
  const [phone] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 639px)').matches);
  const [still] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const cut = phone ? '9x16' : '16x9';
  if (theme === 'glass') return null;

  return (
    <div
      aria-hidden
      data-creator-hero-video
      className="pointer-events-none absolute inset-x-0 top-0 z-0 h-[600px] overflow-hidden sm:h-[640px]"
      // Faded out by a mask rather than painted over, so it melts into
      // whatever each theme draws behind the page.
      style={{ WebkitMaskImage: 'linear-gradient(to bottom, #000 55%, transparent)', maskImage: 'linear-gradient(to bottom, #000 55%, transparent)' }}
    >
      {still ? (
        <img src={`/creator-hero/hero-${cut}-poster.jpg`} alt="" className="h-full w-full object-cover" draggable={false} />
      ) : (
        <video
          className="h-full w-full object-cover"
          // Its own first picture: any other one is swapped for it the moment it plays.
          poster={`/creator-hero/hero-${cut}-start.jpg`}
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          disablePictureInPicture
        >
          <source src={`/creator-hero/hero-${cut}.webm`} type="video/webm" />
          <source src={`/creator-hero/hero-${cut}.mp4`} type="video/mp4" />
        </video>
      )}
      {/* Match the scrim to the foreground's theme ink. */}
      <div className="absolute inset-0" style={{ background: isLightTheme
        ? 'radial-gradient(ellipse at 50% 40%, rgba(255,255,255,0.88), rgba(255,255,255,0.96) 75%)'
        : 'radial-gradient(ellipse at 50% 40%, rgba(9,10,11,0.5), rgba(9,10,11,0.88) 75%)' }} />
    </div>
  );
}

/** Cheapest run of each medium, in DHB at the display peg. */
function useStartingPrices() {
  return useMemo(() => {
    const toDhb = (usd: number) => Math.ceil(usd / DHB_USD_PEG);
    const image = Math.min(...Object.values(IMAGE_MODELS).map((m) => getImageCostUsd(m)));
    // Models quoted live carry no list price, so they can't set the "from".
    const video = Math.min(...Object.values(VIDEO_MODELS).map((m) => getVideoCostUsd(m, m.minDuration)).filter((usd) => usd > 0));
    const model3d = Math.min(...Object.values(MODEL3D_MODELS).map((m) => getModel3dCostUsd(m, 'none')));
    return { image: toDhb(image), video: toDhb(video), model3d: toDhb(model3d) };
  }, []);
}

type Medium = 'image' | 'video' | 'audio' | '3d' | 'agents';

/**
 * One tile per medium (a sideways row on phones), each with its theme icon and what it starts
 * at. Picking one switches the composer above and puts the cursor in it.
 */
export function MediumDoors() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const prices = useStartingPrices();
  const [active, setActive] = useState<Medium>('video');

  useEffect(() => {
    const onMode = (e: Event) => setActive((e as CustomEvent<Medium>).detail);
    window.addEventListener('creator:mode-changed', onMode);
    return () => window.removeEventListener('creator:mode-changed', onMode);
  }, []);

  const doors: { id: Medium; icon: ThemeIconKey; label: string; price: string | null; note?: string }[] = [
    { id: 'image', icon: 'images', label: t('creator.navImage'), price: formatDhb(prices.image) },
    { id: 'video', icon: 'videos', label: t('creator.navVideo'), price: formatDhb(prices.video) },
    { id: 'audio', icon: 'audio', label: t('creator.navAudio'), price: null, note: t('creator.doorAudioNote') },
    { id: '3d', icon: 'fractions', label: t('creator.door3d'), price: formatDhb(prices.model3d) },
    { id: 'agents', icon: 'assistant', label: t('creator.navAgents'), price: null, note: t('creator.doorAgentsNote') },
  ];

  const pick = (id: Medium) => {
    if (id === 'agents') {
      navigate('/app/assistant#preset=chat');
      return;
    }
    window.dispatchEvent(new CustomEvent('creator:mode', { detail: id }));
  };

  return (
    <div role="group" aria-label={t('creator.pickMedium')} className="-mx-3 flex gap-2.5 overflow-x-auto px-3 pb-6 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-5 sm:px-0 lg:gap-3">
      {doors.map((door) => (
        <button key={door.id} type="button" data-cr-tile data-cr-door onClick={() => pick(door.id)}
          aria-pressed={door.id !== 'agents' ? active === door.id : undefined}>
          <ThemedIcon icon={door.icon} className="h-10 w-10 object-contain sm:h-12 sm:w-12" />
          <span>
            <span data-cr-tile-title>{door.label}</span>
            <span data-cr-tile-copy className="flex items-center gap-1">
              {door.price ? <><img src={dehubCoin} alt="" className="h-3.5 w-3.5 shrink-0" />{t('creator.fromDhb', { amount: door.price })}</> : door.note}
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}

/**
 * The head of the tools tab: the editor as the big tile, then topping up,
 * agents and the two assistant connectors.
 */
export function CreatorBento() {
  const { t } = useTranslation();
  const tiles: { to: string; icon: ThemeIconKey; title: string; copy: string; wide?: boolean }[] = [
    { to: '/editor', icon: 'tv', title: t('creator.bentoEditorTitle'), copy: t('creator.bentoEditorCopy'), wide: true },
    { to: '/buy', icon: 'buy', title: t('creator.bentoTopUpTitle'), copy: t('creator.bentoTopUpCopy') },
    { to: '/app/agents', icon: 'assistant', title: t('creator.toolAgentFlows'), copy: t('creator.toolAgentFlowsDesc') },
    { to: '/connect/chatgpt', icon: 'command', title: t('creator.insideChatgpt'), copy: t('creator.readChatgptGuide') },
    { to: '/connect/claude', icon: 'features', title: t('creator.insideClaude'), copy: t('creator.readClaudeGuide') },
  ];

  return (
    <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-3">
      {tiles.map((tile) => (
        <Link key={tile.to} to={tile.to} data-cr-tile className={tile.wide ? 'col-span-2 lg:row-span-2' : undefined}>
          <ArrowUpRight aria-hidden data-cr-tile-arrow />
          <ThemedIcon icon={tile.icon} className={tile.wide ? 'h-14 w-14 object-contain lg:h-20 lg:w-20' : 'h-10 w-10 object-contain'} />
          <span>
            <span data-cr-tile-title>{tile.title}</span>
            <span data-cr-tile-copy>{tile.copy}</span>
          </span>
        </Link>
      ))}
    </div>
  );
}
