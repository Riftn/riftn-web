import { BlogPost } from '@/types/blog';

export const mostActiveCryptoDecember2026Post: BlogPost = {
  id: 'most-active-crypto-projects-github-december-2026',
  slug: 'most-active-crypto-projects-github-december-2026',
  title: 'Most Active Crypto Projects on GitHub: December 2026 Update',
  excerpt: 'We re-ran our crypto GitHub leaderboard for 10 September to 9 December 2026. ElizaOS still leads, Arbitrum and Aleo jumped, Bitcoin projects barely use AI, and Riftn climbed from #10 to #7.',
  content: `Code is harder to fake than a price chart. In October we counted every commit and every active developer behind 270 crypto projects and ranked the 100 busiest. This is the December update: same formula, a fresh 90-day window from 10 September to 9 December 2026, and 63 more projects checked for a place on the list.

ElizaOS still leads with 88 out of 100. DefiLlama and MetaMask hold second and third. Arbitrum, Aleo and Zeus made the biggest jumps, Zama and the Zashi wallet took the biggest falls, and Taiko, Mempool and Cosmos entered the top 100. AI now gets credit on about 1 in 5 commits, but almost never in Bitcoin projects. Riftn climbed from #10 to #7.

The full October list is still online as [the top 100 crypto projects of 2026](/guides/top-100-crypto-projects-2026), so you can compare any project line by line.

![How we scored the most active crypto projects on GitHub in December 2026: 163 projects, 206 public repos, 90 days from 10 September to 9 December 2026, bots and AI-agent-only commits removed, 50 points for commits and 50 for developers](/media/fig-crypto-dec-2026-method.jpg)

## How we scored the December update

- **Projects:** the 100 projects from October's list plus 63 challengers, including Uniswap, Aave, Lido, OpenZeppelin, Cosmos, Stellar, Taiko, zkSync, Farcaster and Mempool. In total we cloned 206 public repositories.
- **Window:** 10 September to 9 December 2026, 90 days, on each repository's default branch.
- **Commits (50 points):** non-merge commits. Bots such as Dependabot and Renovate are removed, and so are commits written entirely by an AI coding agent. Commits a fork pulled in from its upstream project are removed too.
- **Developers (50 points):** unique human authors in the same window, merged when one person commits under several names or emails.
- **Scale:** both halves use a log scale against the leader, so a project needs plenty of code and plenty of people to score high.
- **ElizaOS:** its main branch restarted with a fresh history on 13 November. We counted that branch and the older develop-v3 branch together and removed duplicates, so its full 90 days count.
- **Riftn:** Riftn publishes this list and uses the same formula. Its developer count adds its in-app builders/prompt engineers, the community members whose feature requests were filed or shipped on its public request board in the window, as in October. Riftn's entry below shows both numbers.

GitHub activity measures building in public. It does not measure price, users or security, and some strong teams build in private. Nothing here is investment advice.

## The top 10 most active crypto projects in December 2026

![The top 10 most active crypto projects on GitHub in December 2026 by activity score: ElizaOS 88, DefiLlama 87, MetaMask 86, Ledger Live 81, Trezor 79, Solana 78, Riftn 77, Erigon 75, Foundry 75, Nethermind 74](/media/fig-crypto-dec-2026-top10.jpg)

### #1 ElizaOS: 88/100

- **Activity:** 15,690 commits from 125 developers, still the most commits of any crypto project by double.
- **Change since October:** steady at #1. Commits dipped from 17,062 and developers from 147.
- **What it is:** an open source framework for AI agents that hold wallets and act on chain, started by the ai16z community. 29% of its commits credit an AI coding tool.
- **Repo:** [elizaOS/eliza](https://github.com/elizaOS/eliza)

### #2 DefiLlama: 87/100

- **Activity:** 1,386 commits from 550 developers, the biggest crowd on the list for the second time running.
- **Change since October:** steady at #2, with 38 more contributors.
- **What it is:** the open adapters behind DefiLlama's TVL numbers. Each DeFi protocol writes its own adapter, so hundreds of teams touch one repo.
- **Repo:** [DefiLlama/DefiLlama-Adapters](https://github.com/DefiLlama/DefiLlama-Adapters)

### #3 MetaMask: 86/100

- **Activity:** 5,976 commits from 168 developers across the extension, the mobile app and the shared core.
- **Change since October:** steady at #3, up 2 points. Commits rose from 4,704.
- **AI:** 41% of MetaMask's commits credit an AI tool, the highest share in the top 10.
- **Repos:** [MetaMask/metamask-extension](https://github.com/MetaMask/metamask-extension), [metamask-mobile](https://github.com/MetaMask/metamask-mobile) and [core](https://github.com/MetaMask/core)

### #4 Ledger Live: 81/100

- **Activity:** 7,659 commits from 81 developers, the second most commits on the list.
- **Change since October:** steady at #4. Commits rose from 5,915.
- **What it is:** the desktop and mobile app for Ledger hardware wallets.
- **Repo:** [LedgerHQ/ledger-live](https://github.com/LedgerHQ/ledger-live)

### #5 Trezor: 79/100

- **Activity:** 4,610 commits from 87 developers across Trezor Suite and the firmware.
- **Change since October:** up from #6, passing Solana. Commits rose from 3,872.
- **Repos:** [trezor/trezor-suite](https://github.com/trezor/trezor-suite) and [trezor/trezor-firmware](https://github.com/trezor/trezor-firmware)

### #6 Solana: 78/100

- **Activity:** 2,530 commits from 112 developers across two validator clients.
- **Change since October:** down one place. Activity held steady, Trezor simply grew faster.
- **AI:** 1% of commits credit an AI tool, one of the lowest shares among large projects.
- **Repos:** [anza-xyz/agave](https://github.com/anza-xyz/agave) and [firedancer-io/firedancer](https://github.com/firedancer-io/firedancer)

### #7 Riftn: 77/100

- **Activity:** 7,539 commits, the third most of all 163 projects. 46 developers: 1 on GitHub and 45 in-app builders/prompt engineers whose requests were filed or shipped on the request board.
- **Change since October:** up from #10, 7 points higher. Commits rose from 5,525 and builders from 25.
- **What it is:** a social media protocol where posts, tips and subscriptions run on chain and the community decides what gets built.
- **Repos:** [Riftn/riftn-web](https://github.com/Riftn/riftn-web), [Riftn/riftn-mobile](https://github.com/Riftn/riftn-mobile) and the [request board](https://riftn.com/build)

### #8 Erigon: 75/100

- **Activity:** 2,123 commits from 84 developers.
- **Change since October:** up from #12, the biggest climb in the top 10. Its developer count rose from 49 to 84.
- **What it is:** an Ethereum client built for archive nodes and speed.
- **Repo:** [erigontech/erigon](https://github.com/erigontech/erigon)

### #9 Foundry: 75/100

- **Activity:** 1,564 commits from 101 developers.
- **Change since October:** down one place, but up 3 points. Contributors rose from 75 to 101.
- **What it is:** the most popular toolkit for writing and testing smart contracts.
- **Repo:** [foundry-rs/foundry](https://github.com/foundry-rs/foundry)

### #10 Nethermind: 74/100

- **Activity:** 2,618 commits from 69 developers.
- **Change since October:** down one place, up 4 points. Commits rose from 1,765.
- **What it is:** the Ethereum execution client written in C#.
- **Repo:** [NethermindEth/nethermind](https://github.com/NethermindEth/nethermind)

Ethereum itself (Geth plus the protocol specs) slipped from #7 to #11 with 734 commits and 137 developers. Count its clients together, though, and Ethereum is still the busiest ecosystem by far: Nethermind, Erigon, Reth, Besu, Lodestar, Nimbus, Prysm, Lighthouse, Teku and Grandine all made the top 100.

## The full top 100 at a glance

Each line shows the December score, the October rank and the move since then, the project type, and the 90-day commits and developers.

### #1 to #50

1. **ElizaOS**: 88/100 (October #1, no change). AI. 15,690 commits, 125 developers.
2. **DefiLlama**: 87/100 (October #2, no change). Infrastructure. 1,386 commits, 550 developers.
3. **MetaMask**: 86/100 (October #3, no change). Wallet. 5,976 commits, 168 developers.
4. **Ledger Live**: 81/100 (October #4, no change). Wallet. 7,659 commits, 81 developers.
5. **Trezor**: 79/100 (October #6, +1). Wallet. 4,610 commits, 87 developers.
6. **Solana**: 78/100 (October #5, -1). Blockchain. 2,530 commits, 112 developers.
7. **Riftn**: 77/100 (October #10, +3). Social and messaging. 7,539 commits, 46 developers (1 on GitHub and 45 in-app builders/prompt engineers).
8. **Erigon**: 75/100 (October #12, +4). Ethereum client. 2,123 commits, 84 developers.
9. **Foundry**: 75/100 (October #8, -1). Developer tools. 1,564 commits, 101 developers.
10. **Nethermind**: 74/100 (October #9, -1). Ethereum client. 2,618 commits, 69 developers.
11. **Ethereum**: 73/100 (October #7, -4). Blockchain. 734 commits, 137 developers.
12. **Reth**: 71/100 (October #11, -1). Ethereum client. 1,069 commits, 78 developers.
13. **Bitcoin**: 69/100 (October #13, no change). Blockchain. 778 commits, 77 developers.
14. **Zcash**: 68/100 (October #14, no change). Privacy. 1,233 commits, 51 developers.
15. **Miden**: 67/100 (October #16, +1). Layer 2. 824 commits, 58 developers.
16. **Tempo**: 67/100 (October #17, +1). Blockchain. 1,089 commits, 48 developers.
17. **Besu**: 67/100 (October #26, +9). Ethereum client. 567 commits, 72 developers.
18. **Cardano**: 66/100 (October #18, no change). Blockchain. 1,361 commits, 37 developers.
19. **Arbitrum**: 66/100 (October #38, +19). Layer 2. 2,529 commits, 23 developers.
20. **Optimism**: 66/100 (October #20, no change). Layer 2. 781 commits, 50 developers.
21. **viem and wagmi**: 66/100 (October #28, +7). Developer tools. 431 commits, 74 developers.
22. **Polkadot**: 65/100 (October #23, +1). Blockchain. 387 commits, 77 developers.
23. **Chainlink**: 64/100 (October #19, -4). Infrastructure. 396 commits, 63 developers.
24. **CoW Protocol**: 64/100 (October #27, +3). DeFi. 936 commits, 35 developers.
25. **Aleo**: 64/100 (October #53, +28). Privacy. 1,692 commits, 23 developers.
26. **Status**: 63/100 (October #24, -2). Social and messaging. 1,733 commits, 21 developers.
27. **OneKey**: 63/100 (October #33, +6). Wallet. 1,310 commits, 25 developers.
28. **CCXT**: 63/100 (October #15, -13). Developer tools. 555 commits, 44 developers.
29. **Core Lightning**: 62/100 (October #48, +19). Bitcoin and Lightning. 725 commits, 35 developers.
30. **Alloy**: 62/100 (October #30, no change). Developer tools. 385 commits, 52 developers.
31. **Safe**: 62/100 (October #31, no change). Wallet. 895 commits, 29 developers.
32. **Ambire**: 62/100 (October #50, +18). Wallet. 2,088 commits, 16 developers.
33. **Hedera**: 62/100 (October #34, +1). Blockchain. 603 commits, 37 developers.
34. **Rotki**: 62/100 (October #49, +15). Infrastructure. 1,536 commits, 19 developers.
35. **Zeus**: 61/100 (October #62, +27). Bitcoin and Lightning. 1,885 commits, 16 developers.
36. **Celestia**: 61/100 (October #41, +5). Blockchain. 679 commits, 32 developers.
37. **XRP Ledger**: 61/100 (October #37, no change). Blockchain. 409 commits, 44 developers.
38. **Base**: 61/100 (October #21, -17). Layer 2. 1,005 commits, 24 developers.
39. **Bisq**: 61/100 (October #36, -3). Bitcoin and Lightning. 1,767 commits, 16 developers.
40. **Starknet**: 61/100 (October #29, -11). Layer 2. 261 commits, 58 developers.
41. **Hardhat**: 61/100 (October #39, -2). Developer tools. 505 commits, 37 developers.
42. **Sui**: 61/100 (October #25, -17). Blockchain. 478 commits, 38 developers.
43. **Cashu**: 61/100 (October #43, no change). Bitcoin and Lightning. 470 commits, 38 developers.
44. **Lodestar**: 61/100 (October #58, +14). Ethereum client. 738 commits, 28 developers.
45. **Internet Computer**: 60/100 (October #35, -10). Blockchain. 698 commits, 27 developers.
46. **IOTA**: 60/100 (October #47, +1). Blockchain. 564 commits, 29 developers.
47. **Curve**: 59/100 (October #45, -2). DeFi. 2,099 commits, 11 developers.
48. **Morpho**: 59/100 (October #54, +6). DeFi. 1,338 commits, 15 developers.
49. **Dash**: 59/100 (October #60, +11). Blockchain. 1,827 commits, 12 developers.
50. **LDK**: 58/100 (October #40, -10). Bitcoin and Lightning. 375 commits, 31 developers.

### #51 to #100

51. **Lightning (LND)**: 58/100 (October #68, +17). Bitcoin and Lightning. 703 commits, 20 developers.
52. **NEAR**: 58/100 (October #71, +19). Blockchain. 400 commits, 29 developers.
53. **BTCPay Server**: 58/100 (October #75, +22). Bitcoin and Lightning. 396 commits, 29 developers.
54. **Blockstream Green**: 58/100 (October #44, -10). Bitcoin and Lightning. 408 commits, 27 developers.
55. **Fedimint**: 57/100 (October #59, +4). Bitcoin and Lightning. 513 commits, 23 developers.
56. **Nimbus**: 57/100 (October #64, +8). Ethereum client. 322 commits, 31 developers.
57. **GMX**: 57/100 (October #77, +20). DeFi. 1,260 commits, 12 developers.
58. **Linea**: 57/100 (October #55, -3). Layer 2. 399 commits, 25 developers.
59. **Monero**: 57/100 (October #42, -17). Privacy. 282 commits, 31 developers.
60. **Filecoin**: 57/100 (October #79, +19). Infrastructure. 203 commits, 38 developers.
61. **Aptos**: 56/100 (October #63, +2). Blockchain. 405 commits, 23 developers.
62. **Anchor**: 56/100 (October #74, +12). Developer tools. 130 commits, 49 developers.
63. **Sei**: 56/100 (October #65, +2). Blockchain. 618 commits, 17 developers.
64. **Prysm**: 56/100 (October #61, -3). Ethereum client. 329 commits, 26 developers.
65. **BitBox**: 56/100 (October #57, -8). Wallet. 517 commits, 19 developers.
66. **Monad**: 56/100 (October #52, -14). Blockchain. 322 commits, 26 developers.
67. **Zashi (Zcash wallet)**: 56/100 (October #32, -35). Wallet. 1,591 commits, 8 developers.
68. **Akash**: 55/100 (October #66, -2). Infrastructure. 1,331 commits, 9 developers.
69. **Aztec**: 55/100 (October #56, -13). Privacy. 387 commits, 21 developers.
70. **Plonky3**: 55/100 (October #46, -24). Developer tools. 362 commits, 21 developers.
71. **Jolt**: 55/100 (October #88, +17). Developer tools. 377 commits, 20 developers.
72. **Mina**: 55/100 (October #72, no change). Blockchain. 1,130 commits, 9 developers.
73. **Solidity**: 54/100 (October #67, -6). Developer tools. 264 commits, 24 developers.
74. **Breez**: 54/100 (October #69, -5). Bitcoin and Lightning. 691 commits, 12 developers.
75. **Avalanche**: 54/100 (October #86, +11). Blockchain. 326 commits, 20 developers.
76. **Polygon**: 54/100 (October #80, +4). Blockchain. 232 commits, 24 developers.
77. **Zama**: 53/100 (October #22, -55). Privacy. 306 commits, 19 developers.
78. **Electrum**: 53/100 (October #73, -5). Bitcoin and Lightning. 371 commits, 16 developers.
79. **Unstoppable Wallet**: 53/100 (October #83, +4). Wallet. 899 commits, 8 developers.
80. **Lighthouse**: 53/100 (October #51, -29). Ethereum client. 141 commits, 29 developers.
81. **Freqtrade**: 52/100 (October #81, no change). Developer tools. 387 commits, 14 developers.
82. **Teku**: 52/100 (October #82, no change). Ethereum client. 306 commits, 16 developers.
83. **Rocket Pool**: 52/100 (October #85, +2). DeFi. 309 commits, 15 developers.
84. **Rabby**: 52/100 (October #95, +11). Wallet. 541 commits, 10 developers.
85. **Cake Wallet**: 51/100 (October #94, +9). Wallet. 264 commits, 16 developers.
86. **Bittensor**: 51/100 (October #78, -8). AI. 566 commits, 9 developers.
87. **Stacks**: 51/100 (October #90, +3). Bitcoin and Lightning. 228 commits, 17 developers.
88. **LI.FI**: 50/100 (October #89, +1). DeFi. 338 commits, 12 developers.
89. **ethPandaOps**: 50/100 (October #84, -5). Ethereum client. 223 commits, 15 developers.
90. **Hyperlane**: 50/100 (October #76, -14). Infrastructure. 436 commits, 9 developers.
91. **XMTP**: 50/100 (October #70, -21). Social and messaging. 737 commits, 6 developers.
92. **Bitcoin Dev Kit**: 50/100 (October #92, no change). Bitcoin and Lightning. 91 commits, 26 developers.
93. **Espresso**: 49/100 (October #99, +6). Blockchain. 352 commits, 10 developers.
94. **Taiko**: 49/100 (new). Layer 2. 124 commits, 20 developers.
95. **Blockscout**: 49/100 (October #93, -2). Infrastructure. 356 commits, 9 developers.
96. **Grandine**: 48/100 (October #87, -9). Ethereum client. 259 commits, 11 developers.
97. **Mempool**: 48/100 (new). Infrastructure. 252 commits, 11 developers.
98. **Euler**: 48/100 (October #96, -2). DeFi. 455 commits, 7 developers.
99. **Cosmos**: 46/100 (new). Blockchain. 68 commits, 20 developers.
100. **Wasabi**: 46/100 (October #100, no change). Bitcoin and Lightning. 132 commits, 12 developers.

## The biggest climbers since October

![Biggest climbers since October 2026: Aleo up 28 places to #25, Zeus up 27 to #35, BTCPay Server up 22 to #53, GMX up 20 to #57, Arbitrum, Core Lightning, NEAR and Filecoin up 19](/media/fig-crypto-dec-2026-climbers.jpg)

- **Aleo, #53 to #25.** Commits jumped from 668 to 1,692 and developers from 17 to 23. Aleo also leans on AI more than any other project here: 81% of its commits credit an AI tool.
- **Zeus, #62 to #35.** The Bitcoin and Lightning wallet grew from 9 developers to 16 and from 1,276 commits to 1,885, with no AI credits at all.
- **BTCPay Server, #75 to #53.** 396 commits from 29 developers, up from 255 and 21.
- **GMX, #77 to #57.** 1,260 commits, up from 937.
- **Arbitrum, #38 to #19.** The same 23 developers more than tripled their output, from 784 commits to 2,529.
- **Core Lightning, NEAR and Filecoin** each climbed 19 places. Filecoin's contributor count rose from 28 to 38.

## The biggest fallers

![Biggest fallers since October 2026: Zama down 55 places to #77, Zashi down 35 to #67, Lighthouse down 29 to #80, Plonky3 down 24 to #70, XMTP down 21 to #91, TON, Sui and Base down 17](/media/fig-crypto-dec-2026-fallers.jpg)

- **Zama, #22 to #77.** Its fhevm repository was not publicly reachable when we collected data, so only tfhe-rs counts this time. That explains most of the drop.
- **Zashi, #32 to #67.** The Zcash wallet still shipped 1,591 commits, but from 8 developers instead of 14.
- **Lighthouse, #51 to #80.** Commits fell from 230 to 141 and developers from 37 to 29.
- **XMTP, #70 to #91.** Output held at 737 commits, but its developer count halved to 6.
- **TON, #91 to #108,** out of the top 100. Commits fell from 330 to 181.
- **Sui and Base** both fell 17 places. Base's older node repository went quiet in early September while its Rust node kept shipping.

**New in the top 100:** Taiko (#94), the Ethereum rollup, with 124 commits from 20 developers. Mempool (#97), the Bitcoin block explorer, with 252 commits from 11. Cosmos (#99), counting the Cosmos SDK and CometBFT, with 68 commits from 20. **Out:** TON and Kaia.

## Who ships the most code

![Most commits from 10 September to 9 December 2026: ElizaOS 15,690, Ledger Live 7,659, Riftn 7,539, MetaMask 5,976, Trezor 4,610, Nethermind 2,618, Solana 2,530, Arbitrum 2,529](/media/fig-crypto-dec-2026-commits.jpg)

The 99 other projects in this top 100 logged 105,930 commits from 3,944 developers. October's list logged 91,873 from 3,216. App teams lead on raw output: a wallet, an agent framework and a social protocol hold the top three spots, while the busiest blockchains ship fewer but larger changes.

## The biggest developer crowds

![Most developers from 10 September to 9 December 2026: DefiLlama 550, MetaMask 168, Ethereum 137, ElizaOS 125, Solana 112, Foundry 101, Trezor 87, Erigon 84](/media/fig-crypto-dec-2026-devs.jpg)

DefiLlama's 550 contributors dwarf everyone else because every new DeFi protocol sends its own small patch. Behind it, MetaMask, Ethereum, ElizaOS, Solana and Foundry each draw more than 100 people a quarter.

## AI writes more of crypto's code, except in Bitcoin

![Share of commits that credit an AI tool: top 100 in October 17.6%, top 100 in December 21.3%, Bitcoin and Lightning projects 4.6%, everything else 23.0%, Aleo 81%, LI.FI 78%, Internet Computer 74%, Aptos 71%](/media/fig-crypto-dec-2026-ai.jpg)

- **21.3% of commits now credit AI,** counting a co-author line that names an AI tool or a commit written by an AI agent. In October it was 17.6%. Developers can delete those lines, so the true share is higher.
- **92 of the 99 projects** have at least one AI-credited commit.
- **Bitcoin is the exception.** Across the 16 Bitcoin and Lightning projects in the top 100 the share is 4.6%. Everywhere else it is 23%. Bitcoin Core credits AI on 1 commit out of 778, and Zeus, LND, Electrum and Monero on none.
- **The heaviest users** are Aleo (81%), LI.FI (78%), Internet Computer (74%), Aptos (71%), Monad and Mina (70% each).

The pattern matches what we saw in October: communities that let anyone build with AI ship faster, and the projects that guard their code most closely still write it by hand.

## Crypto social: who is still building

![Crypto social projects by GitHub activity score: Riftn 77 (#7), Status 63 (#26), XMTP 50 (#91), Farcaster 39 (#118)](/media/fig-crypto-dec-2026-social.jpg)

We checked every crypto social and messaging project we could find with public code. Riftn leads at #7. Status, the private messenger and wallet, sits at #26 with 1,733 commits from 21 developers. XMTP is at #91 and Farcaster at #118, with 62 commits from 8 developers across its Snapchain and hub repos.

Three well-known names had no commits at all on the default branch of the public repos we checked during the window: Lens (lens-v3, last commit March 2026), Zora (zora-protocol, last commit August) and Towns (last commit July). Their teams may work in other or private repos, but their public code went quiet.

## Where Riftn ranks: #7

![Riftn feature requests shipped from the public request board: 40 from 10 to 30 September, 10 in October, 484 in November and 791 from 1 to 9 December 2026](/media/fig-crypto-dec-2026-riftn.jpg)

Riftn scores 77 out of 100, up from 70, and climbs from #10 to #7. Its web and mobile apps took 7,539 commits in 90 days, behind only ElizaOS and Ledger Live.

The developer count is where Riftn differs from everyone else, so here are both numbers. One person commits to Riftn's GitHub. The other 45 are in-app builders/prompt engineers: community members who asked for something on the [request board](https://riftn.com/build) that was filed or shipped in the window. They describe the feature, it gets built with AI, and it ships. Between 10 September and 9 December the board took 1,377 requests and shipped 1,325 of them, and 791 of those shipped in the first nine days of December.

Counted on GitHub alone, with 1 developer, Riftn would score 52 and rank #83. Counted the way we count builders, it ranks #7.

> Disclosure: Riftn publishes this index. It uses the same formula as every other project, with its in-app builders/prompt engineers counted as developers. The owner's own requests are not counted.

## Frequently asked questions

### What is the most active crypto project on GitHub in December 2026?

ElizaOS, the AI agent framework, with 15,690 commits from 125 developers between 10 September and 9 December 2026 and a score of 88 out of 100. DefiLlama (87) and MetaMask (86) follow.

### Which crypto project has the most developers?

DefiLlama, with 550 contributors in 90 days to its open TVL adapters. MetaMask (168), Ethereum (137), ElizaOS (125) and Solana (112) follow.

### Which crypto projects climbed the most since October 2026?

Aleo climbed 28 places to #25, Zeus 27 places to #35, BTCPay Server 22 to #53, GMX 20 to #57, and Arbitrum, Core Lightning, NEAR and Filecoin 19 each.

### How much crypto code is written with AI?

21.3% of commits in the top 100 credit an AI tool, up from 17.6% in October. Bitcoin and Lightning projects are the exception at 4.6%.

### Where does Riftn rank?

#7, with 77 out of 100 from 7,539 commits and 46 developers: 1 on GitHub and 45 in-app builders/prompt engineers whose requests were filed or shipped on its public request board. On GitHub alone it would rank #83.

### How did you measure GitHub activity?

We cloned 206 public repositories behind 163 crypto projects and counted non-merge commits and unique human authors on the default branch between 10 September and 9 December 2026, with bots, AI-agent-only commits and upstream fork commits removed. Commits and developers are each worth 50 points on a log scale against the leader.

### When is the next update?

March 2027, covering December to March.

## Sources

- Public GitHub repositories of every project listed, cloned on 9 December 2026. Repository names are in each top 10 entry and in the [October edition](/guides/top-100-crypto-projects-2026).
- The [Riftn request board](https://riftn.com/build), read on 9 December 2026.
- Earlier editions: [top 100 crypto projects of 2026](/guides/top-100-crypto-projects-2026), [top 50 blockchain projects](/guides/top-50-blockchain-projects-2026) and [top 50 open source projects](/guides/top-50-most-active-open-source-projects-2026).

## Build with Riftn

Want a say in what gets built? Post a request on [riftn.com/build](https://riftn.com/build), or open [riftn.com](https://riftn.com) to watch, stream and post.`,
  bannerImage: '/media/most-active-crypto-projects-github-december-2026-banner-r2.jpg',
  bannerImageAlt: 'Most active in crypto: the December 2026 update of the crypto GitHub activity leaderboard, by Riftn',
  author: { name: 'Riftn Team' },
  publishedAt: '2026-12-09T18:00:00.000Z',
  updatedAt: '2026-12-09T18:00:00.000Z',
  tags: ['crypto', 'GitHub activity', 'crypto developers', 'leaderboard', 'AI', 'Bitcoin', 'Ethereum', 'Solana', 'open source', 'Riftn'],
  readingTime: 12,
  featured: false,
  status: 'published',
  seoTitle: 'Most Active Crypto Projects on GitHub, December 2026 | Riftn',
  seoDescription: 'December 2026 update of the top 100 crypto projects by GitHub activity: 163 projects, 90 days of commits, the biggest climbers and fallers, and how much code AI writes.',
};
