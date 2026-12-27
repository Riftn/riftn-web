import { BlogPost } from '@/types/blog';

export const blockchainsMostCommits2026Post: BlogPost = {
  id: 'blockchains-most-github-commits-december-2026',
  slug: 'blockchains-most-github-commits-december-2026',
  title: 'Blockchains With the Most GitHub Commits: December 2026',
  excerpt: 'We ranked 67 blockchain projects by their GitHub commits from 10 September to 9 December 2026. Solana beats Arbitrum by a single commit, Ethereum\'s code lives in ten client teams, and Bitcoin still writes its code by hand.',
  content: `Which blockchain ships the most code? We counted every commit from 10 September to 9 December 2026 in the public GitHub repositories of 67 blockchain projects, from Bitcoin and Ethereum to rollups, privacy chains and data networks, and ranked them on commits alone.

Solana leads with 2,530 commits, exactly one more than Arbitrum's 2,529. Dash, Aleo and Cardano complete the top five. Bitcoin ranks #11 and Ethereum's core repos #13, but most of Ethereum's code lives with independent client teams. Counted with them, Ethereum logged 9,299 commits.

Developer counts, stars and token prices play no part here. For a score that weighs developers too, see our [top 50 blockchain projects](/guides/top-50-blockchain-projects-2026).

## How we counted

![How we counted blockchain commits: 67 blockchain projects, 90 days from 10 September to 9 December 2026, default branch only, merge commits, bots and AI-agent-only commits removed](/media/fig-chain-commits-2026-method.jpg)

- **Projects:** 67 blockchains and blockchain networks: layer 1s, layer 2s, privacy chains, Bitcoin layers, oracles, storage and data networks. For each we took the main node or protocol repositories, 1 to 3 per project.
- **Window:** 10 September to 9 December 2026, 90 days.
- **What counts:** non-merge commits on each repository's default branch.
- **What does not count:** commits from bots such as Dependabot and Renovate, commits written entirely by an AI coding agent, and commits a fork copied from its upstream project. BNB Chain's Geth fork and Dash's Bitcoin Core fork only count their own work.
- **Ethereum's clients:** we rank Geth and the Ethereum specs as "Ethereum", and show the independent client teams in their own section below.

Five projects had no commits on a public default branch we could reach in the window: Gnosis Chain, MegaETH, Eclipse, Movement and Penumbra. zkSync (3 commits) and Injective (1) were close to silent in public.

## The 10 blockchains with the most commits

![The 10 blockchains with the most GitHub commits from 10 September to 9 December 2026: Solana 2,530, Arbitrum 2,529, Dash 1,827, Aleo 1,692, Cardano 1,361, Zcash 1,233, Mina 1,130, Tempo 1,089, Base 1,005, Miden 824](/media/fig-chain-commits-2026-top10.jpg)

### #1 Solana: 2,530 commits

- **Who:** 112 developers across two validator clients, Anza's Agave and Jump's Firedancer.
- **AI:** 1% of commits credit an AI tool.
- **Repos:** [anza-xyz/agave](https://github.com/anza-xyz/agave) and [firedancer-io/firedancer](https://github.com/firedancer-io/firedancer)

### #2 Arbitrum: 2,529 commits

- **Who:** 23 developers, about 110 commits each.
- **What it is:** the Ethereum rollup behind Arbitrum One, built by Offchain Labs.
- **Repos:** [OffchainLabs/nitro](https://github.com/OffchainLabs/nitro) and [nitro-contracts](https://github.com/OffchainLabs/nitro-contracts)

### #3 Dash: 1,827 commits

- **Who:** 12 developers, 152 commits each.
- **AI:** 42% of commits credit an AI tool, and we removed another 286 written by AI agents alone.
- **Repo:** [dashpay/dash](https://github.com/dashpay/dash). Dash started as a Bitcoin fork, so we removed the Bitcoin Core commits it pulls in.

### #4 Aleo: 1,692 commits

- **Who:** 23 developers.
- **AI:** 81% of commits credit an AI tool, the highest share of any blockchain.
- **Repos:** [ProvableHQ/snarkOS](https://github.com/ProvableHQ/snarkOS) and [snarkVM](https://github.com/ProvableHQ/snarkVM)

### #5 Cardano: 1,361 commits

- **Who:** 37 developers.
- **Repos:** [cardano-node](https://github.com/IntersectMBO/cardano-node), [cardano-ledger](https://github.com/IntersectMBO/cardano-ledger) and [ouroboros-consensus](https://github.com/IntersectMBO/ouroboros-consensus), now run by Intersect.

### #6 Zcash: 1,233 commits

- **Who:** 51 developers.
- **Repos:** [ZcashFoundation/zebra](https://github.com/ZcashFoundation/zebra), the Rust node, and [zcash/librustzcash](https://github.com/zcash/librustzcash)

### #7 Mina: 1,130 commits

- **Who:** 9 developers.
- **AI:** 70% of commits credit an AI tool.
- **Repos:** [MinaProtocol/mina](https://github.com/MinaProtocol/mina) and [o1-labs/proof-systems](https://github.com/o1-labs/proof-systems)

### #8 Tempo: 1,089 commits

- **Who:** 48 developers.
- **What it is:** the payments chain backed by Stripe and Paradigm.
- **Repo:** [tempoxyz/tempo](https://github.com/tempoxyz/tempo)

### #9 Base: 1,005 commits

- **Who:** 24 developers.
- **What it is:** Coinbase's Ethereum layer 2. Most of the work now goes into its Rust node.
- **Repo:** [base/node-reth](https://github.com/base/node-reth)

### #10 Miden: 824 commits

- **Who:** 58 developers.
- **What it is:** a zero-knowledge rollup that spun out of Polygon.
- **Repos:** [0xMiden/miden-vm](https://github.com/0xMiden/miden-vm), [miden-node](https://github.com/0xMiden/miden-node) and [miden-client](https://github.com/0xMiden/miden-client)

Just outside the top 10: Bitcoin (778), Optimism (764), Ethereum's core repos (734), Internet Computer (698) and Celestia (679).

## All 67 blockchains ranked by commits

Each line shows the commits from 10 September to 9 December 2026 and the kind of chain. Projects with the same count share a rank.

### #1 to #31

1. **Solana**: 2,530 commits. Layer 1.
2. **Arbitrum**: 2,529 commits. Layer 2.
3. **Dash**: 1,827 commits. Payments.
4. **Aleo**: 1,692 commits. Privacy.
5. **Cardano**: 1,361 commits. Layer 1.
6. **Zcash**: 1,233 commits. Privacy.
7. **Mina**: 1,130 commits. Layer 1.
8. **Tempo**: 1,089 commits. Payments.
9. **Base**: 1,005 commits. Layer 2.
10. **Miden**: 824 commits. Layer 2.
11. **Bitcoin**: 778 commits. Bitcoin.
12. **Optimism**: 764 commits. Layer 2.
13. **Ethereum**: 734 commits. Layer 1.
14. **Internet Computer**: 698 commits. Layer 1.
15. **Celestia**: 679 commits. Data availability.
16. **Lightning Network**: 676 commits. Bitcoin layer 2.
17. **Sei**: 618 commits. Layer 1.
18. **Hedera**: 603 commits. Layer 1.
19. **Bittensor**: 566 commits. AI network.
20. **IOTA**: 551 commits. Layer 1.
20. **Celo**: 551 commits. Layer 2.
22. **Sui**: 478 commits. Layer 1.
23. **XRP Ledger**: 409 commits. Layer 1.
24. **Aptos**: 405 commits. Layer 1.
25. **NEAR**: 400 commits. Layer 1.
26. **Linea**: 399 commits. Layer 2.
27. **Chainlink**: 396 commits. Oracle network.
28. **Polkadot**: 387 commits. Layer 0.
29. **Espresso**: 352 commits. Shared sequencer.
30. **Avalanche**: 326 commits. Layer 1.
31. **Monad**: 322 commits. Layer 1.

### #32 to #63

32. **Zama**: 306 commits. Privacy.
33. **Monero**: 282 commits. Privacy.
34. **MultiversX**: 269 commits. Layer 1.
35. **Aztec**: 263 commits. Privacy.
36. **Starknet**: 261 commits. Layer 2.
37. **Polygon**: 230 commits. Sidechain.
38. **Stacks**: 228 commits. Bitcoin layer 2.
39. **BNB Chain**: 207 commits. Layer 1.
40. **Filecoin**: 203 commits. Storage network.
40. **Arweave**: 203 commits. Storage network.
42. **TON**: 181 commits. Layer 1.
43. **Flow**: 149 commits. Layer 1.
44. **Kaia**: 139 commits. Layer 1.
45. **Sonic**: 132 commits. Layer 1.
46. **Decred**: 128 commits. Layer 1.
47. **Taiko**: 124 commits. Layer 2.
48. **Stellar**: 101 commits. Payments.
49. **Cosmos**: 99 commits. Appchain framework.
50. **Algorand**: 86 commits. Layer 1.
51. **Hyperledger Fabric**: 81 commits. Enterprise blockchain.
52. **Ergo**: 70 commits. Layer 1.
53. **Wormhole**: 54 commits. Cross-chain bridge.
54. **Ethereum Classic**: 53 commits. Layer 1.
55. **Berachain**: 29 commits. Layer 1.
55. **Namada**: 29 commits. Privacy.
57. **Kaspa**: 23 commits. Layer 1.
58. **Fuel**: 18 commits. Layer 2.
59. **Nockchain**: 14 commits. Layer 1.
60. **Scroll**: 12 commits. Layer 2.
61. **zkSync**: 3 commits. Layer 2.
62. **Injective**: 1 commit. Layer 1.
63. **Gnosis Chain**: 0 commits. Layer 1.
63. **MegaETH**: 0 commits. Layer 2.
63. **Eclipse**: 0 commits. Layer 2.
63. **Movement**: 0 commits. Layer 2.
63. **Penumbra**: 0 commits. Privacy.

## Ethereum is many teams

![Ethereum client teams by commits, 10 September to 9 December 2026: Nethermind 2,618, Erigon 2,123, Reth 1,069, Lodestar 738, Geth and specs 734, Besu 567, Prysm 329, Nimbus 322, Teku 306, Grandine 259, Lighthouse 234](/media/fig-chain-commits-2026-eth.jpg)

Ethereum ranks only #13 if you count Geth and the protocol specs. That undercounts it. Ethereum runs on independent clients built by separate teams, and no single repo holds its code.

- **Nethermind alone** logged 2,618 commits, more than any blockchain on the list.
- **Ten client teams** logged 8,565 commits between them. Add Geth and the specs and Ethereum reaches 9,299, more than Solana, Arbitrum, Dash and Aleo combined.
- **Lighthouse** builds on its unstable branch, so we counted that branch instead of its release branch.

## Layer 1s still write most of the code

![Commits by kind of blockchain, 10 September to 9 December 2026: layer 1s 15,860 from 35 projects, layer 2s 6,490 from 11, privacy chains 3,805 from 6, data, oracle and storage networks 2,453 from 7, Bitcoin and its layers 1,682 from 3](/media/fig-chain-commits-2026-kinds.jpg)

The 62 active projects logged 30,290 commits. Layer 1s took just over half. Arbitrum and Base make up more than half of the layer 2 total, while zkSync and Scroll barely touched their public repos.

Privacy is the surprise. Six privacy projects, led by Aleo and Zcash, wrote 3,805 commits, more than all the data, oracle and storage networks together.

## AI writes a quarter of blockchain code, but not Bitcoin's

![Share of commits that credit an AI tool, 10 September to 9 December 2026: Aleo 81%, Internet Computer 74%, Aptos 71%, Monad 70%, Mina 70%, Celestia 64%, Optimism 59%, Starknet 57%, Bitcoin 0%, Monero 0%](/media/fig-chain-commits-2026-ai.jpg)

- **26.7% of blockchain commits** name an AI tool in a co-author line, more than twice the 11.3% we found across the [open source top 100](/guides/open-source-projects-most-github-commits-december-2026).
- **Aleo, Internet Computer, Aptos, Monad and Mina** credit AI on 70% or more of their commits.
- **Bitcoin Core** credits AI on 1 commit out of 778. Lightning's LND, Monero, MultiversX and TON credit it on none.

These numbers measure credit, not use. A developer can use AI and delete the co-author line.

## For scale: Riftn

![Riftn for scale against the blockchains with the most commits, 10 September to 9 December 2026: Ethereum with its clients 9,299, Riftn 7,539, Solana 2,530, Arbitrum 2,529, Dash 1,827, Aleo 1,692](/media/fig-chain-commits-2026-scale.jpg)

Riftn is not a blockchain, so it is not ranked above. We show it because we publish this list and Riftn's code is public on GitHub too. Over the same 90 days Riftn's web and mobile apps logged 7,539 commits, three times Solana's and more than Solana and Arbitrum combined. Only Ethereum, counted with all its clients, wrote more.

Most of Riftn's commits come from a single GitHub account, and the ideas come from 45 builders/prompt engineers who use the custom builder in-app. Our [open source ranking](/guides/open-source-projects-most-github-commits-december-2026) puts Riftn at #21 of 301 projects.

> Disclosure: Riftn publishes this ranking. Its numbers use the same filters as every project on the list.

## Frequently asked questions

### Which blockchain has the most GitHub commits?

Solana, with 2,530 non-merge commits from 112 developers between 10 September and 9 December 2026, after removing bots. Arbitrum follows with 2,529, one commit behind. Counted with all its client teams, Ethereum logged 9,299.

### How many commits did Bitcoin get?

Bitcoin Core logged 778 commits from 77 developers, which ranks it #11. Only 1 of those commits credits an AI tool.

### Why does Ethereum rank so low?

Ethereum's code is spread across independent clients such as Nethermind, Erigon, Reth, Besu, Prysm and Lighthouse. Geth and the specs alone logged 734 commits. The ten client teams we track added 8,565 more.

### Which blockchains had no public commits?

Gnosis Chain, MegaETH, Eclipse, Movement and Penumbra had no commits on a public default branch we could reach between 10 September and 9 December 2026. Some teams build in private repos.

### Is Riftn on this list?

Riftn is shown for scale only, because it is not a blockchain. It logged 7,539 commits in the same window, more than Solana and Arbitrum combined.

### How often do you update this ranking?

Every month. The next edition comes out in January 2027.

## Sources

- The public GitHub repositories of every project listed, cloned on 9 December 2026.
- Related rankings: [open source projects with the most GitHub commits](/guides/open-source-projects-most-github-commits-december-2026), [most active crypto projects, December 2026](/guides/most-active-crypto-projects-github-december-2026), [top 50 blockchain projects](/guides/top-50-blockchain-projects-2026) and [the most secure blockchains](/guides/most-secure-blockchains-2026).

## Build with Riftn

Riftn is a social media protocol where the community decides what gets built. Post a request on [riftn.com/build](https://riftn.com/build), or open [riftn.com](https://riftn.com) to watch, stream and post.

Comparing social networks too? See the [best decentralized social media platforms](/guides/best-decentralised-social-media-platforms-2026) and the [top 10 alternative social media apps](/guides/top-10-alternative-social-media-apps-2026).`,
  bannerImage: '/media/blockchains-most-github-commits-december-2026-card.jpg',
  bannerImageAlt: 'Most commits on chain: 67 blockchain projects ranked by GitHub commits from September to December 2026, by Riftn',
  author: { name: 'Riftn Team' },
  publishedAt: '2026-12-09T21:30:00.000Z',
  updatedAt: '2026-12-09T21:30:00.000Z',
  tags: ['blockchain', 'GitHub commits', 'crypto developers', 'leaderboard', 'Solana', 'Ethereum', 'Bitcoin', 'Arbitrum', 'AI', 'Riftn'],
  readingTime: 9,
  featured: false,
  status: 'published',
  seoTitle: 'Blockchains With the Most GitHub Commits, December 2026 | Riftn',
  seoDescription: '67 blockchain projects ranked by GitHub commits from 10 September to 9 December 2026. Solana leads Arbitrum by one commit. Full list, Ethereum\'s clients, AI use.',
};
