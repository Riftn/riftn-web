import { useTranslation } from 'react-i18next';
import { useState } from "react";
import Copy from "@/components/ui/cut-icons/copy";
import Check from "@/components/ui/cut-icons/check";

import ArrowLeft from "@/components/ui/cut-icons/back";

import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { PageSection } from '@/components/app/page-kit/PageKit';
import { SEOHead } from "@/components/SEOHead";
import { toast } from "sonner";
import PersonalKeys from "@/components/PersonalKeys";
import AccountConnection from "@/components/AccountConnection";
import { ADD_TO_CLAUDE, ADD_TO_CURSOR, ADD_TO_VSCODE, MCP_URL } from "@/lib/mcp-url";
import ConnectChatGPTLink, { ChatGPTManualSteps } from "@/components/ConnectChatGPTLink";
import AgentsIcon from "@/components/ui/cut-icons/agents";

const CLAUDE_CODE = `claude mcp add --transport http riftn ${MCP_URL}`;
const MCP_JSON = JSON.stringify({ mcpServers: { riftn: { url: MCP_URL } } }, null, 2);
const SHARE_IMAGE = 'https://riftn.com/og/connect.jpg?v=3';

function CopyButton({ text, label, done, toastText, failText }: { text: string; label: string; done: string; toastText: string; failText: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success(toastText);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(failText);
    }
  };
  return (
    <Button onClick={copy} className="rounded-xl shrink-0 bg-white text-black hover:bg-white/90">
      {copied ? <Check className="w-4 h-4 mr-1.5" /> : <Copy className="w-4 h-4 mr-1.5" />}
      {copied ? done : label}
    </Button>
  );
}

export default function ConnectPage() {
  const { t } = useTranslation();
  const g = (key: string) => t(`connectGuide.${key}`);
  const copyProps = { label: g('copy'), done: g('copied'), toastText: g('copiedToast'), failText: g('copyFailed') };
  const addTo = (app: string) => t('connectGuide.addTo', { defaultValue: 'Add to {{app}}', app });
  const prompts = [
    t('connectGuide.try1', { defaultValue: 'Catch me up. What do I need to answer on Riftn?' }),
    t('connectGuide.try2', { defaultValue: 'Write a post about my week. Show me two versions and publish the one I pick.' }),
    t('connectGuide.try3', { defaultValue: 'How did my posts do this month, and what should I post next?' }),
    t('connectGuide.try4', { defaultValue: 'Tip @friend 500 Tokens for their last video.' }),
    t('connectGuide.try5', { defaultValue: 'Find an event this weekend and save me a place.' }),
    t('connectGuide.try6', { defaultValue: 'Turn my best post into an ad for up to 5K Tokens.' }),
  ];

  return (
    <div data-glass-page className="min-h-screen bg-black text-white">
      <SEOHead title={g('title')} description={g('desc')} url="https://riftn.com/connect" image={SHARE_IMAGE} />

      <div className="max-w-3xl mx-auto px-4 py-8 md:py-14">
        <Link to="/" data-on-scene="" className="inline-flex items-center gap-2 text-sm text-white hover:opacity-80 mb-4">
          <ArrowLeft className="w-4 h-4" />{t("copy.76900f1bfd16", { defaultValue: "Back" })}
        </Link>

        <PageSection className="mb-3">
          <h1 className="text-3xl md:text-5xl font-semibold tracking-tight mb-3">{g('title')}</h1>
          <p className="text-white/70 text-base md:text-lg">{g('desc')}</p>
        </PageSection>

        <PageSection className="mb-3">
          <h2 className="mb-3 text-xl font-semibold">ChatGPT</h2>
          <ConnectChatGPTLink />
          <p className="mt-3 text-sm text-white/70">
            {t('accountConnect.chatgptInstructions', { defaultValue: 'Choose Connect in ChatGPT, then sign in to Riftn and approve access.' })}
          </p>
          <ChatGPTManualSteps />
        </PageSection>

        {/* MCP URL card */}
        <PageSection className="mb-3">
          <div className="text-xs text-white/70 mb-2">{g('urlLabel')}</div>
          <div className="flex items-center gap-3">
            <code className="flex-1 text-sm md:text-base font-mono text-white break-all">{MCP_URL}</code>
            <CopyButton text={MCP_URL} {...copyProps} />
          </div>
          <p className="mt-3 text-sm text-white/70">{g('urlNote')}</p>
        </PageSection>

        {/* What it can do */}
        <PageSection className="mb-3">
          <h2 className="text-xl font-semibold mb-4">{g('canTitle')}</h2>
          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <h3 className="text-base font-semibold mb-2">{g('publicTitle')}</h3>
              <p className="text-white/70 text-sm">{g('publicBody')}</p>
            </div>
            <div>
              <h3 className="text-base font-semibold mb-2">{g('accountTitle')}</h3>
              <p className="text-white/70 text-sm">{t('connectGuide.accountBody3', { defaultValue: 'Post, reply, message people, run communities, events, books and a shop, see your numbers, make pictures and video, and pay with your Tokens inside a daily limit you pick. You choose each permission.' })}</p>
            </div>
          </div>
        </PageSection>

        <PageSection className="mb-3">
          <h2 className="mb-3 text-xl font-semibold">{t('copy.7887eb17f548', { defaultValue: 'Prompts to try' })}</h2>
          <ul className="list-disc space-y-2 ps-5 text-sm text-white/80">
            {/* By position: words still loading are all blank. */}
            {prompts.map((prompt, index) => <li key={index}>{prompt}</li>)}
          </ul>
        </PageSection>

        {/* Your agents: the same tools, acting as an agent you own */}
        <PageSection className="mb-3" aria-labelledby="connect-agents">
          <h2 id="connect-agents" className="flex items-center gap-2 text-xl font-semibold mb-2"><AgentsIcon className="w-6 h-6" />{g('agentsTitle')}</h2>
          <p className="text-white/70 text-sm mb-3">{g('agentsBody')}</p>
          <p className="text-white/80 text-sm italic mb-4">{g('agentsExample')}</p>
          <Link to="/app/agents" className="inline-flex items-center gap-1.5 text-sm text-white underline hover:opacity-80">{g('agentLink')}</Link>
        </PageSection>

        {/* Claude */}
        <PageSection className="mb-3">
          <h2 className="mb-3 text-xl font-semibold">Claude</h2>
          <Button asChild className="mb-4 min-h-11 gap-2 rounded-xl px-4 font-semibold">
            <a href={ADD_TO_CLAUDE} target="_blank" rel="noopener noreferrer">{addTo('Claude')}<ArrowUpRight className="size-4" aria-hidden="true" /></a>
          </Button>
          <ol className="space-y-3 text-white/80 list-decimal list-inside">
            <li>{t('connectGuide.claudeAdd', { defaultValue: 'The button opens Claude with everything filled in. Press Add.' })}</li>
            <li>{g('claude3')}</li>
            <li>{g('claude4')}</li>
          </ol>
          <Link to="/connect/claude" className="inline-block mt-4 text-sm text-white underline hover:opacity-80">{t("copy.f38c9d6a0e24")}</Link>
        </PageSection>

        {/* Developer apps */}
        <PageSection className="mb-3">
          <h2 className="text-xl font-semibold mb-2">{g('devTitle')}</h2>
          <p className="text-white/70 text-sm mb-4">{g('devBody')}</p>
          <div className="mb-3 flex flex-wrap gap-3">
            <Button asChild variant="outline" className="min-h-11"><a href={ADD_TO_CURSOR}>{addTo('Cursor')}</a></Button>
            <Button asChild variant="outline" className="min-h-11"><a href={ADD_TO_VSCODE}>{addTo('VS Code')}</a></Button>
          </div>
          {[CLAUDE_CODE, MCP_JSON].map((snippet) => (
            <div key={snippet} className="bg-black/60 border border-white/10 rounded-2xl p-4 mb-3 flex items-start gap-3">
              <pre className="flex-1 text-xs md:text-sm font-mono text-white whitespace-pre-wrap break-all">{snippet}</pre>
              <CopyButton text={snippet} {...copyProps} toastText={g('copied')} />
            </div>
          ))}
        </PageSection>

        {/* Personal keys: for scripts and apps without a sign-in screen */}
        <PersonalKeys />

        {/* Linked apps */}
        <AccountConnection />

        {/* Troubleshooting */}
        <PageSection className="mb-3">
          <h2 className="text-xl font-semibold mb-4">{g('helpTitle')}</h2>
          <ul className="space-y-3 text-white/80 list-disc list-inside">
            {['help1', 'help2', 'help3'].map((key) => <li key={key}>{g(key)}</li>)}
          </ul>
          <p className="mt-4 text-sm text-white/70">{g('other')}</p>
        </PageSection>
      </div>
    </div>
  );
}
