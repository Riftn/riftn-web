import { BlogPost } from '@/types/blog';

export const firstUserOwnedSocialNetworkPost: BlogPost = {
  id: 'first-user-owned-social-network',
  slug: 'first-user-owned-social-network',
  title: 'Riftn: The First Truly User-Owned Social Network',
  excerpt: 'Most "decentralized" networks let you run your own server. Riftn lets you change the app everyone already uses. Here is the case, with real numbers from the Build board, and where it still falls short.',
  content: `A user-owned social network is one where the people who use it decide what it does, shape it to their needs and share what it earns. By that test, most networks fail. Facebook, X and TikTok belong to their shareholders. Mastodon and Bluesky hand you the keys to a server or a feed, then leave the main app in someone else's hands.

Riftn takes a different route. It is a social media protocol and an app, and anyone can change the app itself. You describe a feature in plain words, and it ships. If it helps everyone, it becomes a default. If it only suits you, it lives in your own settings. You never run a server, and you never leave the network your friends are on.

We think that makes Riftn the first truly user-owned social network. This guide makes the case, shows the numbers behind it and says plainly where the claim still has limits.

![Who owns the network: Mastodon, Bluesky and Riftn compared on six tests, from adding a feature to where the profit goes](/media/fig-user-owned-network-compare.jpg)

## What "user-owned" should mean

Owning a social network takes more than keeping a copy of your posts. We use four tests:

- **Control.** Can you change what the app does, not just what you see in it?
- **Personal fit.** Can you shape it to your exact needs without leaving everyone else behind?
- **Money.** Do users share in what the network earns?
- **Exit.** If the company behind it vanished, would your work survive?

Most networks pass one test, maybe two. Riftn sets out to pass all four.

## Anyone can build Riftn by talking to it

Open [riftn.com/build](https://riftn.com/build) and you see a box that asks one question: what should we build next? Type an idea, drop in a screenshot or tap to talk. Others vote and comment. If it works, it ships.

You need no code, no server and no pull request. A request can be a bug fix, a new button, a whole game or a new way to run a community. The Build board turns plain words into working features, and its users act as a platoon of prompt engineers for the whole network.

Every request lands in one of two places:

- **The default app.** If a change suits everyone, everyone gets it.
- **Your personal settings.** If a change suits only you, only you get it. One protocol can hold a million versions of the same app.

That second option matters most. On other networks, a niche wish dies in a feedback form. On Riftn, a niche wish becomes your setting.

## The Build board in numbers

We counted every builder in Riftn's public builder directory, from the first request on 22 February 2026 to 14 December 2026.

![Built by its users: 1,658 prompts posted, 1,536 prompts shipped, 51 builders, 47 builders with a shipped prompt, 5,506 votes cast and 10,743 client commits](/media/fig-build-board-numbers.jpg)

- 51 builders posted 1,658 prompts. The live Build page showed 52 builders on 16 December.
- 1,536 of those prompts shipped, a rate of more than 9 in 10.
- 47 of the 51 builders saw at least one of their prompts ship.
- Builders cast 5,506 votes and wrote 744 comments and replies.
- The web and mobile clients took 10,743 commits over the same period.

The top two builders alone posted more than 1,000 prompts between them. Not every idea works: the board marks some as not feasible and explains why. But the pattern holds. When users can change the product, they do, and they keep coming back to do it again.

## Why it scales: people pay for what they use

A network that builds anything anyone asks for sounds like a money pit. Riftn avoids that with tiny payments, paid in its in-app currency, $RIFT.

- **Usage pays for features.** Each feature carries its own running cost, and the people who use it cover that cost, often in pennies at a time. Popular features fund themselves. Niche features cost their few users very little.
- **No one subsidises everyone.** Advertisers do not have to fund the whole app, and a few heavy users do not drain everyone else.
- **It already works.** The Riftn [app Builder](https://riftn.com/builder) charges each prompt at cost plus 30%, holds the most a prompt can cost while it runs and returns the unused part.

Here is the honest part. Posting on the Build board is free today. As the board gets busier, building new features will carry a small charge. Fixing bugs will always stay free, and every fix that ships earns the builder points on the public leaderboard. A network that charges you to report its own mistakes has its incentives backwards.

## Users share the profits

Control without money is a hobby. Riftn pays the people who make it valuable:

- **Creators.** At the Megalodon tier, creators keep 99% of tips, pay-per-view sales, subscriptions and bounties after the platform fee and before other costs. Lower tiers pay higher fees.
- **Depositors.** People who [stake](https://riftn.com/stake) share in platform revenue through the profit share pool. The more you deposit, the larger your share. There is no set return.
- **Inviters.** The referral program pays you a share of the revenue your invites generate, and a smaller share from the people they invite.
- **Voters.** Badge holders propose and vote on rules through [governance](https://riftn.com/governance), and anyone can add to the [DAO](https://riftn.com/dao) treasury.

Riftn also publishes its daily revenue, costs and profit shared on its public [stats](https://riftn.com/stats) page, so you can check the numbers yourself.

## Where Mastodon and the fediverse fall short

Mastodon gets one thing right: no single company owns it. On 16 December 2026, the joinmastodon.org statistics counted 7,031 servers and 710,625 monthly active users. Anyone can run a server, write their own rules and change the code.

But look at what that freedom costs:

- **You build it, you maintain it.** Want a feature the main Mastodon app lacks? Fork the code, host it, patch it and keep it secure, forever. Your change never reaches the main app unless the core team accepts it.
- **You build your own audience.** A custom server starts empty. Your new features reach only the people you convince to join it. That is the opposite of a social network.
- **Volunteers carry the bill.** Server admins pay for hosting and moderation, often out of pocket. When an admin burns out, the server can close and take its community with it.
- **Your posts stay behind.** Mastodon's own guide says that when you move servers, your followers move but your posts do not.
- **The audience splits.** Seven thousand servers means seven thousand rulebooks, and servers can block each other. A conversation that should reach everyone often reaches one corner.

Mastodon decentralises the hosting. It does not decentralise the product. Every user still gets the same app, decided by a small group of maintainers, unless they take on the work of running their own.

## Where Bluesky falls short

Bluesky's AT Protocol goes further on portability. You can move your whole account, posts included, to another host, and you can pick custom feeds. Its 2025 transparency report counted 41.41 million accounts at the end of the year.

Yet one company still steers it. Bluesky hosts most accounts and runs the main relay and app. You can build a separate app on the protocol, but you cannot change the Bluesky app millions of people actually use. And none of its users share in what it earns.

## Is Riftn the most decentralized ecosystem in the world?

It depends on what you decentralise. Bitcoin decentralises money. Nostr decentralises identity. Mastodon decentralises hosting. Riftn decentralises the product itself: what the app does, who it serves and who gets paid.

By that measure, we know of no larger example. Other networks let thousands of people run servers. Riftn lets every user change the one app everyone shares, and pays them to keep it healthy. The code is open source and public on [Riftn Git](https://git.riftn.com/Riftn/riftn-web), so anyone can fork it, but no one has to.

It is not decentralised in every way, and it would be dishonest to say so:

- **One team runs the main servers today.** If Riftn the company disappeared, the code would survive, and so would every minted post on its public blockchain. The live service would need someone to run it.
- **Someone reviews what ships.** Requests go through review before they reach the default app, and some come back marked not feasible. A builder cannot force a change onto everyone.
- **Fees will change.** Building is free now, and that will not last for new features. Bug fixes will stay free.

We still think it is the strongest form of ownership on offer. The question was never who holds the servers. It was who decides what the network becomes.

## What changes when users own the network

Picture a running club that builds its own route planner into its group, or a language class that adds a flashcard game to its chat. Picture a neighbourhood that adds a lost-pet board, or a fan community that designs its own badges. None of them need permission, a developer or a server. They ask, and it ships.

Communities thrive when they can organise exactly the way they want. Friendships grow when the tools fit the people using them. And a network that its users build, fix and share in stays honest, because the people who own it are the people who use it.

That is the future of consumer apps, and social networks are the first place it shows. You will own everything and be happy.

For more on how Riftn compares, read [what a social media protocol is](/guides/what-is-a-social-media-protocol), [the decentralization spectrum](/guides/decentralization-spectrum-social-media) and [who really owns your posts on Instagram, TikTok and YouTube](/guides/who-owns-your-posts-instagram-tiktok-youtube).

## Frequently asked questions

### What is a user-owned social network?

A social network where the people who use it control what it does, can shape it to their own needs and share in what it earns. Owning a copy of your posts is only part of it.

### Can anyone add features to Riftn?

Yes. Anyone can post a request on the Build board at riftn.com/build, in plain words, with a screenshot or by voice. Changes that suit everyone become defaults, and changes that suit one person live in that person's settings.

### Is building features on Riftn free?

Yes, for now. As the Build board gets busier, new features will carry a small charge, paid per use. Bug fixes will always stay free, and every shipped fix earns the builder points.

### How is Riftn different from Mastodon?

On Mastodon you can run your own server and change the code, but you must build, host and maintain it yourself and find your own audience. On Riftn you change the main app everyone already uses, with no server to run.

### Do Riftn users share in the profits?

Yes. Creators keep up to 99% of tips and sales at the Megalodon tier, depositors share platform revenue through the profit share pool, and inviters earn from the revenue their invites generate. There is no set return.

Build board figures come from Riftn's public builder directory, 22 February to 14 December 2026. Mastodon figures come from the joinmastodon.org statistics API on 16 December 2026, and Bluesky figures from its 2025 transparency report.`,
  bannerImage: '/media/first-user-owned-social-network-banner-r2.jpg',
  bannerImageAlt: 'Owned by its users: why Riftn is the first truly user-owned social network',
  author: { name: 'Riftn Team' },
  publishedAt: '2026-12-16T14:00:00.000Z',
  updatedAt: '2026-12-16T14:00:00.000Z',
  tags: ['User-Owned Social Network', 'Decentralized Social', 'Build', 'Mastodon', 'Fediverse', 'Bluesky', 'Riftn'],
  readingTime: 9,
  featured: false,
  status: 'published',
  seoTitle: 'The First User-Owned Social Network: Why Riftn Beats Mastodon',
  seoDescription: 'Riftn is a user-owned social network: anyone can build features, shape the app to their needs and share the profits. How it compares with Mastodon and Bluesky.',
};
