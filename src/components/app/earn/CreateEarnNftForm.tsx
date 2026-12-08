import { useContext, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ChevronLeft, ImagePlus, Loader2 } from 'lucide-react';
import Check from '@/components/ui/cut-icons/check';
import { AuthContext } from '@/contexts/AuthContext';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { GlowTabs } from '@/components/app/page-kit/GlowTabs';
import { NftArt } from '@/components/app/nft-market/NftCard';
import { supabase } from '@/integrations/supabase/client';
import { withWalletHeader } from '@/lib/supabase-wallet-client';
import { resolveArticleSlug } from '@/lib/api/dehub/content';
import { createEarnNft, MAX_EARN_COPIES, type EarnAction, type EarnNft } from '@/lib/api/dehub/earn';
import { renderTextArt, TEXT_ART_STYLE } from '@/lib/nft/text-art';
import { EarnNftRow, earnHowLine } from './EarnNft';
import { cn } from '@/lib/utils';

const MAX_ART_BYTES = 42 * 1024 * 1024;
const RESALE_CHOICES = [0, 250, 500, 1000];
const pctLabel = (bps: number) => `${(bps / 100).toFixed(bps % 100 ? 1 : 0)}%`;

interface Target { id: string; name: string; image: string | null }

/** "riftn.com/app/post/123", "/app/post/some-article-slug" or just "123". */
async function postIdFrom(input: string): Promise<string | null> {
  const s = input.trim();
  if (/^\d+$/.test(s)) return s;
  const m = s.match(/\/(?:app\/)?posts?\/([^/?#]+)/);
  if (!m) return null;
  if (/^\d+$/.test(m[1])) return m[1];
  const res = await resolveArticleSlug(decodeURIComponent(m[1]));
  return res ? String(res.tokenId) : null;
}

/**
 * Make an earned NFT: picture (or words), name, how people earn it (join one of
 * your groups, like one of your posts, buy one of your products) and copies.
 * Nothing is minted now; each person who earns it mints their own copy on
 * claim, and we pay that fee.
 */
export function CreateEarnNftForm({ onBack, onDone, preview }: {
  onBack: () => void;
  onDone: () => void;
  preview?: { art?: string; action?: EarnAction; made?: EarnNft };
}) {
  const { t } = useTranslation();
  const auth = useContext(AuthContext);
  const me = String(auth?.walletAddress ?? '').toLowerCase();
  const queryClient = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [art, setArt] = useState<string | null>(preview?.art ?? null);
  const [name, setName] = useState(preview ? 'Early supporter' : '');
  const [words, setWords] = useState('');
  const [action, setAction] = useState<EarnAction>(preview?.action ?? 'join_community');
  const [target, setTarget] = useState<Target | null>(null);
  const [postLink, setPostLink] = useState('');
  const [copiesText, setCopiesText] = useState('100');
  const [royaltyBps, setRoyaltyBps] = useState(500);
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<EarnNft | null>(preview?.made ?? null);

  // Groups you run and your products: the things people can earn it from.
  const groups = useQuery({
    queryKey: ['earn-my-groups', me],
    enabled: !!me && !preview,
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await withWalletHeader(
        supabase.from('community_members').select('role, communities(id, name, avatar_url, creator_wallet_address)').eq('status', 'active').eq('wallet_address', me),
        me,
      );
      if (error) throw error;
      return (data ?? []) as unknown as { role: string; communities: { id: string; name: string; avatar_url: string | null; creator_wallet_address: string } | null }[];
    },
  });
  const listings = useQuery({
    queryKey: ['earn-my-products', me],
    enabled: !!me && !preview,
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await withWalletHeader(
        supabase.from('store_listings').select('id, title, images').eq('wallet_address', me).neq('status', 'deleted').order('created_at', { ascending: false }),
        me,
      );
      if (error) throw error;
      return (data ?? []) as { id: string; title: string; images: unknown }[];
    },
  });

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setArt(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  useEffect(() => { setTarget(null); }, [action]);

  const myGroups: Target[] = (groups.data ?? [])
    .filter((m) => m.communities && (m.role === 'owner' || m.role === 'admin' || String(m.communities.creator_wallet_address ?? '').toLowerCase() === me))
    .map((m) => ({ id: m.communities!.id, name: m.communities!.name, image: m.communities!.avatar_url }));
  const myProducts: Target[] = (listings.data ?? [])
    .map((l) => ({ id: l.id, name: l.title, image: Array.isArray(l.images) && typeof l.images[0] === 'string' ? l.images[0] : null }));

  const copies = Number(copiesText);
  const copiesOk = Number.isInteger(copies) && copies >= 1 && copies <= MAX_EARN_COPIES;
  const text = words.trim();
  const finalName = name.trim() || text.split(/\r?\n/)[0].slice(0, 60).trim();
  const ready = !!finalName && (!!file || !!text) && copiesOk && (action === 'like_post' ? !!postLink.trim() : !!target);

  const pick = (f: File | undefined) => {
    if (!f) return;
    if (!f.type.startsWith('image/')) { toast.error(t('nftCreate.imageOnly', { defaultValue: 'Pick a picture or GIF. Add video, music or files as owner extras after minting.' })); return; }
    if (f.size > MAX_ART_BYTES) { toast.error(t('nftCreate.tooBig', { defaultValue: 'That file is over 42 MB' })); return; }
    setFile(f);
  };

  const create = async () => {
    if (!ready || busy || preview) return;
    if (!me) { auth?.openLoginModal?.(); return; }
    setBusy(true);
    try {
      let targetId = target?.id ?? '';
      if (action === 'like_post') {
        const id = await postIdFrom(postLink);
        if (!id) { toast.error(t('earnNft.badPost', { defaultValue: 'Paste a link to one of your posts' })); return; }
        targetId = id;
      }
      const upload = file ?? await renderTextArt(text);
      const res = await createEarnNft({ file: upload, name: finalName.slice(0, 80), description: text, copies, royaltyBps, action, targetId, wallet: me });
      setMade(res);
      void queryClient.invalidateQueries({ queryKey: ['earn-nfts'] });
    } catch (e) {
      toast.error((e as Error)?.message || t('earnNft.createFailed', { defaultValue: 'Could not make it. Try again.' }));
    } finally {
      setBusy(false);
    }
  };

  const backLink = (
    <button type="button" onClick={() => { if (!busy) onBack(); }} className="mb-3 flex items-center gap-1 text-[13px] font-medium text-white/70">
      <ChevronLeft className="h-4 w-4" />
      {t('nftCreate.back', { defaultValue: 'Back' })}
    </button>
  );

  if (made) {
    return (
      <div data-nft-create data-earn-create data-step="made" className="mx-auto w-full max-w-[560px]">
        <div className="px-1 text-[13px] font-medium text-white/60">{t('earnNft.madeTitle', { defaultValue: 'Your NFT is ready to earn' })}</div>
        <div className="mt-1 px-1 text-2xl font-bold leading-tight tracking-tight text-white">{made.name}</div>
        <p className="mt-1 px-1 text-[13px] leading-snug text-white/60">
          {t('earnNft.madeBody', { how: earnHowLine(t, made), defaultValue: '{{how}}. It shows there and in the Earn tab. Each copy is made when someone claims it.' })}
        </p>
        <div className="mt-4 overflow-hidden rounded-2xl border border-white/[0.09] bg-white/[0.05]">
          <EarnNftRow item={made} owner />
        </div>
        <KitButton onClick={onDone} className="mt-5 w-full">{t('earnNft.done', { defaultValue: 'Done' })}</KitButton>
      </div>
    );
  }

  const targets = action === 'join_community' ? myGroups : myProducts;
  const targetsLoading = action === 'join_community' ? groups.isLoading : listings.isLoading;

  return (
    <div data-nft-create data-earn-create data-step="form" className="mx-auto w-full max-w-[920px]">
      {backLink}
      <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-8">
        <div>
          <button
            type="button"
            data-nft-create-art
            disabled={busy}
            onClick={() => fileInput.current?.click()}
            className="relative block aspect-square w-full overflow-hidden rounded-2xl bg-white/5 text-left"
            aria-label={t('nftCreate.pickArt', { defaultValue: 'Pick the art' })}
          >
            {art ? <NftArt src={art} alt="" className="h-full w-full" /> : text ? (
              <span data-keep-dark data-nft-text-art className="absolute inset-0 flex items-center px-[9%]" style={TEXT_ART_STYLE}>
                <span className="line-clamp-[9] whitespace-pre-wrap break-words text-[clamp(18px,4.2vw,34px)] font-bold leading-[1.25]">{text}</span>
              </span>
            ) : (
              <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-4 text-center text-white/60">
                <ImagePlus className="h-7 w-7" />
                <span className="text-[13px]">{t('nftCreate.addArt', { defaultValue: 'Add a picture or GIF' })}</span>
                <span className="text-[12px] text-white/50">{t('nftCreate.pickArtOrText', { defaultValue: 'Or just write something: your words become the art' })}</span>
              </span>
            )}
          </button>
          <input ref={fileInput} type="file" accept="image/*" className="hidden" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
        </div>

        <div className="flex min-w-0 flex-col">
          <div className="px-1 pb-4">
            <input
              value={name}
              onChange={(e) => setName(e.target.value.slice(0, 80))}
              disabled={busy}
              data-bare-field
              aria-label={t('nftCreate.name', { defaultValue: 'Title' })}
              placeholder={t('nftCreate.namePlaceholder', { defaultValue: 'Name your NFT' })}
              className="w-full box-border !rounded-none !border-0 !bg-transparent !p-0 !shadow-none text-2xl font-bold leading-tight tracking-tight text-white placeholder:text-white/30 focus:outline-none"
            />
            <textarea
              value={words}
              onChange={(e) => setWords(e.target.value.slice(0, 2000))}
              disabled={busy}
              rows={3}
              aria-label={t('nftCreate.text', { defaultValue: 'Text' })}
              placeholder={t('nftCreate.writeSomething', { defaultValue: 'Write something' })}
              className="mt-3 block min-h-[96px] w-full box-border resize-y rounded-xl border border-white/[0.12] bg-white/[0.04] px-3 py-3 text-[16px] leading-[1.45] text-white placeholder:text-white/45 focus:border-white/30 focus:outline-none lg:text-[15px]"
            />
          </div>

          <div className="overflow-hidden rounded-2xl border border-white/[0.09] bg-white/[0.05]">
            <div data-earn-create-row="how" className="border-b border-white/[0.08] px-4 py-3">
              <div className="mb-2 text-[15px] text-white">{t('earnNft.howRow', { defaultValue: 'How people earn it' })}</div>
              <GlowTabs
                value={action}
                onChange={(v) => { if (!busy) setAction(v as EarnAction); }}
                tabs={[
                  { id: 'join_community', label: t('earnNft.actJoin', { defaultValue: 'Join a group' }) },
                  { id: 'like_post', label: t('earnNft.actLike', { defaultValue: 'Like a post' }) },
                  { id: 'buy_product', label: t('earnNft.actBuy', { defaultValue: 'Buy a product' }) },
                ]}
              />
              {action === 'like_post' ? (
                <input
                  value={postLink}
                  onChange={(e) => setPostLink(e.target.value.slice(0, 300))}
                  disabled={busy}
                  aria-label={t('earnNft.postLink', { defaultValue: 'Post link' })}
                  placeholder={t('earnNft.postLinkPlaceholder', { defaultValue: 'Paste a link to one of your posts' })}
                  className="mt-2 w-full box-border rounded-lg border border-white/15 bg-white/5 px-3 py-2.5 text-[16px] text-white placeholder:text-white/40 focus:border-white/40 focus:outline-none lg:text-[15px]"
                />
              ) : (
                <div className="mt-2 flex max-h-[232px] flex-col overflow-y-auto" role="radiogroup">
                  {targetsLoading ? (
                    <span className="flex justify-center py-4"><Loader2 className="h-4 w-4 animate-spin text-white/50" /></span>
                  ) : targets.length ? targets.map((g) => {
                    const on = target?.id === g.id;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        disabled={busy}
                        onClick={() => setTarget(on ? null : g)}
                        className={cn('flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors', on ? 'bg-white/10' : '[@media(hover:hover)]:hover:bg-white/5')}
                      >
                        <span className="h-8 w-8 shrink-0 overflow-hidden rounded-lg bg-white/10">
                          {g.image ? <img src={g.image} alt="" className="h-full w-full object-cover" /> : null}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-[14px] font-medium text-white">{g.name}</span>
                        <span className="flex w-5 shrink-0 justify-center">{on ? <Check className="h-4 w-4 text-white" /> : null}</span>
                      </button>
                    );
                  }) : (
                    <p className="px-1 py-2 text-[13px] text-white/60">
                      {action === 'join_community'
                        ? t('earnNft.noGroups', { defaultValue: 'You do not run a group yet. Make one in Communities first.' })
                        : t('earnNft.noProducts', { defaultValue: 'You have no products yet. Add one in your store first.' })}
                    </p>
                  )}
                </div>
              )}
            </div>
            <div data-earn-create-row="copies" className="border-b border-white/[0.08] px-4 py-3">
              <div className="mb-2 text-[15px] text-white">{t('earnNft.copiesRow', { defaultValue: 'Copies to give out' })}</div>
              <input
                inputMode="numeric"
                value={copiesText}
                onChange={(e) => setCopiesText(e.target.value.replace(/[^\d]/g, '').slice(0, 7))}
                disabled={busy}
                aria-label={t('nftCreate.copiesAmount', { defaultValue: 'How many copies' })}
                aria-invalid={!copiesOk}
                className="w-full box-border rounded-lg border border-white/15 bg-white/5 px-3 py-2.5 text-[16px] tabular-nums text-white placeholder:text-white/40 focus:border-white/40 focus:outline-none lg:text-[15px]"
              />
            </div>
            <div data-earn-create-row="earn" className="px-4 py-3">
              <div className="mb-2 text-[15px] text-white">{t('collect.yourRoyaltyShort', { defaultValue: 'You earn on resales' })}</div>
              <GlowTabs
                value={String(royaltyBps)}
                onChange={(v) => { if (!busy) setRoyaltyBps(Number(v)); }}
                tabs={RESALE_CHOICES.map((bps) => ({ id: String(bps), label: bps === 0 ? t('collect.noRoyalty', { defaultValue: 'Nothing' }) : pctLabel(bps) }))}
              />
            </div>
          </div>
          <p className="mt-2.5 px-1 text-[12px] text-white/50">
            {t('earnNft.freeNote', { defaultValue: 'Free for you and for them: we pay the fee when someone claims. On BNB Chain.' })}
          </p>
          <KitButton disabled={!ready || busy} onClick={() => void create()} className="mt-5 w-full">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : t('earnNft.create', { defaultValue: 'Create earned NFT' })}
          </KitButton>
        </div>
      </div>
    </div>
  );
}
