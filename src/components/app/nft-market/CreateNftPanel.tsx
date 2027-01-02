import { GrowingTextarea } from '@/components/ui/growing-field';
import { GlowTabs } from '@/components/app/page-kit/GlowTabs';
import { lazy, Suspense, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useCreateNftShortcut } from '@/hooks/use-create-nft-shortcut';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { ChevronLeft, ImagePlus, Loader2, Wand2 } from 'lucide-react';
import X from '@/components/ui/cut-icons/close';
import Check from '@/components/ui/cut-icons/check';
import ChevronRight from '@/components/ui/cut-icons/next';
import { AuthContext } from '@/contexts/AuthContext';
import { KitButton, PageEmpty } from '@/components/app/page-kit/PageKit';
import Coins from '@/components/ui/cut-icons/coins';
import Copy from '@/components/ui/cut-icons/copy';
import LinkIcon from '@/components/ui/cut-icons/link';
import Share from '@/components/ui/cut-icons/postshare';
import { ChoiceTile, Tile } from '@/features/post/page/Tile';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import { NftArt, NftCard } from '@/components/app/nft-market/NftCard';
import type { NftSheetTarget } from '@/components/app/nft-market/NftSheet';
import { MINT_LATER_CHAINS, OwnFeeLine, describeCost } from '@/components/app/mint/MintChainSheet';
import { useMintExistingPost } from '@/hooks/use-mint-existing-post';
import { getMintFee, type MintFeeQuoteResponse } from '@/lib/api/dehub';
import { mintPost } from '@/lib/api/dehub/content';
import { FileGoneError } from '@/lib/api/dehub/core';
import { createLogger } from '@/lib/logger';
import { fetchCreations, postCreation, MAX_ROYALTY_TOTAL_BPS, type Creation } from '@/lib/api/dehub/collect';
import { renderTextArt, TEXT_ART_STYLE } from '@/lib/nft/text-art';
import { useFreeImages } from '@/hooks/use-ai-quote';
import { CreateEarnNftForm } from '@/components/app/earn/CreateEarnNftForm';
import { IMAGE_MODELS, type ImageModelKey } from '@/constants/image-models.constants';

// Paying for a picture is the heavier path (wallet, quotes); load it on first use.
const ImagePaywallModal = lazy(() => import('@/components/app/image/ImagePaywallModal').then((m) => ({ default: m.ImagePaywallModal })));
/** The picture model the assistant uses by default. */
const PICTURE_MODEL: ImageModelKey = 'gemini-2.5-flash' in IMAGE_MODELS ? 'gemini-2.5-flash' : Object.keys(IMAGE_MODELS)[0];
/** The words are the brief; the picture should carry them without printing them. */
const picturePrompt = (words: string) => `Square artwork for a collectible NFT, no words or letters in the picture. ${words}`;
import { isSmartWalletSession } from '@/lib/connection-source';
import { getDefaultChainId } from '@/lib/chains/default-chain';
import { formatCount } from '@/lib/format-count';
import { CHAIN_LABEL, MARKET_CHAINS } from '@/lib/market/market-data';
import { cn } from '@/lib/utils';
import { deviceWidth } from '@/lib/media-url';

const createLog = createLogger('CreateNft');

const MAX_ART_BYTES = 42 * 1024 * 1024;
const MAX_SUPPLY = 1_000_000_000;
/** A fraction is the same token split into this many pieces, like a minted post. */
const FRACTION_PIECES = 1000;
const EARN_CHOICES = [0, 250, 500, 1000];
const CHAINS = MINT_LATER_CHAINS.filter((c) => (MARKET_CHAINS as readonly number[]).includes(c.id as number));
const pctLabel = (bps: number) => `${(bps / 100).toFixed(bps % 100 ? 1 : 0)}%`;

/** Normal NFT (1 of 1 or copies) or Fraction (1K pieces to trade). */
export type NftKind = 'nft' | 'fraction';
/** Where the maker opens: the kind choice, or straight on one kind. */
export type NftMakeStart = 'pick' | NftKind;

/** Just made: the "Post it to your feed?" step. */
interface Made {
  tokenId: number;
  name: string;
  image: string | null;
  kind: NftKind;
}

/** A Create-tab NFT not yet on-chain: made again from its saved upload. */
interface Pending {
  tokenId: number;
  chainId: number;
  name: string;
  image: string | null;
}

interface Props {
  /** Open a minted NFT in the market sheet (auction, owner extras, list for sale). */
  onOpen: (target: NftSheetTarget) => void;
  /** Open the maker at once (the + Create menu's "Create NFT"). */
  start?: NftMakeStart | null;
  /** Open straight on the earned NFT maker (the Earn tab's "Make one"). */
  startEarn?: boolean;
  /** Laid out on the create post page: its own work area and side column, straight on the maker. */
  page?: boolean;
  /** Page only: the NFT is made and there is nothing left to choose. */
  onDone?: () => void;
  /** An earned NFT was made: show the Earn tab. */
  onEarnDone?: () => void;
  /** Override for the state gallery. */
  preview?: {
    creations: Creation[];
    making?: boolean;
    kind?: NftKind | null;
    art?: string;
    text?: string;
    made?: boolean;
    quotes?: Record<number, MintFeeQuoteResponse>;
  };
}

/**
 * The NFT market's own Create tab. It opens on your NFTs as market tiles with
 * "New NFT" first; that opens one screen where the art is shown as the tile
 * buyers will see, and copies, resale earnings and the chain sit under it with
 * one button to mint. What is made here is an NFT, not a post: it never shows
 * in feeds.
 *
 * Under the hood it is published off-chain (nftOnly) and then minted with the
 * creator's copies and royalties, so a mint that fails is finished later from
 * its tile without uploading again.
 */
export function CreateNftPanel({ onOpen, start = null, startEarn = false, onEarnDone, page = false, onDone, preview }: Props) {
  useCreateNftShortcut(!preview && start !== 'fraction' && !startEarn);
  const { t } = useTranslation();
  const navigate = useNavigate();
  const auth = useContext(AuthContext);
  const me = String(auth?.walletAddress ?? '').toLowerCase();
  const queryClient = useQueryClient();
  const { mint, isMinting } = useMintExistingPost();
  const fileInput = useRef<HTMLInputElement>(null);

  const [making, setMaking] = useState(!!preview?.making || !!start);
  const [kind, setKind] = useState<NftKind | null>(preview ? (preview.kind !== undefined ? preview.kind : preview.making ? 'nft' : null) : start === 'nft' || start === 'fraction' ? start : null);
  const [made, setMade] = useState<Made | null>(preview?.made ? { tokenId: 0, name: 'Neon harbour', image: preview.art ?? null, kind: preview.kind ?? 'nft' } : null);
  const [posting, setPosting] = useState(false);
  // Page: post it to the feed as soon as it is made, instead of asking after.
  const [postToo, setPostToo] = useState(false);
  // "Earned": people get it for joining a group, liking a post or buying a product.
  const [earning, setEarning] = useState(startEarn);
  useEffect(() => { if (startEarn) setEarning(true); }, [startEarn]);
  const [pending, setPending] = useState<Pending | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [art, setArt] = useState<string | null>(preview?.art ?? null);
  const [name, setName] = useState(preview?.making && preview.art ? 'Neon harbour' : '');
  const [description, setDescription] = useState(preview?.text ?? '');
  // Normal NFT: "1 of 1", or "Set number of copies" and type the amount.
  const [setCopies, setSetCopies] = useState(false);
  const [copiesText, setCopiesText] = useState('');
  const [earnBps, setEarnBps] = useState(500);
  const defaultChain = CHAINS.some((c) => c.id === getDefaultChainId()) ? (getDefaultChainId() as number) : (CHAINS[0]?.id as number);
  const [chainId, setChainId] = useState<number>(defaultChain);
  const [uploading, setUploading] = useState(false);
  // "Make a picture from my words": free starter images first, else the usual paywall.
  const [drawing, setDrawing] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [pictureModel, setPictureModel] = useState<ImageModelKey>(PICTURE_MODEL);
  const freeImages = useFreeImages(preview ? null : me || null);
  const freeModel = freeImages.remaining > 0
    ? (freeImages.models.find((m) => m === 'gemini-3.1-flash-image' && m in IMAGE_MODELS) ?? freeImages.models.find((m) => m in IMAGE_MODELS))
    : undefined;
  const [openRow, setOpenRow] = useState<'copies' | 'earn' | 'chain' | null>(null);

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setArt(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const creations = useQuery({
    queryKey: ['nft-creations', me],
    queryFn: fetchCreations,
    enabled: !preview && !!me,
    staleTime: 15_000,
    // A mint that was just sent lands within a minute; keep the list honest.
    refetchInterval: (q) => ((q.state.data as { items: Creation[] } | undefined)?.items.some((c) => c.minting) ? 10_000 : false),
  });
  const items = preview?.creations ?? creations.data?.items ?? [];

  const quotes = useQueries({
    queries: CHAINS.map((c) => ({
      queryKey: ['mint-fee', c.id],
      queryFn: () => getMintFee(c.id as number),
      enabled: making && !preview,
      staleTime: 55_000,
      refetchInterval: making && !preview ? 60_000 : (false as const),
    })),
  });
  const sponsored = isSmartWalletSession();
  const costOf = (id: number) => {
    const i = CHAINS.findIndex((c) => c.id === id);
    const q = preview?.quotes?.[id] ?? quotes[i]?.data;
    return q ? describeCost(q, preview ? true : sponsored, t) : null;
  };

  const busy = uploading || isMinting || drawing;
  const typedCopies = Number(copiesText.replace(/[^\d]/g, ''));
  const copies = kind === 'fraction'
    ? FRACTION_PIECES
    : setCopies ? (Number.isInteger(typedCopies) && typedCopies >= 1 && typedCopies <= MAX_SUPPLY ? typedCopies : null) : 1;
  const text = description.trim();
  // A picture, some words, or both.
  const ready = !!copies && earnBps <= MAX_ROYALTY_TOTAL_BPS && (pending ? true : !!file || text.length > 0 || !!preview);
  // No title typed: the first words of the text, or "Untitled".
  const finalName = name.trim() || text.split(/\r?\n/)[0].slice(0, 60).trim() || t('nftCreate.untitled', { defaultValue: 'Untitled' });
  const chainName = CHAINS.find((c) => c.id === chainId)?.name ?? CHAIN_LABEL[chainId] ?? '';
  const cost = costOf(chainId);
  const copiesLabel = kind === 'fraction'
    ? t('nftCreate.fractionPieces', { pieces: formatCount(FRACTION_PIECES), defaultValue: '{{pieces}} fractions' })
    : copies === 1
      ? t('collect.oneOfOne', { defaultValue: '1 of 1' })
      : t('collect.copiesPill', { copies: formatCount(copies ?? 0), defaultValue: '{{copies}} copies' });

  const reset = () => {
    setFile(null);
    setArt(null);
    setName('');
    setDescription('');
    setSetCopies(false);
    setCopiesText('');
    setEarnBps(500);
    setPending(null);
    setOpenRow(null);
  };

  const startNew = () => {
    if (!me && !preview) { auth?.openLoginModal?.(); return; }
    reset();
    setKind(null);
    setMade(null);
    setChainId(defaultChain);
    setMaking(true);
  };

  const backToGrid = () => {
    reset();
    setMade(null);
    // The page has no grid behind it: it is ready for the next one, or done.
    if (page) { setKind('nft'); setPostToo(false); if (made) onDone?.(); return; }
    setKind(null);
    setMaking(false);
  };

  const finish = (c: Creation) => {
    reset();
    setMade(null);
    setKind(c.creationKind ?? 'nft');
    setSetCopies(c.creationKind !== 'fraction' && c.supply > 1);
    setCopiesText(String(c.supply));
    setPending({ tokenId: c.tokenId, chainId: c.chainId, name: c.name, image: c.image });
    setName(c.name);
    setArt(c.image);
    setChainId(CHAINS.some((x) => x.id === c.chainId) ? c.chainId : defaultChain);
    setMaking(true);
  };

  const pick = async (f: File | undefined) => {
    if (!f) return;
    if (!f.type.startsWith('image/')) {
      toast.error(t('nftCreate.imageOnly', { defaultValue: 'Pick a picture or GIF. Add video, music or files as owner extras after minting.' }));
      return;
    }
    if (f.size > MAX_ART_BYTES) {
      toast.error(t('nftCreate.tooBig', { defaultValue: 'That file is over 42 MB' }));
      return;
    }
    // Copied now: a gallery or cloud folder on a phone can take the file back
    // while the name and copies are being filled in.
    const bytes = await f.arrayBuffer().catch(() => null);
    if (!bytes?.byteLength) {
      createLog.error('Picked file could not be read', { type: f.type, size: f.size });
      toast.error(new FileGoneError().message);
      return;
    }
    setFile(new File([bytes], f.name, { type: f.type }));
  };

  /** Turn the generated picture into the NFT's art, as if it had been picked. */
  const takePicture = async (url: string) => {
    let blob: Blob;
    try {
      blob = await (await fetch(url)).blob();
    } catch {
      const { outsideImage } = await import('@/lib/outside-image');
      blob = await (await fetch(outsideImage(url))).blob();
    }
    const type = blob.type.startsWith('image/') ? blob.type : 'image/png';
    setFile(new File([blob], `nft-picture.${type.split('/')[1] || 'png'}`, { type }));
  };

  const draw = async (pay: { txHash?: string; useFree?: boolean; model: string }) => {
    if (!text || preview) return;
    setPayOpen(false);
    setDrawing(true);
    try {
      const { generateImage } = await import('@/lib/creator/generationEngine');
      const url = await generateImage({ prompt: picturePrompt(text), model: pay.model, aspectRatio: '1:1', ...(pay.txHash ? { txHash: pay.txHash } : { useFree: true }) });
      await takePicture(url);
      if (pay.useFree) void freeImages.refetch();
    } catch (e) {
      toast.error((e as Error)?.message || t('nftCreate.pictureFailed', { defaultValue: 'Could not make the picture. Try again.' }));
    } finally {
      setDrawing(false);
    }
  };

  const makePicture = () => {
    if (!text || busy || preview) return;
    if (!me) { auth?.openLoginModal?.(); return; }
    if (freeModel) void draw({ useFree: true, model: freeModel });
    else setPayOpen(true);
  };

  const confirm = async () => {
    if (!ready || busy || !copies || preview) return;
    const edition = { supply: copies, royalties: me && earnBps > 0 ? [{ address: me, bps: earnBps }] : [] };
    let tokenId = pending?.tokenId ?? null;
    const madeName = pending?.name ?? finalName;
    let madeImage = art;
    try {
      if (tokenId == null) {
        if (!me || (!file && !text)) return;
        setUploading(true);
        // Words only: they are drawn on a card that becomes the art.
        const upload = file ?? await renderTextArt(text);
        if (!file) madeImage = URL.createObjectURL(upload);
        const res = await mintPost({
          name: madeName,
          description: text,
          postType: 'feed-images',
          chainId,
          category: [],
          minterAddress: me,
          mintOptOut: true,
          nftOnly: true,
          creationKind: kind === 'fraction' ? 'fraction' : 'nft',
          files: [upload],
          idempotencyKey: crypto.randomUUID(),
        } as Parameters<typeof mintPost>[0]);
        tokenId = Number(res.createdTokenId);
        setUploading(false);
        // From here the upload is safe: a failed mint is finished from its tile.
        setPending({ tokenId, chainId, name: madeName, image: madeImage });
        void queryClient.invalidateQueries({ queryKey: ['nft-creations', me] });
      }
      const ok = await mint(tokenId, chainId, chainId, edition);
      if (ok) {
        reset();
        if (page && postToo) {
          await postCreation(tokenId).then(
            () => toast.success(t('nftCreate.posted', { defaultValue: 'Posted to your feed' })),
            (e) => toast.error((e as Error)?.message || t('nftCreate.postFailed', { defaultValue: 'Could not post it. Try again.' })),
          );
          onDone?.();
          return;
        }
        // Made. Posting it is the person's choice, asked next.
        setMade({ tokenId, name: madeName, image: madeImage, kind: kind ?? 'nft' });
      }
    } catch (e) {
      setUploading(false);
      createLog.error((e as Error)?.message || 'Create NFT failed', {
        step: tokenId == null ? 'upload' : 'mint', chainId, type: file?.type ?? 'text', size: file?.size ?? 0, online: navigator.onLine,
      }, e);
      toast.error((e as Error)?.message || t('nftCreate.failed', { defaultValue: 'Could not create the NFT' }));
    } finally {
      void queryClient.invalidateQueries({ queryKey: ['nft-creations', me] });
      void queryClient.invalidateQueries({ queryKey: ['nft-market'] });
    }
  };

  const postIt = async () => {
    if (!made || posting || preview) return;
    setPosting(true);
    try {
      await postCreation(made.tokenId);
      const id = made.tokenId;
      toast.success(t('nftCreate.posted', { defaultValue: 'Posted to your feed' }), {
        action: { label: t('nftCreate.viewPost', { defaultValue: 'View' }), onClick: () => navigate(`/app/post/${id}`) },
      });
      void queryClient.invalidateQueries({ queryKey: ['nft-creations', me] });
      backToGrid();
    } catch (e) {
      toast.error((e as Error)?.message || t('nftCreate.postFailed', { defaultValue: 'Could not post it. Try again.' }));
    } finally {
      setPosting(false);
    }
  };

  if (!me && !preview) {
    return (
      <PageEmpty
        icon="nfts"
        title={t('nftCreate.signIn', { defaultValue: 'Sign in to create an NFT' })}
        action={<KitButton onClick={() => auth?.openLoginModal?.()}>{t('nftMarket.signInToTradeCta', { defaultValue: 'Sign in to trade' })}</KitButton>}
      />
    );
  }

  if (earning) {
    return (
      <CreateEarnNftForm
        onBack={() => { setEarning(false); if (startEarn) backToGrid(); }}
        onDone={() => { setEarning(false); backToGrid(); onEarnDone?.(); }}
      />
    );
  }

  if (!making) {
    return (
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5" data-nft-create data-nft-creations>
        <button
          type="button"
          data-page-bento
          data-nft-create-new
          onClick={startNew}
          className="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-xl bg-zinc-900 text-white transition-transform active:scale-[0.98]"
        >
          <ThemedIcon icon="nfts" alt="" className="h-10 w-10 object-contain" />
          <span className="text-[12px] font-semibold">{t('nftCreate.newNft', { defaultValue: 'New NFT' })}</span>
        </button>
        {creations.isLoading && !preview
          ? Array.from({ length: 5 }, (_, i) => <span key={i} className="aspect-square rounded-xl theme-skeleton" />)
          : items.map((c) => (
            <div key={c.tokenId} data-nft-creation={c.minted ? 'minted' : c.minting ? 'minting' : 'pending'} className="min-w-0">
              <NftCard
                compact
                name={c.name}
                image={c.image}
                chainId={c.chainId}
                priceLabel={
                  c.minted
                    ? (c.creationKind === 'fraction' ? t('nftCreate.fractionPieces', { pieces: formatCount(FRACTION_PIECES) }) : c.supply === 1 ? t('collect.oneOfOne', { defaultValue: '1 of 1' }) : t('collect.copiesPill', { copies: formatCount(c.supply), defaultValue: '{{copies}} copies' }))
                    : c.minting ? t('nftCreate.minting', { defaultValue: 'Minting…' }) : t('nftCreate.finish', { defaultValue: 'Finish minting' })
                }
                dimmed={c.minting}
                onClick={() => {
                  if (c.minted && c.contract) onOpen({ chainId: c.chainId, contract: c.contract, tokenId: String(c.tokenId), standard: 'erc1155', name: c.name, image: c.image });
                  else if (!c.minting && !busy) finish(c);
                }}
              />
            </div>
          ))}
      </div>
    );
  }

  const earnText = earnBps > 0 ? pctLabel(earnBps) : t('collect.noRoyalty', { defaultValue: 'Nothing' });
  const chainIcon = CHAINS.find((c) => c.id === chainId)?.icon;
  // One setting row open at a time; it opens in place under its row.
  const row = (id: 'copies' | 'earn' | 'chain', label: string, value: ReactNode, body: ReactNode) => {
    const open = openRow === id;
    return (
      <div data-nft-create-row={id} className="border-b border-white/[0.08] last:border-b-0">
        <button
          type="button"
          disabled={busy}
          aria-expanded={open}
          onClick={() => setOpenRow(open ? null : id)}
          className="flex h-[52px] w-full items-center justify-between gap-3 px-4 text-left text-[15px] text-white disabled:opacity-60"
        >
          <span className="min-w-0 truncate">{label}</span>
          <span className="flex shrink-0 items-center gap-1.5 text-white/85">
            {value}
            <ChevronRight className={cn('h-4 w-4 text-white/60 transition-transform duration-200', open && 'rotate-90')} />
          </span>
        </button>
        <div className={cn('grid transition-[grid-template-rows] duration-200 ease-out', open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}>
          <div className="min-h-0 overflow-hidden">
            <div className="px-4 pb-3">{body}</div>
          </div>
        </div>
      </div>
    );
  };

  // Back from the form goes to the kind choice; from there (or a pending
  // finish) back to your NFTs.
  const back = () => {
    if (busy) return;
    if (made || pending || !kind) backToGrid();
    else setKind(null);
  };
  const backLink = (
    <button
      type="button"
      onClick={back}
      className="mb-3 flex items-center gap-1 text-[13px] font-medium text-white/70"
    >
      <ChevronLeft className="h-4 w-4" />
      {made || !kind || pending
        ? t('nftCreate.yours', { defaultValue: 'Your NFTs' })
        : t('nftCreate.back', { defaultValue: 'Back' })}
    </button>
  );
  const textCard = (words: string) => (
    <span data-keep-dark data-nft-text-art className="absolute inset-0 flex items-center px-[9%]" style={TEXT_ART_STYLE}>
      <span className="line-clamp-[9] whitespace-pre-wrap break-words text-[clamp(18px,4.2vw,34px)] font-bold leading-[1.25]">{words}</span>
    </span>
  );

  // 1. What to make.
  if (!kind && !made) {
    const choice = (id: NftKind, icon: 'nfts' | 'fractions', title: string, hint: string) => (
      <button
        type="button"
        data-nft-kind={id}
        onClick={() => setKind(id)}
        className="flex min-h-[72px] w-full items-center gap-3 border-b border-white/[0.08] px-4 py-3 text-left last:border-b-0 [@media(hover:hover)]:hover:bg-white/[0.04] active:opacity-85"
      >
        <ThemedIcon icon={icon} alt="" className="h-10 w-10 shrink-0 object-contain" />
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold text-white">{title}</span>
          <span className="mt-0.5 block text-[13px] leading-snug text-white/60">{hint}</span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-white/35" />
      </button>
    );
    return (
      <div data-nft-create data-nft-create-making data-step="kind" className="mx-auto w-full max-w-[560px]">
        {backLink}
        <h2 className="px-1 pb-3 text-2xl font-bold leading-tight tracking-tight text-white">
          {t('nftCreate.kindTitle', { defaultValue: 'Create NFT' })}
        </h2>
        <div data-nft-create-panel className="overflow-hidden rounded-2xl border border-white/[0.09] bg-white/[0.05]">
          {choice('nft', 'nfts', t('nftCreate.kindNft', { defaultValue: 'Normal NFT' }), t('nftCreate.kindNftHint', { defaultValue: '1 of 1, or as many copies as you like' }))}
          {choice('fraction', 'fractions', t('nftCreate.kindFraction', { defaultValue: 'Fraction' }), t('nftCreate.kindFractionHint', { defaultValue: 'Split into 1K pieces people can buy and sell' }))}
          <button
            type="button"
            data-nft-kind="earn"
            onClick={() => setEarning(true)}
            className="flex min-h-[72px] w-full items-center gap-3 border-b border-white/[0.08] px-4 py-3 text-left last:border-b-0 [@media(hover:hover)]:hover:bg-white/[0.04] active:opacity-85"
          >
            <ThemedIcon icon="nfts" alt="" className="h-10 w-10 shrink-0 object-contain" />
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold text-white">{t('earnNft.kind', { defaultValue: 'Earned NFT' })}</span>
              <span className="mt-0.5 block text-[13px] leading-snug text-white/60">{t('earnNft.kindHint', { defaultValue: 'Free for people who join your group, like a post or buy a product' })}</span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-white/35" />
          </button>
        </div>
        <p className="mt-2.5 px-1 text-[12px] text-white/50">
          {t('nftCreate.notPosted', { defaultValue: 'It is not posted to your feed. You can post it after it is made.' })}
        </p>
      </div>
    );
  }

  // 3. Made: post it or not.
  if (made) {
    return (
      <div data-nft-create data-nft-create-making data-step="made" className="mx-auto w-full max-w-[920px]">
        {backLink}
        <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:items-center md:gap-8">
          <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-white/5">
            {made.image ? <NftArt width={deviceWidth(440)} src={made.image} alt="" className="h-full w-full" /> : null}
          </div>
          <div className="flex min-w-0 flex-col">
            <div className="px-1 text-[13px] font-medium text-white/60">
              {made.kind === 'fraction'
                ? t('nftCreate.madeFraction', { defaultValue: 'Your fractions are made' })
                : t('nftCreate.madeNft', { defaultValue: 'Your NFT is made' })}
            </div>
            <div className="mt-1 truncate px-1 text-2xl font-bold leading-tight tracking-tight text-white">{made.name}</div>
            <p className="mt-1 px-1 text-[13px] text-white/60">{t('nftCreate.showsSoon', { defaultValue: 'Shows on the market about a minute after minting.' })}</p>
            <div className="mt-6 px-1 text-[17px] font-semibold text-white">{t('nftCreate.postAsk', { defaultValue: 'Post it to your feed?' })}</div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <KitButton variant="quiet" disabled={posting} onClick={backToGrid}>
                {t('nftCreate.notNow', { defaultValue: 'Not now' })}
              </KitButton>
              <KitButton disabled={posting} onClick={() => void postIt()}>
                {posting ? <Loader2 className="h-4 w-4 animate-spin" /> : t('nftCreate.post', { defaultValue: 'Post' })}
              </KitButton>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (page && kind) {
    const pieces = kind === 'fraction' ? FRACTION_PIECES : copies ?? 0;
    const pick2 = (id: NftKind, icon: 'nfts' | 'fractions', title: string, hint: string) => (
      <button type="button" className="cp-nft-kind" data-contrast-solid={kind === id ? '' : undefined} aria-pressed={kind === id} disabled={busy || !!pending} onClick={() => setKind(id)}>
        <span><ThemedIcon icon={icon} alt="" />{kind === id && <Check />}</span>
        <span><b>{title}</b><i>{hint}</i></span>
      </button>
    );
    return (
      <div className="cp-grid" data-nft-create data-nft-create-making data-step="form" data-kind={kind}>
        <div className="cp-work">
          <div className="cp-nft">
            <div className="cp-media cp-nft-art" data-empty={!art && !text || undefined}>
              <button type="button" className="cp-hero-open" data-nft-create-art disabled={busy || !!pending} onClick={() => fileInput.current?.click()} aria-label={t('nftCreate.pickArt', { defaultValue: 'Pick the art' })}>
                {art ? <NftArt width={deviceWidth(440)} src={art} alt="" className="h-full w-full" /> : text ? textCard(text) : (
                  <span className="cp-drop"><ImagePlus />{t('nftCreate.addArt', { defaultValue: 'Add a picture or GIF' })}<small>{t('nftCreate.pickArtOrText', { defaultValue: 'Or just write something: your words become the art' })}</small></span>
                )}
              </button>
              {art && !pending && <button type="button" className="cp-media-close" data-nft-remove-art disabled={busy} onClick={() => { setFile(null); setArt(null); }} aria-label={t('comments.removeImage', { defaultValue: 'Remove image' })}><X /></button>}
              {(art || text) && !pending && (
                <div className="cp-media-bar" data-keep-dark>
                  <button type="button" className="cp-media-tool" disabled={busy} onClick={() => fileInput.current?.click()}><ImagePlus />{art ? t('launchpad.replaceImage', { defaultValue: 'Replace image' }) : t('nftCreate.addPicture', { defaultValue: 'Add picture' })}</button>
                  {text && <button type="button" className="cp-media-tool" disabled={busy} onClick={makePicture}>{drawing ? <Loader2 className="animate-spin" /> : <Wand2 />}{t('createPage.nft.picture', { defaultValue: 'Make a picture from my words' })}</button>}
                </div>
              )}
              <input ref={fileInput} type="file" accept="image/*" className="hidden" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
            </div>
            <div className="cp-nft-kinds">
              {pick2('nft', 'nfts', t('nftCreate.kindNft', { defaultValue: 'Normal NFT' }), t('nftCreate.kindNftHint', { defaultValue: '1 of 1, or as many copies as you like' }))}
              {pick2('fraction', 'fractions', t('nftCreate.kindFraction', { defaultValue: 'Fraction' }), t('nftCreate.kindFractionHint', { defaultValue: 'Split into 1K pieces people can buy and sell' }))}
              <button type="button" className="cp-nft-kind" disabled={busy || !!pending} onClick={() => setEarning(true)}>
                <span><ThemedIcon icon="nfts" alt="" /><ChevronRight /></span>
                <span><b>{t('earnNft.kind', { defaultValue: 'Earned NFT' })}</b><i>{t('earnNft.kindHint', { defaultValue: 'Free for people who join your group, like a post or buy a product' })}</i></span>
              </button>
            </div>
          </div>
          <input className="cp-h1" value={name} disabled={busy || !!pending} onChange={(e) => setName(e.target.value.slice(0, 120))} placeholder={t('nftCreate.namePlaceholder', { defaultValue: 'Name your NFT' })} aria-label={t('nftCreate.name', { defaultValue: 'Title' })} />
          {!pending && <GrowingTextarea className="cp-nft-text" data-nft-create-text rows={3} value={description} disabled={busy} max={360} onValue={(words) => setDescription(words.slice(0, 2000))} placeholder={t('createPage.nft.about', { defaultValue: 'What is it? Write a line about it.' })} aria-label={t('nftCreate.text', { defaultValue: 'Text' })} />}
          {kind === 'fraction' && art && (
            <section>
              <div className="cp-section-head"><h3>{t('createPage.nft.splits', { defaultValue: 'How it splits' })}</h3><span>{copiesLabel}</span></div>
              <div className="cp-media cp-nft-split" aria-hidden><img src={art} alt="" /><i /></div>
            </section>
          )}
        </div>
        <aside className="cp-side">
          <section>
            <div className="cp-section-head"><h3>{t('createPage.nft.setup', { defaultValue: 'Set it up' })}</h3></div>
            <div className="cp-tiles" data-loose>
              {kind === 'fraction' ? (
                <div className="cp-tile" data-on><button type="button" disabled><ThemedIcon icon="fractions" alt="" /><span><i>{t('nftCreate.piecesRow', { defaultValue: 'Pieces' })}</i><b>{formatCount(pieces)}</b></span></button></div>
              ) : (
                <ChoiceTile icon={<Copy />} label={t('nftCreate.copiesRow', { defaultValue: 'Copies' })} value={setCopies ? 'set' : 'one'} offValue="one"
                  options={[{ value: 'one', label: t('collect.oneOfOne', { defaultValue: '1 of 1' }) }, { value: 'set', label: t('nftCreate.setCopies', { defaultValue: 'Set number of copies' }) }]}
                  onChange={(v) => { if (!busy) setSetCopies(v === 'set'); }} />
              )}
              <ChoiceTile icon={chainIcon ? <img src={chainIcon} alt="" /> : <LinkIcon />} label={t('nftCreate.chain', { defaultValue: 'Chain' })} value={String(chainId)} offValue=""
                options={CHAINS.map((c) => { const price = costOf(c.id as number); return { value: String(c.id), label: price ? `${c.name}, ${price.primary}` : c.name }; })}
                shown={chainName}
                onChange={(v) => { if (!busy) setChainId(Number(v)); }} />
              <ChoiceTile icon={<Coins />} label={t('collect.yourRoyaltyShort', { defaultValue: 'You earn on resales' })} value={String(earnBps)} offValue="0"
                options={EARN_CHOICES.map((bps) => ({ value: String(bps), label: bps === 0 ? t('collect.noRoyalty', { defaultValue: 'Nothing' }) : pctLabel(bps) }))}
                onChange={(v) => { if (!busy) setEarnBps(Number(v)); }} />
              <Tile icon={<Share />} label={t('createPage.nft.feed', { defaultValue: 'Post to your feed' })} value={postToo ? t('createPage.on', { defaultValue: 'On' }) : t('createPage.off', { defaultValue: 'Off' })} on={postToo} toggles onClick={() => setPostToo((v) => !v)} />
            </div>
            {kind === 'nft' && setCopies && (
              <input className="cp-field cp-copies" autoFocus inputMode="numeric" value={copiesText} disabled={busy} aria-invalid={!copies} onChange={(e) => setCopiesText(e.target.value.replace(/[^\d]/g, '').slice(0, 10))} aria-label={t('nftCreate.copiesAmount', { defaultValue: 'How many copies' })} placeholder={t('nftCreate.otherPlaceholder', { defaultValue: 'Any number, like 250 or 50000' })} />
            )}
          </section>
          <section>
            <div className="cp-section-head"><h3>{t('createPage.nft.market', { defaultValue: 'On the market' })}</h3></div>
            <div className="cp-share cp-nft-card">
              <span>{art ? <img src={art} alt="" /> : text ? <span data-keep-dark className="cp-nft-words" style={TEXT_ART_STYLE}>{text}</span> : null}</span>
              <div><b>{finalName}</b><i>{copiesLabel}</i><i>{chainName}</i></div>
            </div>
            <p className="cp-note">{t('nftCreate.showsSoon', { defaultValue: 'Shows on the market about a minute after minting.' })}</p>
          </section>
          <div className="cp-end">
            <p className="cp-between cp-cost"><span>{t('createPage.nft.cost', { defaultValue: 'Cost to make it' })}</span><b>{cost?.primary ?? t('mintChain.priceUnavailable', { defaultValue: 'Price unavailable' })}</b></p>
            <button type="button" className="cp-btn cp-main" data-contrast-solid="" disabled={!ready || busy} onClick={() => void confirm()} aria-busy={busy}>
              {busy && !drawing && <Loader2 className="animate-spin" />}
              {pending ? t('nftCreate.finish', { defaultValue: 'Finish minting' }) : kind === 'fraction' ? t('createPage.nft.fractions', { defaultValue: 'Create fractions' }) : t('createPage.nft.create', { defaultValue: 'Create NFT' })}
            </button>
          </div>
        </aside>
        {payOpen ? (
          <Suspense fallback={null}>
            <ImagePaywallModal open={payOpen} onOpenChange={setPayOpen} model={IMAGE_MODELS[pictureModel]} selectedModelKey={pictureModel} onModelChange={setPictureModel} onConfirm={(txHash) => void draw({ txHash, model: pictureModel })} isGenerating={drawing} />
          </Suspense>
        ) : null}
      </div>
    );
  }

  // 2. Picture, words or both, then copies and Generate.
  const generateLabel = kind === 'fraction'
    ? t('nftCreate.generateFractions', { defaultValue: 'Generate fractions' })
    : t('nftCreate.generate', { defaultValue: 'Generate NFT' });
  return (
    <div data-nft-create data-nft-create-making data-step="form" data-kind={kind} className="mx-auto w-full max-w-[920px]">
      {backLink}
      <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-8">
        <div className="relative">
          <button
            type="button"
            data-nft-create-art
            disabled={busy || !!pending}
            onClick={() => fileInput.current?.click()}
            className="relative block aspect-square w-full overflow-hidden rounded-2xl bg-white/5 text-left"
            aria-label={t('nftCreate.pickArt', { defaultValue: 'Pick the art' })}
          >
            {art ? <NftArt width={deviceWidth(440)} src={art} alt="" className="h-full w-full" /> : text ? textCard(text) : (
              <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-4 text-center text-white/60">
                <ImagePlus className="h-7 w-7" />
                <span className="text-[13px]">{t('nftCreate.addArt', { defaultValue: 'Add a picture or GIF' })}</span>
                <span className="text-[12px] text-white/50">{t('nftCreate.pickArtOrText', { defaultValue: 'Or just write something: your words become the art' })}</span>
              </span>
            )}
            {(art || text) && !pending ? (
              <span
                data-on-media
                className="absolute right-3 top-3 rounded-lg px-3 py-1.5 text-[12px] font-semibold backdrop-blur-md"
                style={{ background: 'rgba(0,0,0,0.5)', color: '#fff' }}
              >
                {art ? t('launchpad.replaceImage', { defaultValue: 'Replace image' }) : t('nftCreate.addPicture', { defaultValue: 'Add picture' })}
              </span>
            ) : null}
          </button>
          {/* The chosen picture: X takes it off (back to the words or the empty tile); the tile replaces it. */}
          {art && !pending ? (
            <button
              type="button"
              data-on-media
              data-nft-remove-art
              disabled={busy}
              onClick={() => { setFile(null); setArt(null); }}
              className="absolute left-3 top-3 flex h-8 w-8 items-center justify-center rounded-full backdrop-blur-md"
              style={{ background: 'rgba(0,0,0,0.55)', color: '#fff', border: '1px solid rgba(255,255,255,0.25)' }}
              aria-label={t('comments.removeImage', { defaultValue: 'Remove image' })}
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
          <input ref={fileInput} type="file" accept="image/*" className="hidden" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
        </div>

        <div className="flex min-w-0 flex-col">
          {pending ? (
            <div className="px-1 pb-4 text-2xl font-bold leading-tight tracking-tight text-white">{name}</div>
          ) : (
            <div className="px-1 pb-4">
              <input
                value={name}
                onChange={(e) => setName(e.target.value.slice(0, 120))}
                disabled={busy}
                data-bare-field
                aria-label={t('nftCreate.name', { defaultValue: 'Title' })}
                placeholder={t('nftCreate.namePlaceholder', { defaultValue: 'Name your NFT' })}
                className="w-full box-border !rounded-none !border-0 !bg-transparent !p-0 !shadow-none text-2xl font-bold leading-tight tracking-tight text-white placeholder:text-white/60 focus:outline-none"
              />
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value.slice(0, 2000))}
                disabled={busy}
                rows={6}
                data-nft-create-text
                aria-label={t('nftCreate.text', { defaultValue: 'Text' })}
                placeholder={t('nftCreate.writeSomething', { defaultValue: 'Write something' })}
                className="mt-3 block min-h-[160px] w-full box-border resize-y rounded-xl border border-white/[0.12] bg-white/[0.04] px-3 py-3 text-[16px] leading-[1.45] text-white placeholder:text-white/70 focus:outline-none lg:min-h-[180px] lg:text-[15px]"
              />
              <div className="mt-2 flex items-center justify-between gap-3">
                <KitButton
                  variant="quiet"
                  disabled={!text || busy}
                  onClick={makePicture}
                  className="h-10 px-3 text-[14px]"
                >
                  {drawing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
                  {drawing
                    ? t('nftCreate.makingPicture', { defaultValue: 'Making the picture…' })
                    : file ? t('nftCreate.remakePicture', { defaultValue: 'Make another picture' }) : t('nftCreate.makePicture', { defaultValue: 'Make a picture from this' })}
                </KitButton>
                {freeModel && !drawing ? (
                  <span data-nft-create-note className="shrink-0 text-[12px] text-white/80">{t('nftCreate.freePictures', { left: formatCount(freeImages.remaining), defaultValue: '{{left}} free left' })}</span>
                ) : null}
              </div>
            </div>
          )}

          <div data-nft-create-panel className="overflow-hidden rounded-2xl border border-white/[0.09] bg-white/[0.05]">
            {kind === 'fraction' ? (
              <div data-nft-create-row="copies" className="flex h-[52px] items-center justify-between gap-3 border-b border-white/[0.08] px-4 text-[15px] text-white">
                <span className="min-w-0 truncate">{t('nftCreate.piecesRow', { defaultValue: 'Pieces' })}</span>
                <span className="shrink-0 text-white/85">{copiesLabel}</span>
              </div>
            ) : (
              <div data-nft-create-row="copies" className="border-b border-white/[0.08] px-4 py-3">
                <div className="mb-2 text-[15px] text-white">{t('nftCreate.copiesRow', { defaultValue: 'Copies' })}</div>
                <GlowTabs
                  value={setCopies ? 'set' : 'one'}
                  onChange={(v) => { if (!busy) setSetCopies(v === 'set'); }}
                  tabs={[
                    { id: 'one', label: t('collect.oneOfOne', { defaultValue: '1 of 1' }) },
                    { id: 'set', label: t('nftCreate.setCopies', { defaultValue: 'Set number of copies' }) },
                  ]}
                />
                {setCopies ? (
                  <input
                    autoFocus
                    inputMode="numeric"
                    value={copiesText}
                    onChange={(e) => setCopiesText(e.target.value.replace(/[^\d]/g, '').slice(0, 10))}
                    disabled={busy}
                    aria-label={t('nftCreate.copiesAmount', { defaultValue: 'How many copies' })}
                    placeholder={t('nftCreate.otherPlaceholder', { defaultValue: 'Any number, like 250 or 50000' })}
                    className="mt-2 w-full box-border rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-[16px] tabular-nums text-white placeholder:text-white/40 focus:outline-none lg:text-[15px]"
                    aria-invalid={!copies}
                  />
                ) : null}
              </div>
            )}
            {row('earn', t('collect.yourRoyaltyShort', { defaultValue: 'You earn on resales' }), earnText, (
              <GlowTabs
                value={String(earnBps)}
                onChange={(v) => { if (!busy) setEarnBps(Number(v) as typeof earnBps); }}
                tabs={EARN_CHOICES.map((bps) => ({ id: String(bps), label: bps === 0 ? t('collect.noRoyalty', { defaultValue: 'Nothing' }) : pctLabel(bps) }))}
              />
            ))}
            {row('chain', t('nftCreate.chain', { defaultValue: 'Chain' }), (
              <span className="flex items-center gap-2">
                {chainIcon ? <img src={chainIcon} alt="" className="h-4 w-4 rounded" /> : null}
                {chainName}
              </span>
            ), (
              <div className="flex flex-col" role="radiogroup" aria-label={t('nftCreate.chain', { defaultValue: 'Chain' })}>
                {CHAINS.map((c, i) => {
                  const on = c.id === chainId;
                  const q = quotes[i];
                  const rowCost = costOf(c.id as number);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      disabled={busy}
                      onClick={() => { setChainId(c.id as number); setOpenRow(null); }}
                      className={cn('flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors disabled:opacity-60', on ? 'bg-white/10' : 'hover:bg-white/5')}
                    >
                      <img src={c.icon} alt="" className="h-6 w-6 shrink-0 rounded-md object-cover" />
                      <span className="shrink-0 text-sm font-medium text-white">{c.name}</span>
                      {q?.isLoading && !preview ? (
                        <span className="ml-auto h-4 w-14 rounded theme-skeleton" />
                      ) : (
                        <span className="min-w-0 flex-1 truncate text-right text-xs tabular-nums text-white/80">{rowCost ? rowCost.secondary : t('mintChain.priceUnavailable', { defaultValue: 'Price unavailable' })}</span>
                      )}
                      <span className="flex w-5 shrink-0 justify-center">{on ? <Check className="h-4 w-4 text-white" /> : null}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
          <OwnFeeLine chainId={preview || sponsored ? chainId : null} className="mt-2.5 px-1" />
          <p data-nft-create-note className="mt-2.5 px-1 text-[12px] text-white/80">
            {cost?.secondary ? `${cost.secondary}. ` : ''}{t('nftCreate.showsSoon', { defaultValue: 'Shows on the market about a minute after minting.' })}
          </p>

          {payOpen ? (
            <Suspense fallback={null}>
              <ImagePaywallModal
                open={payOpen}
                onOpenChange={setPayOpen}
                model={IMAGE_MODELS[pictureModel]}
                selectedModelKey={pictureModel}
                onModelChange={setPictureModel}
                onConfirm={(txHash) => void draw({ txHash, model: pictureModel })}
                isGenerating={drawing}
              />
            </Suspense>
          ) : null}
          <KitButton disabled={!ready || busy} onClick={() => void confirm()} className="mt-5 w-full">
            {busy && !drawing ? <Loader2 className="h-4 w-4 animate-spin" /> : cost
              ? t('nftCreate.generateWithCost', { defaultValue: '{{label}} · {{cost}}', label: generateLabel, cost: cost.primary })
              : generateLabel}
          </KitButton>
        </div>
      </div>
    </div>
  );
}
