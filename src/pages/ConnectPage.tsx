import { useContext, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import ArrowLeft from '@/components/ui/cut-icons/back';
import Copy from '@/components/ui/cut-icons/copy';
import { AuthContext } from '@/contexts/AuthContext';
import { SEOHead } from '@/components/SEOHead';
import { PageSection } from '@/components/app/page-kit/PageKit';
import AccountConnection from '@/components/AccountConnection';
import { ChatGPTManualSteps } from '@/components/ConnectChatGPTLink';
import PersonalKeys from '@/components/PersonalKeys';
import { Fold } from '@/components/connect/Fold';
import { SignInButton } from '@/components/connect/ConnectionControls';
import PlugIn from '@/components/connect/PlugIn';
import WhatTheyDid from '@/components/connect/WhatTheyDid';
import { MCP_URL } from '@/lib/mcp-url';

const CLAUDE_CODE = `claude mcp add --transport http riftn ${MCP_URL}`;
const MCP_JSON = JSON.stringify({ mcpServers: { riftn: { url: MCP_URL } } }, null, 2);
const SHARE_IMAGE = 'https://riftn.com/og/connect.jpg?v=3';

function CopyLine({ name, text }: { name: string; text: string }) {
  const { t } = useTranslation();
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); toast.success(t('connectGuide.copied')); } catch { toast.error(t('connectGuide.copyFailed')); }
  };
  return (
    <div className="flex items-start gap-3 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{name}</p>
        <pre className="mt-1 whitespace-pre-wrap break-all font-mono text-[13px] text-white/80">{text}</pre>
      </div>
      <button type="button" data-kit-button="quiet" onClick={copy} className="shrink-0" aria-label={`${t('connectGuide.copy')}: ${name}`}>
        <Copy className="size-4" />{t('connectGuide.copy')}
      </button>
    </div>
  );
}

export default function ConnectPage() {
  const { t } = useTranslation();
  const auth = useContext(AuthContext);
  const [query] = useSearchParams();
  const { hash } = useLocation();
  const asked = query.get('authorization') || query.get('payment');
  const [open, setOpen] = useState(hash === '#keys' ? 'keys' : '');
  const fold = (id: string) => ({ id, open: open === id, onToggle: () => setOpen(now => now === id ? '' : id) });
  // The app and old links come straight to the keys.
  useEffect(() => {
    if (hash !== '#keys') return;
    setOpen('keys');
    document.getElementById('keys')?.scrollIntoView();
  }, [hash]);

  const g = (key: string) => t(`connectGuide.${key}`);
  const who = auth?.walletAddress || 'signed-out';
  const prompts = [
    t('connectGuide.try1', { defaultValue: 'Catch me up. What do I need to answer on Riftn?' }),
    t('connectGuide.try2', { defaultValue: 'Write a post about my week. Show me two versions and publish the one I pick.' }),
    t('connectGuide.try3', { defaultValue: 'How did my posts do this month, and what should I post next?' }),
    t('connectGuide.try5', { defaultValue: 'Find an event this weekend and save me a place.' }),
    t('connectGuide.try4', { defaultValue: 'Tip @friend 500 Tokens for their last video.' }),
    t('connectGuide.try6', { defaultValue: 'Turn my best post into an ad for up to 15K Tokens.' }),
  ];

  return (
    <div data-glass-page className="min-h-screen bg-black text-white">
      <SEOHead title={g('title')} description={g('desc')} url="https://riftn.com/connect" image={SHARE_IMAGE} />
      <main className="mx-auto max-w-5xl px-4 pb-12 pt-5 lg:pt-12">
        {asked ? <AccountConnection key={asked} /> : (
          <>
            <Link to="/" data-on-scene="" className="mb-3 inline-flex min-h-11 items-center gap-2 text-sm text-white hover:opacity-80">
              <ArrowLeft className="size-4" />{t('copy.76900f1bfd16', { defaultValue: 'Back' })}
            </Link>
            <h1 data-on-scene="" className="text-[34px] font-semibold leading-[1.08] tracking-tight lg:text-[52px]">{t('plugIn.title', { defaultValue: 'Plug Riftn into your AI' })}</h1>
            <div className="mt-6 lg:mt-9"><PlugIn key={who} /></div>

            <PageSection className="mt-3 lg:mt-5">
              <div className="-my-2 divide-y divide-white/10 lg:px-4">
                {!auth?.isAuthenticated && (
                  <div className="flex min-h-[60px] items-center gap-3 py-2">
                    <span className="min-w-0 flex-1 text-[15px] font-medium">{t('plugIn.already', { defaultValue: 'Already connected?' })}</span>
                    <SignInButton />
                  </div>
                )}
                {auth?.isAuthenticated && <Fold {...fold('did')} label={t('accountConnect.whatTheyDid', { defaultValue: 'What they did' })}><WhatTheyDid key={who} /></Fold>}
                <Fold {...fold('ask')} label={t('plugIn.ask', { defaultValue: 'Things to ask' })}>
                  {/* By position: words still loading are all blank. */}
                  <ul className="space-y-2.5 text-sm text-white/80">{prompts.map((prompt, index) => <li key={index}>{prompt}</li>)}</ul>
                </Fold>
                <Fold {...fold('keys')} label={t('plugIn.keys', { defaultValue: 'Personal keys for bots' })}><PersonalKeys bare /></Fold>
                <Fold {...fold('other')} label={t('plugIn.other', { defaultValue: 'Use another app' })}>
                  <div className="divide-y divide-white/10">
                    <CopyLine name={t('plugIn.address', { defaultValue: 'Address to paste in the app' })} text={MCP_URL} />
                    <CopyLine name="Claude Code" text={CLAUDE_CODE} />
                    <CopyLine name="JSON" text={MCP_JSON} />
                  </div>
                </Fold>
                <Fold {...fold('help')} label={t('plugIn.help', { defaultValue: 'Something not working?' })}>
                  <ul className="list-disc space-y-2.5 ps-5 text-sm text-white/80">{['help1', 'help2', 'help3'].map(key => <li key={key}>{g(key)}</li>)}</ul>
                  <ChatGPTManualSteps />
                </Fold>
              </div>
            </PageSection>
          </>
        )}
      </main>
    </div>
  );
}
