import type { BlogPost } from '@/types/blog';

export const creatorDecisionGuides: BlogPost[] = [
  {
    id: "riftn-vs-farcaster-decentralized-social-platform-comparison",
    slug: "riftn-vs-farcaster-decentralized-social-platform-comparison",
    title: "Riftn vs Farcaster for creators running a live show",
    excerpt: "Compare hosting a live show on Riftn with distributing an interactive Mini App on Farcaster. Follow a rehearsal from announcement to viewer feedback.",
    seoDescription: "Compare hosting a live show on Riftn with distributing an interactive Mini App on Farcaster. Follow a rehearsal from announcement to viewer feedback.",
    bannerImage: "/media/riftn-vs-farcaster-decentralized-social-platform-comparison-banner-r2.jpg",
    bannerImageAlt: "Riftn vs Farcaster for creators running a live show",
    author: {"name": "Riftn Team"},
    publishedAt: "2026-12-12T19:15:00.000Z",
    readingTime: 2,
    tags: ["Farcaster", "Creators", "Live streaming"],
    status: "published",
    featured: false,
    content: `
Choose **Riftn** to run a broadcast with video, chat and tips in one place. Choose **Farcaster** if the main event is an interactive experience people can open from a cast, such as a prediction game or a voting tool. You can use both. Riftn publishes this comparison.

## A practical test for a weekly show

Imagine a music producer asking listeners to choose the next track. The most important difference is how much work stands between seeing the announcement and taking part.

| Job | Riftn | Farcaster |
| --- | --- | --- |
| Announce a show | Publish a post for followers | Share a cast with an embedded Mini App |
| Run the session | Go live from a camera or OBS and read chat | Pick a compatible app or build the experience with the SDK |
| Where Riftn fits for creator payments | Choose Riftn for a tip during the show, a subscription for regulars or pay-per-view access to a single release. A 100-unit tip leaves 90 at standard or 99 at Megalodon before other costs | Choose a Farcaster Mini App when you want to design your own checkout. Check its fees and wallet requirements |
| Bring people back | Post the next date to followers | A saved Mini App can request notification permission |

Farcaster’s [Mini Apps documentation](https://miniapps.farcaster.xyz/) describes how developers distribute and re-engage users. A feature in one Mini App tells you little about the fees or moderation policies of another. Check the product your audience will open.

## Compare the same payment

With a standard Riftn tip of 100 units the platform fee is 10 units. At the Megalodon tier the fee is one unit. These figures cover the platform fee on a tip. They say nothing about how often viewers will tip. For a Farcaster app, ask the operator for an example receipt showing what the recipient keeps after app and network charges.

## Rehearse before announcing a move

Have a listener open the announcement on their phone, join the session, vote and find the next date. Count how often they have to switch apps or sign in. If chat handles the vote, [host the show on Riftn](/stream). If votes need custom logic and a persistent scoreboard, prototype that part in a Mini App first.

See [how public interactions affect privacy](/guides/bluesky-vs-mastodon-vs-farcaster-vs-riftn-privacy) before asking anyone to link a wallet.

Assign one person to host and another to post a last-minute change. Time how long it takes a follower to reach the replacement stream from the original announcement.
`,
  },
  {
    id: "riftn-vs-nostr-censorship-resistance-token-incentives",
    slug: "riftn-vs-nostr-censorship-resistance-token-incentives",
    title: "Riftn vs Nostr for independent broadcasters",
    excerpt: "Compare Nostr relays and Lightning zaps with Riftn broadcasts, viewer bounties and tips. Test how followers can reconnect after a service goes offline.",
    seoDescription: "Compare Nostr relays and Lightning zaps with Riftn broadcasts, viewer bounties and tips. Test how followers can reconnect after a service goes offline.",
    bannerImage: "/media/riftn-vs-nostr-censorship-resistance-token-incentives-banner-r2.jpg",
    bannerImageAlt: "Riftn vs Nostr for independent broadcasters",
    author: {"name": "Riftn Team"},
    publishedAt: "2026-12-12T19:14:00.000Z",
    readingTime: 2,
    tags: ["Nostr", "Live streaming", "Creator economy"],
    status: "published",
    featured: false,
    content: `
Riftn hosts keep 90 to 99 of every 100 units tipped before other costs, while Nostr zaps send value through Lightning without a protocol-wide revenue split. A Riftn bounty pays qualifying viewers from a funded pool, so a first view alone earns the host nothing.

| Creator decision | Choose Nostr if | Choose Riftn if |
| --- | --- | --- |
| Taking payments | You want to choose a zap client and wallet and check their fees | You want tips in the show, with a 10% standard or 1% Megalodon fee |
| Distributing an announcement | You want to sign once and publish to several relays | You want followers to find the newest update first in Following |
| Handling removal | You can manage keys and find relays willing to carry your posts | You want integrated live chat and can keep a separate backup of the show |

**Choose Nostr for direct control over signing keys and relay selection. Choose Riftn for a hosted broadcast with live chat and viewer rewards.** The difference becomes clear when a service goes down. Riftn publishes this guide.

## What happens to the next show?

On Nostr a client signs events and sends them to relays. Readers need a way to find those events. A relay can reject a post or stop carrying older material. Publishing through several relays can help, but another client still needs to know where to look. See the [Nostr event and relay specification](https://github.com/nostr-protocol/nips/blob/master/01.md).

On Riftn, publish the date to your followers and [start a live session](/stream) in the app. You can mint an eligible post to record it on-chain. That transaction alone cannot keep a video online or make a post appear in every feed. Keep a copy of your recordings and an independent schedule.

## Three different ways value moves

| Mechanism | Who funds it | What to check |
| --- | --- | --- |
| Nostr zap | A supporter using Lightning | Client support, recipient configuration and wallet fees |
| Riftn tip | A viewer supporting a host | Availability and the host’s badge fee, from 10% down to 1% |
| Riftn watch bounty | A creator or advertiser | Eligibility and remaining budget for viewers |

[NIP-57](https://github.com/nostr-protocol/nips/blob/master/57.md) documents zaps and receipts. A public receipt can reveal a connection between accounts. Review visibility before involving viewers. Riftn’s in-app $RIFT rewards carry no guaranteed cash value. Check [current token status](/docs/token/where-to-buy).

## A continuity drill

Publish a short schedule change without personal information. Ask one listener to find it from another Nostr client and another to find it in Riftn’s following feed. Then ask both how they would locate the show if their usual app stopped working. Give them a second route before the next broadcast. Never share a private signing key to help someone follow you.

Save a broadcast announcement in a second client before rehearsal. If the usual relay goes offline, check whether that copy still leads to a playable stream.
`,
  },
  {
    id: "riftn-vs-lens-protocol-dao-token-gated-content",
    slug: "riftn-vs-lens-protocol-dao-token-gated-content",
    title: "Riftn vs Lens Protocol for a members-only DAO",
    excerpt: "Decide whether to gate a single recording in Riftn or build group membership rules with Lens. Test access before posting private material.",
    seoDescription: "Decide whether to gate a single recording in Riftn or build group membership rules with Lens. Test access before posting private material.",
    bannerImage: "/media/riftn-vs-lens-protocol-dao-token-gated-content-banner-r2.jpg",
    bannerImageAlt: "Riftn vs Lens Protocol for a members-only DAO",
    author: {"name": "Riftn Team"},
    publishedAt: "2026-12-12T19:13:00.000Z",
    readingTime: 2,
    tags: ["Lens Protocol", "Communities", "DAO"],
    status: "published",
    featured: false,
    content: `
A DAO selling access to a workshop and a DAO building its own membership app have different needs. **Use Riftn to publish an eligible gated recording. Evaluate Lens when your developers need to define how a group, feed and social graph fit together.** Riftn publishes this comparison.

## Start with the access decision

| Question | Riftn | Lens |
| --- | --- | --- |
| Who publishes? | A creator using the composer | An account using a Lens application |
| Where are rules defined? | In the audience and access options offered for the post | In the chosen app and configured protocol primitives |
| What can change the price? | Paid access, optional minting and the applicable platform fee | App charges, contract operations and any sponsorship arrangement |

The [Lens V3 repository](https://github.com/lens-protocol/lens-v3) describes separate Group, Graph, Feed and Namespace primitives. Group membership is one part of the design. Your application still needs to enforce access to the media itself.

## DAO setup for token-gated channels, member rewards and governance

Choose Riftn if a holder group and a gated replay meet your needs. Choose Lens if your developers need to build custom membership rules into an app. Before announcing a start time, allow for a test with two accounts and a full voting period under your DAO’s rules.

| Role | Decision before launch | Test |
| --- | --- | --- |
| Channel moderator | Which token qualifies a member? | Try joining with a qualifying wallet and one below the minimum |
| Treasurer | Who earns a reward for watching? | Budget 40 tokens for 20 eligible viewers at 2 each, plus any quoted fees |
| Voting member | Who can change the channel policy? | Publish the motion, voting deadline and quorum. Record the result before changing access |

### Set up a DAO workshop

1. Choose a channel for announcements. Publish the membership rule, support contact and date of the next vote there. A private discussion and a gated recording need separate checks.
2. For a token-gated session, specify the asset, network and minimum balance. Only use a gate that verifies those conditions. A subscription is an alternative if the group agrees to it.
3. For a viewer bounty, agree on a spending limit and eligibility rules before funding it. Keep a separate record of who can vote. Watching a recording does not confer voting rights.
4. Use the DAO’s agreed governance process to approve changes. Record the decision and name the person responsible for removing expired access.

## Test a workshop recording

1. Write down who qualifies. A subscriber, a token holder and a person who voted last week can be three different people.
2. Upload a harmless sample. Check the available access controls for that content type. If your exact membership rule is unavailable, pause the rollout.
3. Open the link as a member, a nonmember and a signed-out visitor. Check previews, downloads and the direct media link separately.
4. Revoke a test membership and repeat the checks. Specify what happens to previously downloaded copies.

## Separate minting from access

[Minting a post](/guides/mint-posts-and-live-streams) creates an on-chain record. A public transaction alone cannot restrict playback or convey copyright. For sensitive meetings, keep minutes and attendee details out of public metadata. If your DAO needs custom revocation rules, budget for building and testing them before choosing a protocol. For a recurring subscriber workshop, try the simpler built-in controls first.

Test a member who has voting rights but no recording access. If the two permissions always change together, the group cannot delegate one independently.
`,
  },
  {
    id: "mint-posts-and-live-streams",
    slug: "mint-posts-and-live-streams",
    title: "How to mint a post or live stream on Riftn",
    excerpt: "Choose when to mint, review the network quote and verify the transaction for a post or live broadcast.",
    seoDescription: "Choose when to mint, review the network quote and verify the transaction for a post or live broadcast.",
    bannerImage: "/media/mint-posts-and-live-streams-banner-r2.jpg",
    bannerImageAlt: "How to mint a post or live stream on Riftn",
    author: {"name": "Riftn Team"},
    publishedAt: "2026-12-12T19:12:00.000Z",
    readingTime: 2,
    tags: ["Minting", "Live streaming", "Creators"],
    status: "published",
    featured: false,
    content: `
You can publish a regular post on Riftn without minting it. Mint when you want an on-chain record tied to your wallet. Start with a public sample you own. Removing a post from the feed later cannot erase its blockchain history.

## Publish now or mint later

1. Select **Post** on desktop or **+** on mobile. Write your post and attach the media.
2. Check the audience and the wallet you plan to use. Leave **Mint post** off for a regular post, or switch it on to mint as you publish.
3. Review the network, quoted amount and any gas information. If you are using an external wallet, check that it is connected to the intended chain before confirming.
4. To mint an existing eligible post, open its information page and choose **Mint**. If you already submitted a transaction, check its status before trying again.

## Mint a live broadcast

Open **Go live** and choose your video source. Set the title, check the preview and review the mint switch with the other publishing options. Some watch bounty configurations require minting. If the switch is locked, check the bounty settings before continuing. A standard broadcast and a funded viewer reward have different costs.

## What does it cost?

Riftn requests a quote for the selected network. A sponsored transaction can have a different out-of-pocket cost from an external wallet transaction. Read the displayed total, including whether it covers gas. If you change networks, check the new quote. A bounty budget is an additional commitment.

Compare two quotes for the same recording on the same network. For example, suppose a Base mint costs 2 units and gas costs another 0.1 in the same currency. These are sample numbers. Use the live quote for Base or BNB Chain when offered, since network fees change.

| Cost or right | Sponsored mint with full gas coverage | External wallet paying gas |
| --- | --- | --- |
| Gas paid by you in this example | 0 | 0.1 |
| Total including the mint fee | 2 | 2.1 |
| Token ownership | Check the recipient address even when a sponsor pays | Verify the recipient and token ID on the wallet receipt |
| Media backup | Keep your own copy of the recording | Keep your own copy of the recording |

Publishing without minting costs zero in mint fees and gas. For a pay-per-view release, test the access rule separately. Holding the token alone does not grant permission to republish the recording. See the [content ownership terms](/docs/terms-of-service).

## Verify the result

Open the post information and look for the token ID and transaction hash. Check the transaction on the corresponding network explorer against your wallet. Publication in the feed alone does not establish that the mint succeeded. Save the original recording separately. A token record cannot replace a media backup.

[Review streaming setup](/stream) or [check current token information](/docs/token/where-to-buy).

For a post with a guest photograph, record permission to issue editions separately from permission to publish the post. Resolve that difference before minting.
`,
  },
  {
    id: "protect-your-live-community",
    slug: "protect-your-live-community",
    title: "Why live streams get removed or shadowbanned and how to protect your community",
    excerpt: "Compare YouTube and TikTok restrictions, appeal a removal and keep your live community connected through Riftn.",
    seoDescription: "Compare YouTube and TikTok restrictions, appeal a removal and keep your live community connected through Riftn.",
    bannerImage: "/media/protect-your-live-community-banner-r2.jpg",
    bannerImageAlt: "Why live streams get removed or shadowbanned and how to protect your community",
    author: {"name": "Riftn Team"},
    publishedAt: "2026-12-12T19:11:00.000Z",
    updatedAt: "2026-12-15T07:04:00.000Z",
    readingTime: 2,
    tags: ["Live streaming", "Moderation", "Communities"],
    status: "published",
    featured: false,
    content: `
Updated 15 December 2026

A YouTube Community Guidelines strike can stop a scheduled show. The first strike blocks live streaming for one week and stays on the channel for 90 days. See the [YouTube strike rules](https://support.google.com/youtube/answer/2802032?hl=en). On TikTok, check whether the notice affects LIVE access or recommendations. On Riftn, share the next show in the chronological Following feed so members can find it directly.

## Why YouTube and TikTok remove live streams or limit discovery

A copyright match can interrupt a YouTube live stream. Even a licensed track can cause a problem if the rights holder has not added the channel to its allowlist. Check the [YouTube live copyright policy](https://support.google.com/youtube/answer/3367684?hl=en) and look in Studio for a strike. Save the time of the interruption and proof of permission.

TikTok can restrict LIVE access during review. A recommendation restriction is different. A video can still open from a direct link. Check the notice in the app and use the appeal option described in [TikTok content violations and bans](https://support.tiktok.com/en/safety-hc/account-and-user-safety/content-violations-and-bans).

## Shadowban or removal? Compare the evidence

| Platform | What viewers see | What the host should do |
| --- | --- | --- |
| YouTube | A warning, placeholder or interrupted stream during third-party footage | Check Studio and resolve the rights issue before resuming |
| TikTok | LIVE access restricted or a post excluded from recommendations | Read the stated reason and appeal in the app if it is wrong |
| Riftn | A follower can find an announcement but a guest cannot join | Check membership, audience settings and any moderation notice |

## Protect a creator community before a takedown

1. Before a show, publish a permanent schedule page and offer an opt-in email list. Give a second moderator permission to update the schedule.
2. Rehearse with two consenting viewers. Test a direct link and the Following feed separately. Log the time and any notice. A discovery drop alone cannot prove a shadowban.
3. If access is restricted, preserve the evidence, appeal through the service and respect its decision. Tell subscribers when to expect an update.
4. For future permitted shows, a [Riftn community](/communities) gives members a separate meeting place with chronological updates. Keep a local recording where permitted. Even a minted post cannot guarantee hosting or prevent moderation.

A removed stream and a stream missing from recommendations need different responses. People often call the second case a shadowban. Check what a viewer can actually play before announcing a takedown.

| What changed | Possible cause | Protect your community |
| --- | --- | --- |
| A platform sends a rights notice | Music or footage triggered a copyright claim | Save the notice and licence evidence. Use the appeal route before rebroadcasting |
| A channel loses live access | A platform rule or account restriction applies | Check the stated duration and update your independent schedule. Respect restrictions during review |
| The direct link works but discovery falls | Ranking, age filters or audience settings changed | Test with a consenting follower. Post the next start time to an opt-in list |
| Every link fails without a notice | Encoder or hosting outage | Check the provider status page and give viewers a time for the next update |

A drop in viewers alone cannot tell you whether a platform limited distribution. Start with one question. **Can an eligible viewer open the direct link and play the stream?** Save the link and the time before changing anything.

## Work through the symptoms

| What you see | First check | Useful evidence |
| --- | --- | --- |
| Preview works but nobody can play the show | Confirm the encoder is sending and the broadcast has started | Stream status, start time and dropped frames |
| Members can watch but guests cannot | Check audience, membership and age settings | Exact message seen by each viewer |
| Direct playback works but the post is missing from a feed | Compare following, discovery and active filters | Feed selection and publication time |
| A removal notice appears | Read the cited rule and appeal instructions | Notice ID and relevant timestamp |

## If you receive a notice

Keep a private copy of the notice and the recording. For music or footage you licensed, gather the permission and the section of the show it covers. Explain the specific decision you want reviewed through the platform’s appeal route. Remove personal details from screenshots before sharing. Respect any active restrictions while a review is open.

## Plan the next broadcast

Publish a schedule somewhere your audience can bookmark. Agree with a moderator on who posts updates if the encoder drops. A useful message gives the time, time zone and location of the next update, even when you cannot promise a restart.

For a Riftn show, [check the camera or OBS setup](/stream) and ask a moderator to test the viewer link before announcing it. Keep your own recording where permitted. A chronological feed can help followers locate a new post, but it cannot guarantee reach or prevent moderation. [Compare ways to keep in touch](/guides/riftn-vs-discord-vs-telegram).

Compare the replay URL with a search for the exact title. An accessible replay missing from search calls for different evidence from a replay showing a removal notice.
`,
  },
  {
    id: "riftn-vs-discord-vs-telegram",
    slug: "riftn-vs-discord-vs-telegram",
    title: "Riftn vs Discord vs Telegram for community rewards",
    excerpt: "Compare roles, channel announcements and funded viewer bounties before moving a community or promising rewards.",
    seoDescription: "Compare roles, channel announcements and funded viewer bounties before moving a community or promising rewards.",
    bannerImage: "/media/riftn-vs-discord-vs-telegram-banner-r2.jpg",
    bannerImageAlt: "Riftn vs Discord vs Telegram for community rewards",
    author: {"name": "Riftn Team"},
    publishedAt: "2026-12-12T19:10:00.000Z",
    readingTime: 2,
    tags: ["Communities", "Discord", "Telegram"],
    status: "published",
    featured: false,
    content: `
## Why would a community move from Discord or Telegram?

Members may want more control over how posts are ordered, who moderates live chat and where rewards come from. A user-owned network can give them another place to meet if a channel closes. Moving also costs members time. Keep an existing chat if the only goal is to announce a show.

## What tools support token incentives and member moderation?

Use Discord roles to restrict discussion, Telegram Stars for a paid channel or a funded Riftn bounty for eligible viewers. A token gate checks access. A reward transfers value. A moderator still needs separate permission to remove messages. Read the [Riftn community options](/communities), [moderation rules](/moderation) and [administration handbook](/admin-manual).

## Best for each community and the limits

- **Discord is best for role-based discussion.** A server role does not pay viewers. External reward tools require a separate permissions review.
- **Telegram is best for announcements.** A paid invite grants access. It does not verify that someone watched a show.
- **Riftn is best for live participation.** Following uses time order. Hosts moderate live chat and the community owner manages the group. A limited reward pool cannot pay everyone indefinitely.

## Feature and price comparison

| Platform | Starting price and paid option | Moderation and incentives |
| --- | --- | --- |
| Discord | $0 for basic roles. Paid server subscriptions have separate fees | Role permissions control rooms. A bot requires its own budget |
| Telegram | $0 for a basic channel. A paid invite can charge Stars monthly | Admins choose publishers. A subscription is not a viewer reward |
| Riftn | $0 to publish an ordinary post. A 100-unit tip leaves 90 at standard or 99 at Megalodon before other costs | Hosts manage chat. A separate bounty of 2 tokens for 20 viewers requires 40 tokens |

Compare the [Discord monetization terms](https://support.discord.com/hc/en-us/articles/5330075836311-Monetization-Terms) and [Telegram Star subscriptions](https://core.telegram.org/api/subscriptions). Prices above cover basic participation. Check optional services, network fees and eligibility separately.

**Use Discord for role-based rooms, Telegram for channel announcements and Riftn for a live event with an eligible viewer bounty.** A group can keep its existing chat and test a single rewarded event first. Riftn publishes this guide.

Start with a free room or channel for planning. For a paid event, price any optional bot, subscription or mint separately. A 100-unit viewer pool shared equally among 20 qualifying accounts gives a budget of 5 each before costs. That example assumes equal shares. Check the actual campaign rules.

| Best fit | Cost to plan for | Limitation |
| --- | --- | --- |
| Discord for private coordination | Basic server roles are free | A role gives access but does not fund a payout |
| Telegram for announcements | Basic channels are free | A channel view does not establish who qualifies for a reward |
| Riftn for a rewarded broadcast | Fund the bounty and review any mint quote | Once the pool runs out, extra views cannot draw from it |

## Match the tool to the job

| Job | Starting point | Check before inviting everyone |
| --- | --- | --- |
| Private planning room | Discord server roles | Which members inherit channel permissions? |
| One announcement to many readers | Telegram channel | Who can publish and where do replies go? |
| Live session with a reward pool | Riftn broadcast | Which views qualify and how much budget remains? |

[Discord permissions](https://support.discord.com/hc/en-us/articles/206029707-Setting-Up-Permissions-FAQ) work at server and channel level. [Telegram channels](https://telegram.org/faq_channels) let admins broadcast updates. A third-party rewards bot brings its own permissions, custody and eligibility rules. Check those before connecting a wallet or giving a bot admin access.

## Run one event before moving a community

For a weekly workshop, leave planning in the existing private room. Send the announced time and a single viewing link to the channel. If you enable a Riftn bounty, publish its budget, qualifying activity and end conditions. Give members a way to attend without assuming a reward.

A viewer bounty pays eligible participants from a funded pool. A tip moves value in the other direction, from viewer to host. Neither guarantees income. Check [the current status of $RIFT](/docs/token/where-to-buy) before describing what members can do with rewards.

## Decide what to keep

Count successful joins, repeat attendance and unresolved support questions. Ask a moderator how much time the extra service took. If members only needed a reminder, keep the channel. If the live discussion mattered, [plan another broadcast](/stream). For paid replays, [test membership controls](/guides/riftn-vs-lens-protocol-dao-token-gated-content) separately.

Give a volunteer credit for one event and then change their group role. Check whether the contribution record survives the role change and who can correct it.
`,
  },
];
