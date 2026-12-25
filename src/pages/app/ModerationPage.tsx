/**
 * /moderation: Decentralized Moderation.
 *
 * Posts the community voted down, Public Chat lines voted out, banned
 * accounts with the reason given, and ban appeals that badge holders vote on
 * (weighted like proposals). A banned visitor can file their appeal here.
 * Rules come from the API (riftn-backend decentralized-moderation).
 */
import { CharCount } from '@/components/ui/CharCount';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { SEOHead } from '@/components/SEOHead';
import { IslandAction, KitButton, PageBody, PageIsland, PageSection } from '@/components/app/page-kit/PageKit';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import Share from '@/components/ui/cut-icons/share';
import { useAuth } from '@/contexts/AuthContext';
import { formatCount } from '@/lib/format-count';
import { DEFAULT_RULES, useFileAppeal, useModerationOverview, type ModerationOverview } from '@/lib/moderation';
import {
  ModerationTabBody,
  ModerationTabs,
  useModerationCopy,
  type ModerationTab,
} from '@/components/app/moderation/ModerationHub';

const PAGE_URL = 'https://riftn.com/moderation';
const OG_IMAGE = 'https://riftn.com/og/moderation.jpg';
const TABS: ModerationTab[] = ['appeals', 'posts', 'chat', 'banned'];

const CHIP_STYLE = { background: 'var(--kit-chip-bg)', boxShadow: 'inset 0 0 0 1px var(--kit-hairline)' };

function Counts({ counts, onPick }: { counts?: ModerationOverview['counts']; onPick: (t: ModerationTab) => void }) {
  const { tx } = useModerationCopy();
  const cells: { tab: ModerationTab; label: string; value?: number }[] = [
    { tab: 'appeals', label: tx('countAppeals'), value: counts?.openAppeals },
    { tab: 'posts', label: tx('countPosts'), value: counts?.posts },
    { tab: 'chat', label: tx('countChat'), value: counts?.chat },
    { tab: 'banned', label: tx('countBanned'), value: counts?.banned },
  ];
  return (
    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4" data-moderation-counts>
      {cells.map((c) => (
        <button
          key={c.tab}
          type="button"
          onClick={() => onPick(c.tab)}
          className="rounded-[10px] px-3 py-2 text-left"
          style={CHIP_STYLE}
        >
          <span className="block text-[18px] font-bold leading-tight text-white">{c.value == null ? '–' : formatCount(c.value)}</span>
          <span className="mt-0.5 block truncate text-[12px] leading-tight opacity-75">{c.label}</span>
        </button>
      ))}
    </div>
  );
}

/** Shown only to a banned visitor: their reason and the appeal box. */
function YourBan({ overview }: { overview: ModerationOverview }) {
  const { tx, lang } = useModerationCopy();
  const me = overview.me!;
  const rules = overview.rules ?? DEFAULT_RULES;
  const [text, setText] = useState('');
  const file = useFileAppeal();
  const tooShort = text.trim().length < rules.minChars;

  const send = () => {
    if (tooShort) {
      toast.error(tx('appealTooShort', { count: rules.minChars }));
      return;
    }
    file.mutate(text.trim(), {
      onSuccess: () => {
        setText('');
        toast.success(tx('appealSent'));
      },
      onError: (err: unknown) => toast.error((err as Error)?.message || tx('appealFailed')),
    });
  };

  return (
    <PageSection title={tx('youAreBanned')} className="mt-3">
      <p className="text-[13px] leading-snug">
        <span className="font-semibold text-white">{tx('reason')}: </span>
        <span className="opacity-80">{me.banReason?.trim() || tx('noReason')}</span>
      </p>
      {me.appeal?.status === 'open' ? (
        <p className="mt-3 text-[13px] font-semibold leading-snug text-white">{tx('appealWaiting')}</p>
      ) : me.canAppeal ? (
        <div className="mt-3">
          <p className="text-[14px] font-semibold leading-snug text-white">{tx('appealTitle')}</p>
          <p className="mt-0.5 text-[13px] leading-snug opacity-80">{tx('appealHint', { hours: rules.voteHours })}</p>
          <textarea
            data-moderation-appeal-input
            value={text}
            maxLength={rules.maxChars}
            onChange={(e) => setText(e.target.value)}
            placeholder={tx('appealPlaceholder')}
            rows={4}
            className="mt-2 w-full resize-y rounded-[10px] bg-transparent px-3 py-2.5 text-[16px] leading-snug text-white outline-none sm:text-[14px]"
            style={CHIP_STYLE}
          />
          <div className="mt-2 flex items-center justify-between gap-3">
            <CharCount className="text-[12px] opacity-60" length={text.trim().length} max={rules.maxChars} />
            <KitButton onClick={send} disabled={file.isPending || tooShort}>
              {tx('appealSend')}
            </KitButton>
          </div>
        </div>
      ) : me.nextAppealAt ? (
        <p className="mt-3 text-[13px] leading-snug opacity-80">
          {tx('appealRetryAt', { date: new Date(me.nextAppealAt).toLocaleDateString(lang, { day: 'numeric', month: 'short', year: 'numeric' }) })}
        </p>
      ) : null}
    </PageSection>
  );
}

function Rules({ overview }: { overview?: ModerationOverview }) {
  const { tx } = useModerationCopy();
  const r = overview?.rules ?? DEFAULT_RULES;
  const lines = [
    tx('rulePosts', { count: r.minBuryingAccounts }),
    tx('ruleChat', { count: r.chatDownvotesToHide, days: r.chatMuteDays }),
    tx('ruleAppeal', { hours: r.voteHours }),
    tx('ruleWeight'),
    tx('rulePass', { count: r.quorumVoters }),
    tx('ruleRetry', { days: r.retryDays }),
    tx('rulePrivacy'),
  ];
  return (
    <PageSection title={tx('rulesTitle')} className="mt-3">
      <ul className="space-y-2" data-moderation-rules>
        {lines.map((line, i) => (
          <li key={i} className="flex gap-2 text-[13px] leading-snug opacity-85">
            <span aria-hidden="true" className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: 'var(--tint-accent, currentColor)' }} />
            <span>{line}</span>
          </li>
        ))}
      </ul>
    </PageSection>
  );
}

export default function ModerationPage() {
  const { tx } = useModerationCopy();
  const { isAuthenticated } = useAuth();
  const overview = useModerationOverview(isAuthenticated);
  const [params, setParams] = useSearchParams();
  const fromUrl = params.get('tab') as ModerationTab | null;
  const tab: ModerationTab = fromUrl && TABS.includes(fromUrl) ? fromUrl : 'appeals';
  const setTab = (next: ModerationTab) => {
    const p = new URLSearchParams(params);
    if (next === 'appeals') p.delete('tab');
    else p.set('tab', next);
    setParams(p, { replace: true });
  };

  const share = () => {
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    if (nav.share) {
      void nav.share({ url: PAGE_URL, title: tx('metaTitle'), text: tx('shareText') }).catch(() => undefined);
      return;
    }
    void navigator.clipboard?.writeText(PAGE_URL).then(() => toast.success(tx('copied')));
  };

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: 'Decentralized moderation on Riftn',
    description: tx('metaDescription'),
    url: PAGE_URL,
    image: OG_IMAGE,
    publisher: { '@type': 'Organization', name: 'Riftn', url: 'https://riftn.com' },
  };

  return (
    <div className="min-h-screen">
      <SEOHead title={tx('metaTitle')} description={tx('metaDescription')} url={PAGE_URL} image={OG_IMAGE} jsonLd={jsonLd} />
      <PageIsland
        className="max-w-2xl mx-auto"
        back
        backFallback="/app"
        icon="moderation"
        title={tx('title')}
        actions={
          <IslandAction label={tx('share')} onClick={share}>
            <Share className="h-4 w-4" />
          </IslandAction>
        }
      />
      <PageBody measure className="mx-auto">
        <PageSection>
          <div className="flex items-start gap-3">
            <ThemedIcon icon="moderation" alt="" className="h-14 w-14 shrink-0 object-contain" />
            <div className="min-w-0">
              <h1 className="text-[22px] font-bold leading-tight text-white">{tx('heading')}</h1>
              <p className="mt-1.5 text-[14px] leading-snug opacity-80">{tx('intro')}</p>
            </div>
          </div>
          <Counts counts={overview.data?.counts} onPick={setTab} />
        </PageSection>

        {overview.data?.me?.isBanned ? <YourBan overview={overview.data} /> : null}

        <div className="space-y-3 pt-3">
          <ModerationTabs value={tab} onChange={setTab} counts={overview.data?.counts} />
          <ModerationTabBody tab={tab} overview={overview.data} />
        </div>

        <Rules overview={overview.data} />
      </PageBody>
    </div>
  );
}
