import { translateCopy as _translateCopy } from '@/i18n/copy';
import { useTranslation as _useCopy } from 'react-i18next';
import { ArrowUpRight } from "lucide-react";
import ArrowLeft from "@/components/ui/cut-icons/back";

import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { SEOHead } from "@/components/SEOHead";
import { PageSection } from "@/components/app/page-kit/PageKit";

const APP_URL =
  "https://claude.ai/new#settings/customize-connectors/10c6ee66-064b-4d66-b544-139cdc732b0f";
// Canonical + OG must live on dehub.io — pointing them at a preview mirror
// told Google the staging host was the real page.
const PAGE_URL = "https://riftn.com/connect/claude";
const CARD = "/og/connect-claude.jpg";
const OG_IMAGE = "https://riftn.com" + CARD;

const steps = [
  {
    get title() { return _translateCopy("copy.d2afb2d04c64", { defaultValue: "Open the Riftn connector in Claude" }); },
    get body() { return _translateCopy("copy.5493c4b8b7ef", { defaultValue: "Click the button below. Claude will open directly on the Riftn connector inside Settings → Connectors." }); },
  },
  {
    get title() { return _translateCopy("copy.ae7947534d62", { defaultValue: "Enable the connector" }); },
    get body() { return _translateCopy("copy.0c21500d882f", { defaultValue: "Turn Riftn on and approve access. Claude will now be able to browse public Riftn posts, look up profiles and read trending topics." }); },
  },
  {
    get title() { return _translateCopy("copy.2f5962c2d543", { defaultValue: "Start a chat and prompt it" }); },
    get body() { return _translateCopy("copy.2b235e67df53", { defaultValue: "Open a new conversation and mention Riftn in your message. Claude will call the connector automatically whenever it needs live Riftn context." }); },
  },
];

const examples = () => [
  _translateCopy("copy.3c8701908f73", { defaultValue: "Give me a briefing of the top posts on Riftn in the last 24 hours." }),
  _translateCopy("copy.9b7200c0c085", { defaultValue: "Search Riftn for posts about Ethereum staking and summarise the sentiment." }),
  _translateCopy("copy.b17c259bbce1", { defaultValue: "Pull the profile @satoshi from Riftn and describe their recent activity." }),
  _translateCopy("copy.dc069b0cf511", { defaultValue: "Draft three reply options to the top Riftn post about AI, in a concise tone." }),
];

const faqs: { q: string; a: string; aKey?: string }[] = [
  {
    get q() { return _translateCopy("copy.6ece694556c3", { defaultValue: "Is the Riftn Claude connector free?" }); },
    get a() { return _translateCopy("copy.ad2811b8e577", { defaultValue: "Yes. The connector itself is free to add. You need a Claude account on a plan that supports custom connectors (Claude Pro, Team or Enterprise)." }); },
  },
  {
    get q() { return _translateCopy("copy.bf754664571e", { defaultValue: "What can Claude do with Riftn?" }); },
    get a() { return _translateCopy("copy.b7e6642632f8", { defaultValue: "Through MCP, Claude can browse public Riftn posts, search topics and look up creator profiles. It does not post on your behalf." }); },
  },
  {
    get q() { return _translateCopy("copy.3d82c0d85307", { defaultValue: "Do I need a Riftn account to use it?" }); },
    get a() { return _translateCopy("copy.fbc5cbf604e7", { defaultValue: "No. Reading public content works without an account. You only need a Riftn account to post, tip or hold tokens." }); },
    aKey: "connect.claudeFaqAccount",
  },
  {
    get q() { return _translateCopy("copy.0585927db9a9", { defaultValue: "Which Claude models work with the connector?" }); },
    get a() { return _translateCopy("copy.629b8f0c31a1", { defaultValue: "Any Claude model that supports MCP connectors, including the current Claude Sonnet, Opus and Haiku families on Pro and Team plans." }); },
  },
];

export default function ConnectClaudePage() {
  const { t: _copy } = _useCopy();
  const { t } = useTranslation();
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "HowTo",
        name: _copy("copy.a394cce9c396", { defaultValue: "How to use Riftn inside Claude" }),
        description:
          _copy("copy.66d89fc56a4e", { defaultValue: "Add the Riftn connector to Claude and let it browse posts, profiles and trends from the Riftn decentralized social network." }),
        image: OG_IMAGE,
        totalTime: "PT1M",
        step: steps.map((s, i) => ({
          "@type": "HowToStep",
          position: i + 1,
          name: s.title,
          text: s.body,
        })),
      },
      {
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
  };

  return (
    <div data-glass-page className="min-h-screen bg-black text-white">
      <SEOHead
        title={_copy("copy.31aa434fa5e5", { defaultValue: "Riftn for Claude: Use Riftn inside Claude (MCP Connector)" })}
        description={_copy("copy.3a478f078658", { defaultValue: "Add Riftn to Claude in one click. Browse posts, look up profiles and pull trending topics from the Riftn decentralized social network directly inside Claude." })}
        url={PAGE_URL}
        image={OG_IMAGE}
        type="article"
        jsonLd={jsonLd}
      />

      <div className="mx-auto max-w-3xl px-4 py-8 md:py-14">
        <Link
          to="/app"
          data-on-scene=""
          className="mb-4 inline-flex min-h-11 items-center gap-2 text-sm text-white hover:opacity-80"
        >
          <ArrowLeft className="h-4 w-4" />{_copy("copy.2e69c1cda2b3", { defaultValue: "Back to Riftn" })}</Link>

        <img src={CARD} alt="" width={1200} height={630} className="mb-3 h-auto w-full rounded-2xl" />

        <PageSection className="mb-3">
          <h1 className="text-3xl font-semibold tracking-tight md:text-5xl">{_copy("copy.88be8e79a171", { defaultValue: "Use Riftn inside Claude" })}</h1>
          <p className="mt-3 text-base text-white/70 md:text-lg">{_copy("copy.2b005fde7045", { defaultValue: "Riftn is available as a native Claude connector. Turn it on once and Claude can browse Riftn posts, creators and trends live, right from your chat." })}</p>
        </PageSection>

        <PageSection className="mb-3">
          <h2 className="mb-4 text-xl font-semibold">{_copy("copy.c104151457b7", { defaultValue: "Setup in 3 steps" })}</h2>
          <ol className="space-y-5">
            {steps.map((s, i) => (
              <li key={i} className="flex items-start gap-3">
                <span className="w-4 shrink-0 text-base font-semibold text-white/70" aria-hidden="true">{i + 1}</span>
                <div className="min-w-0">
                  <h3 className="text-base font-semibold">{s.title}</h3>
                  <p className="mt-1 text-sm text-white/70">{s.body}</p>
                  {i === 0 ? (
                    <a href={APP_URL} target="_blank" rel="noopener noreferrer" data-kit-button="primary" className="mt-3">
                      {_copy("copy.8a6656d1e13b", { defaultValue: "Open Riftn in Claude" })}<ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                    </a>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        </PageSection>

        <PageSection className="mb-3">
          <h2 className="mb-3 text-xl font-semibold">{_copy("copy.7887eb17f548", { defaultValue: "Prompts to try" })}</h2>
          <ul className="list-disc space-y-2 ps-5 text-sm text-white/80">
            {examples().map((e, i) => <li key={i}>{e}</li>)}
          </ul>
        </PageSection>

        <PageSection className="mb-3">
          <h2 className="mb-4 text-xl font-semibold">{_copy("copy.dbc468a14b60", { defaultValue: "FAQ" })}</h2>
          <div className="space-y-5">
            {faqs.map((f, i) => (
              <div key={i}>
                <h3 className="text-base font-semibold">{f.q}</h3>
                <p className="mt-1 text-sm text-white/70">{f.aKey ? t(f.aKey) : f.a}</p>
              </div>
            ))}
          </div>
        </PageSection>

        <Link to="/connect/chatgpt" data-on-scene="" className="inline-flex min-h-11 items-center text-sm text-white underline hover:opacity-80">
          {_copy("copy.dae9ea33bcbd", { defaultValue: "Prefer ChatGPT? Open the ChatGPT guide" })}
        </Link>
      </div>
    </div>
  );
}
