<div align="center">

# Riftn

[Riftn](https://riftn.com) · [User guide](https://riftn.com/docs/dapps) · [Riftn Git](https://git.riftn.com/Riftn/riftn-web) · [GitHub mirror](https://github.com/Riftn/riftn-web)

The web client for publishing posts, watching live streams and replays, joining communities and editing video in the browser.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
![React](https://img.shields.io/badge/React-18-61dafb.svg)
![Vite](https://img.shields.io/badge/Vite-8-646cff.svg)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6.svg)

</div>

---

## Table of contents

- [Overview](#overview)
- [Features](#features)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [Available scripts](#available-scripts)
- [Deployment](#deployment)
- [Contributing](#contributing)
- [License & acknowledgements](#license--acknowledgements)

## Overview

Choose a feed, open a creator profile or join a conversation. On desktop, Scroller keeps navigation alongside the feed and offers nine accent colours. Colourful provides a separate navigation style.

For the Android and iOS clients, see [Riftn Mobile](https://git.riftn.com/Riftn/riftn-mobile).

## Features

**Social & content**
- Unified home feed with Home, Videos, Images, Shorts, Music, and Live tabs
- Long-form video (HLS streaming) and vertical Shorts
- Music feed and player
- Live streaming, plus Stages: live audio rooms with a host soundboard, screen share,
  recordings, real-time subtitles translated per listener, and live dubbing in the host's
  own cloned voice
- Stories, Communities, Profiles, Notifications, Explore/Search, and Bookmarks
- Direct messages with media and files, smart reply suggestions, plus voice/video calls
- Nine reactions weighted by the reactor's staking badge, threaded comments, and creator-set
  mature-content ratings that keep marked posts off public discovery
- Automatic translation of posts, comments and live stage captions into 100+ languages
**Wallet and rewards**

- On [Buy](https://riftn.com/buy), enter an amount and currency to compare Peer estimates for USDC on Base. Each offer shows the net amount, fee and any deposit requirement. Refresh expired estimates. With a verified account, you can review and confirm offers that release automatically and require no security deposit.
- The $RIFT launch notification list is separate from Peer estimates.
- See the [badge guide](https://riftn.com/docs/dapps#badges) for account tiers and posting allowances.

**Creator & AI**
- In-browser video editor with a timeline, multi-track editing, and export
- AI assistant plus generation tools for images, video, music, and voice
- AI agents, a no-code app Builder, and MCP connectors to bring Riftn into ChatGPT and Claude
- An arcade of five browser games shipped in this repo — King's Gambit, Riftoff,
  Jungle Trail, Street Slayer and Trenchstar (which also runs in a WebXR headset)

**Marketplace & commerce**
- Self-serve advertising platform with campaign management
- Affiliate/referral program with attribution
- Bounty Hunting: a native task board with escrow and dispute arbitration
- Stores, events, and a premium subscription tier

## Tech stack

| Area | Technologies |
| --- | --- |
| Framework | React 18, Vite 8, TypeScript 5, React Router 7 |
| Styling / UI | Tailwind CSS 3, shadcn/ui on Radix UI, Framer Motion, lucide-react |
| State / data | TanStack Query, Zustand, React Hook Form + Zod |
| Web3 | wagmi, viem, RainbowKit, ethers, in-house self-custody wallet (BIP-39 + AES-256-GCM/Argon2id), account abstraction (Safe via Pimlico/permissionless), MetaMask & Coinbase & WalletConnect SDKs, Solana web3.js |
| Backend SDKs | Supabase JS (data, storage, edge functions) |
| Realtime / media | Socket.IO, Agora RTC, hls.js, mp4-muxer / webm-muxer, Three.js |
| Payments | Stripe |
| i18n / content | i18next, react-markdown, react-helmet-async |
| Tooling | ESLint 9, Vitest, Testing Library |
| Infrastructure | Cloudflare Workers (SPA edge), Cloudflare R2 + CDN (media, zero egress), Akash Network (decentralized compute for the core API), Riftn DePIN nodes (storage/transcode/delivery) |

## Architecture

Cloudflare Workers serves the React app and handles routing, link previews and the stats endpoint. The browser uses the social API for feeds and messaging. Wallet code lives in `src/lib/wallet-core`. Publishing a post and minting it on-chain are separate actions.

The frontend, database migrations and Edge Functions have separate release paths. A frontend deployment alone leaves backend code and schema unchanged.

## Project structure

```
.
├── src/                    # React SPA source
│   ├── components/         # UI — app/ (feeds, video, chat, wallet, editor…), ui/ (shadcn), admin/…
│   ├── pages/              # Route pages (app/, admin/, docs/, marketing)
│   ├── hooks/              # Custom React hooks (feed, auth, staking, on-chain…)
│   ├── lib/                # Non-UI logic: api/, chains/, contracts/, solana/, editor/, wagmi,
│   │                       #   wallet-core/ (seed derivation + AES-256-GCM/Argon2id), smart-wallet
│   ├── contexts/           # React providers (Auth, Theme, Call, Search, Language…)
│   ├── integrations/       # Supabase client + generated types
│   ├── constants/          # Nav/tabs + AI model catalogs and pricing
│   └── i18n/ store/ utils/ types/ …
├── supabase/
│   ├── functions/          # Deno edge functions (AI, payments, ads, sitemaps, MCP…)
│   │   └── _shared/        # Shared helpers (auth, CORS, rate limiting, branding)
│   ├── migrations/         # SQL migrations
│   └── config.toml
├── CLOUDFLARE_WORKER_SEO.js # Edge worker: crawler metadata + alias-host 301s
├── contracts/              # Solidity (freelance work escrow)
├── scripts/                # Build helpers (bundle guard, blog manifest)
├── public/                 # Static assets (_headers = edge cache/security rules)
└── wrangler.jsonc          # Cloudflare Workers config (assets binding, routes)
```

## Getting started

### Prerequisites

- **Node.js 22** and npm
- A wallet browser extension (e.g. MetaMask) for testing wallet flows

### Installation

```sh
git clone https://git.riftn.com/Riftn/riftn-web.git
cd riftn-web
npm ci --legacy-peer-deps
```

> `--legacy-peer-deps` is required — it matches the CI build configuration.

### Running locally

```sh
npm run dev
```

The dev server starts on **http://localhost:8080**. Note that some social data (feed,
profiles) is served by the production core API, which restricts cross-origin requests from
`localhost`; wallet-native and Supabase-backed features work locally.

## Environment variables

Copy `.env.example` to `.env` and fill in the values. All variables are **client-side
(`VITE_*`) publishable keys** — they ship in the browser bundle by design. Real secrets live in the Supabase/Cloudflare environment, never in the repo.

| Variable | Purpose |
| --- | --- |
| `VITE_SUPABASE_URL` | Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase anon/publishable key (RLS-guarded) |
| `VITE_SUPABASE_PROJECT_ID` | Supabase project ref |
| `VITE_WALLETCONNECT_PROJECT_ID` | WalletConnect project id |
| `VITE_PAYMENTS_CLIENT_TOKEN` | Stripe **test** publishable key (`.env.development` only) |

## Available scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite dev server (port 8080) |
| `npm run build` | Production build to `dist/` (runs the entry-bundle guard) |
| `npm run build:dev` | Development-mode build |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Run ESLint |

## Deployment

Open a pull request against `main` on Riftn Git. Hosted checks cover types, guardrails, four Vitest groups and the web build. Verify the reviewed revision before publishing the Worker and its static assets to [riftn.com](https://riftn.com).

For live stats, configure `CF_ANALYTICS_TOKEN` as a Worker secret with read access to zone analytics. Keep credentials out of the browser bundle.

## Contributing

Contributions are welcome. Please open an issue to discuss substantial changes before
sending a pull request, keep changes focused, and run `npm run lint` before submitting.

## License & acknowledgements

Released under the [MIT License](./LICENSE).

The in-browser video editor is adapted from the open-source
[OpenCut](https://github.com/OpenCut-app/OpenCut) project; see
[`LICENSE-OpenCut`](./LICENSE-OpenCut) for its notice.
