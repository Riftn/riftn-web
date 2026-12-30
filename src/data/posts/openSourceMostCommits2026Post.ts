import { BlogPost } from '@/types/blog';

export const openSourceMostCommits2026Post: BlogPost = {
  id: 'open-source-projects-most-github-commits-december-2026',
  slug: 'open-source-projects-most-github-commits-december-2026',
  title: 'Open Source Projects With the Most GitHub Commits: December 2026',
  excerpt: 'We counted every commit from 10 September to 9 December 2026 across 301 open source projects, crypto and non-crypto. Chromium leads with 53,950, robots out-commit humans at Homebrew, and Riftn ranks #21.',
  content: `Which open source project ships the most code? We counted every commit from 10 September to 9 December 2026 across 301 open source projects, from browsers and compilers to AI tools, databases and crypto apps, and ranked them on one number: commits.

Chromium wins by a mile with 53,950 commits in 90 days, about 600 a day. Nixpkgs, Homebrew, winget-pkgs and Firefox complete the top five. 23 crypto projects made the top 100, led by ElizaOS at #12. Riftn ranks #21 with 7,539 commits, ahead of VS Code, PyTorch and Rust.

This list ranks raw output only. Developer counts, stars and downloads play no part. For a score that weighs people too, see our [top 50 most active open source projects](/guides/top-50-most-active-open-source-projects-2026).

## How we counted

![How we counted open source commits: 301 projects, 90 days from 10 September to 9 December 2026, default branch only, merge commits, bots and AI-agent-only commits removed](/media/fig-oss-commits-2026-method.jpg)

- **Projects:** 301 in total. 138 general open source projects, including October's top 50 and 88 large challengers, plus the 163 crypto projects from our [December crypto leaderboard](/guides/most-active-crypto-projects-github-december-2026).
- **Window:** 10 September to 9 December 2026, 90 days.
- **What counts:** non-merge commits on each repository's default branch. For a project that spreads its code over several repos, we add the main ones together.
- **What does not count:** commits from bots such as Dependabot, Renovate, BrewTestBot, wingetbot and Chromium's autorollers. Commits written entirely by an AI coding agent are removed too, and so are commits a fork pulled in from its upstream project.
- **Stricter than before:** this bot filter catches more robots than the one in our crypto leaderboard, so a few crypto projects show slightly fewer commits here.

22 of the 301 projects had no commits on their public default branch in the window. Zig moved its code off GitHub, and Lens, Zora and Towns went quiet in public.

## The 10 open source projects with the most commits

![The 10 open source projects with the most GitHub commits from 10 September to 9 December 2026: Chromium 53,950, Nixpkgs 26,723, Homebrew 25,922, winget-pkgs 24,020, Firefox 23,801, ClickHouse 23,762, PostHog 20,102, Linux 19,228, IntelliJ IDEA 17,337, LLVM 16,999](/media/fig-oss-commits-2026-top10.jpg)

### #1 Chromium: 53,950 commits

- **Who:** 1,848 developers, most of them at Google, plus Microsoft, Intel, Igalia and others who build on the same engine.
- **Robots:** we removed another 18,334 commits made by autorollers and other bots.
- **Repo:** [chromium/chromium](https://github.com/chromium/chromium), Google's mirror of the Chromium source.

### #2 Nixpkgs: 26,723 commits

- **Who:** 2,020 developers, the second biggest crowd on the list.
- **What it is:** the package collection behind NixOS and the Nix package manager, with more than 100,000 packages.
- **Repo:** [NixOS/nixpkgs](https://github.com/NixOS/nixpkgs)

### #3 Homebrew: 25,922 commits

- **Who:** 325 developers.
- **Robots:** BrewTestBot made 38,492 commits in the same window, more than every human together. We left them out.
- **Repo:** [Homebrew/homebrew-core](https://github.com/Homebrew/homebrew-core), the formula list for the macOS and Linux package manager.

### #4 winget-pkgs: 24,020 commits

- **Who:** 2,613 developers, many of them app makers adding a new version of their own app.
- **Robots:** 29,913 bot commits removed.
- **Repo:** [microsoft/winget-pkgs](https://github.com/microsoft/winget-pkgs), the package list for the Windows Package Manager.

### #5 Firefox: 23,801 commits

- **Who:** 1,063 developers.
- **Repo:** [mozilla-firefox/firefox](https://github.com/mozilla-firefox/firefox). Mozilla moved Firefox development to GitHub in 2025, which is why it appears here at full size.

### #6 ClickHouse: 23,762 commits

- **Who:** 446 developers.
- **AI:** 57% of its commits credit an AI tool. We also removed 7,415 commits written by AI agents alone, the most of any project.
- **Repo:** [ClickHouse/ClickHouse](https://github.com/ClickHouse/ClickHouse), the analytics database.

### #7 PostHog: 20,102 commits

- **Who:** 183 developers, about 110 commits each.
- **AI:** 34% of commits credit an AI tool.
- **Repo:** [PostHog/posthog](https://github.com/PostHog/posthog), the product analytics platform.

### #8 Linux: 19,228 commits

- **Who:** 3,148 developers, the largest crowd of any project we checked.
- **AI:** 5 commits credit an AI tool, almost none.
- **Repo:** [torvalds/linux](https://github.com/torvalds/linux), Linus Torvalds' tree of the kernel.

### #9 IntelliJ IDEA Community: 17,337 commits

- **Who:** 466 developers.
- **Repo:** [JetBrains/intellij-community](https://github.com/JetBrains/intellij-community), the open source base of JetBrains' IDEs.

### #10 LLVM: 16,999 commits

- **Who:** 1,745 developers.
- **Repo:** [llvm/llvm-project](https://github.com/llvm/llvm-project), the compiler toolkit behind Clang, Swift and Rust.

Just outside the top 10: Expensify (16,425), ElizaOS (15,623), Ladybird (14,629), Zephyr (11,916) and Home Assistant (10,119).

## The full top 100

Each line shows the commits from 10 September to 9 December 2026 and the kind of project.

### #1 to #50

1. **Chromium**: 53,950 commits. Browser.
2. **Nixpkgs**: 26,723 commits. Package collection.
3. **Homebrew**: 25,922 commits. Package collection.
4. **winget-pkgs**: 24,020 commits. Package collection.
5. **Firefox**: 23,801 commits. Browser.
6. **ClickHouse**: 23,762 commits. Database and data.
7. **PostHog**: 20,102 commits. App.
8. **Linux**: 19,228 commits. Operating system.
9. **IntelliJ IDEA Community**: 17,337 commits. Developer tool.
10. **LLVM**: 16,999 commits. Language or compiler.
11. **Expensify**: 16,425 commits. App.
12. **ElizaOS**: 15,623 commits. Crypto: AI.
13. **Ladybird**: 14,629 commits. Browser.
14. **Zephyr**: 11,916 commits. Operating system.
15. **Home Assistant**: 10,119 commits. App.
16. **Unsloth**: 9,863 commits. AI and machine learning.
17. **DuckDB**: 8,574 commits. Database and data.
18. **WebKit**: 8,469 commits. Browser.
19. **Kibana**: 7,727 commits. Developer tool.
20. **Ledger Live**: 7,659 commits. Crypto: Wallet.
21. **Riftn**: 7,539 commits. Crypto: Social media protocol.
22. **VS Code**: 7,418 commits. Developer tool.
23. **Homebrew Cask**: 6,691 commits. Package collection.
24. **vLLM**: 6,179 commits. AI and machine learning.
25. **SGLang**: 6,175 commits. AI and machine learning.
26. **MetaMask**: 5,931 commits. Crypto: Wallet.
27. **Rust**: 5,513 commits. Language or compiler.
28. **TensorFlow**: 5,228 commits. AI and machine learning.
29. **PyTorch**: 5,165 commits. AI and machine learning.
30. **Kotlin**: 5,104 commits. Language or compiler.
31. **opencode**: 4,765 commits. AI and machine learning.
32. **Terraform AWS Provider**: 4,668 commits. Developer tool.
33. **Android Jetpack**: 4,615 commits. Developer tool.
34. **Trezor**: 4,610 commits. Crypto: Wallet.
35. **Codex CLI**: 4,392 commits. AI and machine learning.
36. **Twenty**: 4,144 commits. App.
37. **Elasticsearch**: 4,025 commits. Database and data.
38. **Grafana**: 3,975 commits. Developer tool.
39. **Odoo**: 3,923 commits. App.
40. **Brave**: 3,610 commits. Browser.
41. **ESPHome**: 3,526 commits. App.
42. **KiCad**: 3,466 commits. App.
43. **Ruby**: 3,460 commits. Language or compiler.
44. **GCC**: 3,284 commits. Language or compiler.
45. **FFmpeg**: 3,279 commits. App.
46. **Blender**: 3,187 commits. App.
47. **systemd**: 3,170 commits. Operating system.
48. **Swift**: 3,116 commits. Language or compiler.
49. **AMD ROCm Libraries**: 3,087 commits. AI and machine learning.
50. **OpenXLA**: 3,051 commits. AI and machine learning.

### #51 to #100

51. **OpenWrt**: 2,905 commits. Operating system.
52. **Gutenberg**: 2,770 commits. App.
53. **QEMU**: 2,686 commits. Operating system.
54. **Oxc**: 2,670 commits. Developer tool.
55. **Apache Airflow**: 2,669 commits. Database and data.
56. **pnpm**: 2,661 commits. Developer tool.
57. **TensorRT-LLM**: 2,643 commits. AI and machine learning.
58. **Nethermind**: 2,618 commits. Crypto: Ethereum client.
59. **Solana**: 2,530 commits. Crypto: Blockchain.
60. **Arbitrum**: 2,529 commits. Crypto: Layer 2.
61. **FreeBSD**: 2,305 commits. Operating system.
62. **llama.cpp**: 2,260 commits. AI and machine learning.
63. **Dart SDK**: 2,230 commits. Language or compiler.
64. **Erigon**: 2,123 commits. Crypto: Ethereum client.
65. **Curve**: 2,099 commits. Crypto: DeFi.
66. **Ambire**: 2,088 commits. Crypto: Wallet.
67. **Kilo Code**: 2,023 commits. AI and machine learning.
68. **Supabase**: 2,020 commits. Database and data.
69. **Wine**: 1,999 commits. Operating system.
70. **Go**: 1,937 commits. Language or compiler.
71. **Zeus**: 1,885 commits. Crypto: Bitcoin and Lightning.
72. **Dash**: 1,827 commits. Crypto: Blockchain.
73. **Bisq**: 1,754 commits. Crypto: Bitcoin and Lightning.
74. **Kubernetes**: 1,751 commits. Developer tool.
75. **Status**: 1,733 commits. Crypto: Social and messaging.
76. **Nextcloud**: 1,727 commits. App.
77. **Aleo**: 1,692 commits. Crypto: Privacy.
78. **.NET Runtime**: 1,689 commits. Language or compiler.
79. **Python (CPython)**: 1,609 commits. Language or compiler.
80. **Zashi (Zcash wallet)**: 1,591 commits. Crypto: Wallet.
81. **Ruff**: 1,573 commits. Developer tool.
82. **Foundry**: 1,564 commits. Crypto: Developer tools.
83. **Apache Doris**: 1,563 commits. Database and data.
84. **Next.js**: 1,549 commits. Developer tool.
85. **Rotki**: 1,536 commits. Crypto: Infrastructure.
86. **PHP**: 1,535 commits. Language or compiler.
87. **JAX**: 1,527 commits. AI and machine learning.
88. **Apache Spark**: 1,521 commits. Database and data.
89. **Trino**: 1,511 commits. Database and data.
90. **Servo**: 1,494 commits. Browser.
91. **Node.js**: 1,478 commits. Language or compiler.
92. **Quarkus**: 1,438 commits. Developer tool.
93. **StarRocks**: 1,390 commits. Database and data.
94. **DefiLlama**: 1,380 commits. Crypto: Infrastructure.
95. **Envoy**: 1,369 commits. Developer tool.
96. **Cardano**: 1,361 commits. Crypto: Blockchain.
97. **OpenJDK**: 1,348 commits. Language or compiler.
98. **Morpho**: 1,338 commits. Crypto: DeFi.
99. **Zed**: 1,332 commits. Developer tool.
100. **Akash**: 1,331 commits. Crypto: Infrastructure.

## Robots out-commit humans at Homebrew

![Bot commits we removed, 10 September to 9 December 2026: Homebrew 38,492, winget-pkgs 29,913, Homebrew Cask 21,405, Chromium 18,334, Nixpkgs 10,033, Expensify 3,192, PostHog 2,614, Firefox 2,140](/media/fig-oss-commits-2026-bots.jpg)

Count every commit and the top of this list changes. Homebrew would have 64,414 commits and move up to second place behind Chromium. Most of those come from BrewTestBot, which merges each tested formula update.

- **140,400 bot commits** belonged to the top 100, almost one for every four human ones.
- **Package collections** lean on bots the most: Homebrew, Homebrew Cask and winget-pkgs.
- **Linux** had only 47 bot commits. Kernel work still goes through people and mailing lists.

We count people's work, so every bot stays out of the ranking.

## Browsers write the most code

![Commits in the top 100 by kind of project: browsers 105,953, package collections 83,356, crypto 74,341, apps 72,668, developer tools 60,083, AI and machine learning 56,358, languages and compilers 49,302, databases and data 47,035, operating systems 44,209](/media/fig-oss-commits-2026-types.jpg)

The top 100 logged 593,305 commits. Six browsers took 105,953 of them: Chromium, Firefox, Ladybird, WebKit, Brave and Servo. Package collections come second with only four projects.

Crypto is the third biggest group, with 74,341 commits from 23 projects. AI and machine learning has 13 projects in the top 100, as many as languages and compilers.

## Crypto in the open source top 100

![Crypto projects with the most commits and their open source rank: ElizaOS 15,623 (#12), Ledger Live 7,659 (#20), Riftn 7,539 (#21), MetaMask 5,931 (#26), Trezor 4,610 (#34), Nethermind 2,618 (#58), Solana 2,530 (#59), Arbitrum 2,529 (#60)](/media/fig-oss-commits-2026-crypto.jpg)

23 of the 163 crypto projects we checked made the open source top 100. Most of them are apps and wallets, not blockchains.

- **ElizaOS (#12)** ships more code than Home Assistant, PyTorch or Rust.
- **Ledger Live (#20), Riftn (#21), MetaMask (#26) and Trezor (#34)** are all apps that people use every day.
- **Solana (#59)** is the first blockchain on the list, one commit ahead of Arbitrum (#60).
- **Bitcoin Core** ranks #127 with 778 commits, and Geth plus the Ethereum specs rank #132 with 734.

See [the blockchains with the most GitHub commits](/guides/blockchains-most-github-commits-december-2026) for the full blockchain ranking.

## Who credits AI, and who doesn't

![Share of commits that credit an AI tool, 10 September to 9 December 2026: VS Code 85%, Aleo 81%, .NET Runtime 64%, StarRocks 62%, ClickHouse 57%, vLLM 54%, Kibana 50%, Home Assistant 32%, Linux 0%, Chromium 0%](/media/fig-oss-commits-2026-ai.jpg)

- **11.3% of commits in the top 100** name an AI tool in a co-author line.
- **VS Code** leads at 85%. Microsoft builds Copilot into the editor and credits it on most commits.
- **Linux, Chromium, Firefox, Nixpkgs and Homebrew** show 0% or close to it. These projects rarely record AI help in their commit messages.

These numbers measure credit, not use. A developer can use AI and delete the co-author line, so treat them as a minimum.

## The most commits per developer

![Commits per developer, projects with 10 or more developers: Ladybird 1,125, Curve 191, Dash 152, Ambire 130, ElizaOS 126, Zeus 118, PostHog 110, Bisq 110, Arbitrum 110, Ledger Live 95](/media/fig-oss-commits-2026-perdev.jpg)

Ladybird stands apart. The independent browser logged 14,629 commits from 13 developers, 1,125 each, and ranks #13 overall. Its founder, Andreas Kling, made 6,699 of them.

Small teams dominate this chart. Linux, with 3,148 developers, averages 6 commits per person.

## Where Riftn ranks: #21

Riftn logged 7,539 commits across its web and mobile apps, more than VS Code, PyTorch, Rust or Kubernetes. Among crypto projects only ElizaOS and Ledger Live shipped more.

Most of those commits come from a single GitHub account. The ideas come from the community: 45 builders/prompt engineers who use the custom builder in-app. Each request gets built with AI, reviewed and shipped. The board took 1,377 requests in the 90 days and shipped 1,325 of them.

> Disclosure: Riftn publishes this ranking. It is counted the same way as every other project.

## Frequently asked questions

### Which open source project has the most GitHub commits?

Chromium, with 53,950 non-merge commits from 1,848 developers between 10 September and 9 December 2026, after removing bots. Nixpkgs (26,723), Homebrew (25,922), winget-pkgs (24,020) and Firefox (23,801) follow.

### Which crypto project has the most GitHub commits?

ElizaOS, the AI agent framework, with 15,623 commits. It ranks #12 among all 301 open source projects we checked. Ledger Live (7,659) and Riftn (7,539) follow.

### Does this count bot commits?

No. We removed 140,400 bot commits from the top 100 alone, plus commits written entirely by AI agents and commits a fork copied from its upstream project. With bots counted, Homebrew would rank second.

### Where does Riftn rank?

#21 of 301, with 7,539 commits. It is the third crypto project on the list after ElizaOS and Ledger Live.

### Why is Linux only #8?

Linux merges large, carefully reviewed patches from 3,148 developers. Projects like Chromium and the package collections make many small commits, so they rank higher on a pure commit count.

### How often do you update this ranking?

Every month. The next edition comes out in January 2027.

## Sources

- The public GitHub repository of every project listed, cloned on 9 December 2026.
- The [Riftn request board](https://riftn.com/build), read on 9 December 2026.
- Related rankings: [blockchains with the most GitHub commits](/guides/blockchains-most-github-commits-december-2026), [most active crypto projects, December 2026](/guides/most-active-crypto-projects-github-december-2026) and [top 50 most active open source projects](/guides/top-50-most-active-open-source-projects-2026).

## Build with Riftn

Want a feature built? Post it on [riftn.com/build](https://riftn.com/build) and watch it ship, or open [riftn.com](https://riftn.com) to watch, stream and post.

Comparing social networks too? See the [best decentralized social media platforms](/guides/best-decentralised-social-media-platforms-2026) and the [top 10 alternative social media apps](/guides/top-10-alternative-social-media-apps-2026).`,
  bannerImage: '/media/open-source-projects-most-github-commits-december-2026-card.jpg',
  bannerImageAlt: 'Most commits in open source: 301 projects ranked by GitHub commits from September to December 2026, by Riftn',
  author: { name: 'Riftn Team' },
  publishedAt: '2026-12-09T21:00:00.000Z',
  updatedAt: '2026-12-09T21:00:00.000Z',
  tags: ['open source', 'GitHub commits', 'GitHub', 'leaderboard', 'Chromium', 'Linux', 'AI', 'crypto', 'developers', 'Riftn'],
  readingTime: 10,
  featured: false,
  status: 'published',
  seoTitle: 'Most GitHub Commits in Open Source, December 2026 | Riftn',
  seoDescription: '90 days of GitHub commits across 301 open source projects, crypto and non-crypto. Chromium leads with 53,950. Full top 100, bots removed, and where Riftn ranks.',
};
