import { BlogPost } from '@/types/blog';

export const fediversePost: BlogPost = {
  id: "what-is-the-fediverse",
  slug: "what-is-the-fediverse",
  title: "What Is the Fediverse? ActivityPub and Federated Social Media Explained",
  excerpt: "What the Fediverse is, how ActivityPub connects social media apps, and a practical guide to finding a public Riftn profile from Mastodon.",
  content: `The Fediverse is a network of independently operated social services that can exchange public posts and follows. Think of email: someone on Gmail can write to someone on Outlook without switching providers. The Fediverse applies that idea to social networking, mostly through [ActivityPub](https://www.w3.org/TR/activitypub10/), a W3C standard.

Riftn publishes this guide and is one of the apps discussed. On 30 December 2026 we checked our public account discovery and outbox against the live site. The results are below, along with what we did not verify.

## How does ActivityPub work?

A profile has an address, usually shaped like @name@example.org. Compatible servers use that address to discover the profile and can exchange public posts and follows. Each server can set its own policies, including which other servers it accepts.

ActivityPub is not a blockchain, and the Fediverse is not a company or a single app. Federation does not mean every service supports the same features, moderation policy or private messages. A public post can also travel outside its original server, so think carefully before publishing sensitive material.

## Which social media apps are part of the Fediverse?

- [Mastodon](https://joinmastodon.org/): short posts and conversations hosted on community-run servers.
- [PeerTube](https://joinpeertube.org/en): independently hosted videos and live broadcasts. People on compatible services can follow its channels.
- [Pixelfed](https://pixelfed.org/): photo sharing, with a focus on an alternative to Instagram.
- [Lemmy](https://join-lemmy.org/): discussion communities and link sharing, similar to Reddit.
- [Riftn](https://riftn.com/): posts, video, live streams and creator tools, with public profiles available over ActivityPub. One team operates Riftn's servers; you cannot move your full Riftn account to another host today.

Different apps suit different people. Our [decentralized social platforms comparison](/guides/best-decentralised-social-media-platforms-2026) and [alternative social media apps guide](/guides/top-10-alternative-social-media-apps-2026) compare trade-offs for people considering a move.

## Is Bluesky part of the Fediverse?

Bluesky uses the AT Protocol rather than ActivityPub natively. Third-party bridges can connect parts of the two ecosystems, but their protocols are distinct. Nostr uses keys and relays and is a separate approach again. See our [social media protocol comparison](/guides/what-is-a-social-media-protocol) for the differences.

## How to follow a Riftn profile from Mastodon

1. Open a public Riftn account and go to Settings, then Profile, then Fediverse.
2. Copy your federation address, shown as @yourusername@riftn.com.
3. On Mastodon, search for the full handle. If the profile resolves, open it and choose Follow.
4. Publish a public post and ask a follower on the other server to check their feed.

Private profiles and accounts without usernames are not federated. A follow does not transfer your account or unlock paid or private posts. Server policies and supported features may affect delivery.

### What we checked on 30 December 2026

We looked up the public @riftn@riftn.com handle using [WebFinger](https://riftn.com/.well-known/webfinger?resource=acct%3Ariftn%40riftn.com). It returned the expected account subject and linked to [the ActivityPub actor](https://riftn.com/ap/users/riftn). Requesting that actor with the ActivityPub media type returned the same identity, username and public profile URL. Its [outbox](https://riftn.com/ap/users/riftn/outbox) reported 26 items, and the first page returned 20 activities, including a public Note from that actor.

This tests live profile discovery and public content availability at Riftn's server. We did not independently test an authenticated remote follow or subsequent delivery into a Mastodon timeline on that date. A public cached-account lookup on mastodon.social returned no matching account; it was not an authenticated resolve request. Do not treat this as proof of end-to-end delivery. If you try the steps above, check the results on your own instance before relying on them.

## Can creators make money on the open social web?

Interoperability and creator payments are separate design decisions. A creator can share public updates with the open social web while using their own service to accept tips, sell subscriptions or offer paid content. Viewing a federated post elsewhere does not automatically transfer in-app payments, analytics or subscriptions.

Riftn has tips, subscriptions, paid posts and live creator features built in. See our [documentation](/docs/dapps) for details. The practical starting point is to share your public profile and test which interactions work from your audience's preferred apps.

## Frequently asked questions

### Do I need multiple accounts?

Not always. One account can reach compatible public profiles on other servers, but some features require an account on the app that provides them.

### Can I move all my posts between servers?

It depends on the software. Mastodon's [migration guidance](https://docs.joinmastodon.org/user/moving/) explains how followers can move to a new account, but old posts and media are not imported.

### Is every Fediverse post public?

No. Visibility settings differ. Do not assume federation provides end-to-end encryption or that all servers offer the same privacy controls.

### Can I try Riftn without moving my existing account?

Yes. [Explore Riftn](/explore) and test your public federation address before changing how you use your existing social apps.`,
  bannerImage: "/media/what-is-the-fediverse-card.jpg",
  bannerImageAlt: "What is the Fediverse? A chrome network of connected nodes on black.",
  author: { name: 'Riftn Team' },
  publishedAt: "2026-12-30T12:06:00.000Z",
  updatedAt: "2026-12-30T12:06:00.000Z",
  tags: ["Fediverse", "ActivityPub", "Mastodon", "Federated Social Media", "Decentralized Social Media", "Riftn"],
  readingTime: 5,
  featured: false,
  status: "published",
  seoTitle: "What Is the Fediverse? ActivityPub Apps Explained | Riftn",
  seoDescription: "Learn how the Fediverse connects social media apps, what ActivityPub does, how Mastodon and Riftn interact, and how to join the open social web.",
};
