import { translateCopy as _translateCopy } from '@/i18n/copy';
import { useTranslation as _useCopy } from 'react-i18next';
import { ArrowUpRight } from "lucide-react";
import ArrowLeft from "@/components/ui/cut-icons/back";

import { Link } from "react-router-dom";
import { SEOHead } from "@/components/SEOHead";
import { Button } from "@/components/ui/button";
import { PageSection } from "@/components/app/page-kit/PageKit";
import { ADD_TO_CLAUDE } from "@/lib/mcp-url";

// Canonical + OG must live on dehub.io — pointing them at a preview mirror
// told Google the staging host was the real page.
const PAGE_URL = "https://riftn.com/connect/claude";
const CARD = "/og/connect-claude.jpg";
const OG_IMAGE = "https://riftn.com" + CARD;

const steps = () => [
  {
    title: _translateCopy("connect.claudeStep1", { defaultValue: "Add Riftn to Claude" }),
    body: _translateCopy("connectGuide.claudeAdd", { defaultValue: "The button opens Claude with everything filled in. Press Add." }),
  },
  {
    title: _translateCopy("connect.claudeStep2", { defaultValue: "Connect your account" }),
    body: _translateCopy("connect.claudeStep2Body", { defaultValue: "Press Connect. Riftn opens: sign in, pick what Claude may do and press Allow connection." }),
  },
  {
    title: _translateCopy("connect.claudeStep3", { defaultValue: "Ask away" }),
    body: _translateCopy("connect.claudeStep3Body", { defaultValue: "In a chat, open the + menu, turn Riftn on under Connectors and ask." }),
  },
];

const examples = () => [
  _translateCopy("connectGuide.try1", { defaultValue: "Catch me up. What do I need to answer on Riftn?" }),
  _translateCopy("connectGuide.try2", { defaultValue: "Write a post about my week. Show me two versions and publish the one I pick." }),
  _translateCopy("connectGuide.try3", { defaultValue: "How did my posts do this month, and what should I post next?" }),
  _translateCopy("copy.3c8701908f73", { defaultValue: "Give me a briefing of the top posts on Riftn in the last 24 hours." }),
];

const faqs = () => [
  {
    q: _translateCopy("copy.6ece694556c3", { defaultValue: "Is the Riftn Claude connector free?" }),
    a: _translateCopy("connect.claudeFaqFree", { defaultValue: "Yes. Adding Riftn is free and works on every Claude plan. On the free plan Claude allows one custom connector." }),
  },
  {
    q: _translateCopy("copy.bf754664571e", { defaultValue: "What can Claude do with Riftn?" }),
    a: _translateCopy("connect.claudeFaqCan", { defaultValue: "Without an account it reads public posts and profiles. With your account it can post, reply, message, run communities and events, show your numbers and pay with your Tokens inside a daily limit you pick. You choose each permission and can end it at any time." }),
  },
  {
    q: _translateCopy("copy.3d82c0d85307", { defaultValue: "Do I need a Riftn account to use it?" }),
    a: _translateCopy("connect.claudeFaqAccount", { defaultValue: "No. Reading public content works without an account. You only need a Riftn account to post, tip or hold Riftn tokens." }),
  },
];

export default function ConnectClaudePage() {
  const { t: _copy } = _useCopy();
  const howTo = steps(), questions = faqs();
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "HowTo",
        name: _copy("copy.a394cce9c396", { defaultValue: "How to use Riftn inside Claude" }),
        description:
          _copy("connect.claudeDescription", { defaultValue: "Add Riftn to Claude in one click. Read posts and profiles, or sign in to post, message, see your numbers and pay with Tokens from your chat." }),
        image: OG_IMAGE,
        totalTime: "PT1M",
        step: howTo.map((s, i) => ({
          "@type": "HowToStep",
          position: i + 1,
          name: s.title,
          text: s.body,
        })),
      },
      {
        "@type": "FAQPage",
        mainEntity: questions.map((f) => ({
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
        description={_copy("connect.claudeDescription", { defaultValue: "Add Riftn to Claude in one click. Read posts and profiles, or sign in to post, message, see your numbers and pay with Tokens from your chat." })}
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
          <p className="mt-3 text-base text-white/70 md:text-lg">{_copy("connect.claudeDescription", { defaultValue: "Add Riftn to Claude in one click. Read posts and profiles, or sign in to post, message, see your numbers and pay with Tokens from your chat." })}</p>
        </PageSection>

        <PageSection className="mb-3">
          <h2 className="mb-4 text-xl font-semibold">{_copy("copy.c104151457b7", { defaultValue: "Setup in 3 steps" })}</h2>
          <ol className="space-y-5">
            {howTo.map((s, i) => (
              <li key={i} className="flex items-start gap-3">
                <span className="w-4 shrink-0 text-base font-semibold text-white/70" aria-hidden="true">{i + 1}</span>
                <div className="min-w-0">
                  <h3 className="text-base font-semibold">{s.title}</h3>
                  <p className="mt-1 text-sm text-white/70">{s.body}</p>
                  {i === 0 ? (
                    <Button asChild className="mt-3 min-h-11 gap-2 rounded-xl px-4 font-semibold">
                      <a href={ADD_TO_CLAUDE} target="_blank" rel="noopener noreferrer">
                        {_copy("connectGuide.addTo", { defaultValue: "Add to {{app}}", app: "Claude" })}<ArrowUpRight className="size-4" aria-hidden="true" />
                      </a>
                    </Button>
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
            {questions.map((f, i) => (
              <div key={i}>
                <h3 className="text-base font-semibold">{f.q}</h3>
                <p className="mt-1 text-sm text-white/70">{f.a}</p>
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
