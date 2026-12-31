import { BlogPost } from '@/types/blog';

export const socialMediaProtocolPost: BlogPost = {
  id: 'what-is-a-social-media-protocol',
  slug: 'what-is-a-social-media-protocol',
  title: 'What Is a Social Media Protocol? AT Protocol, ActivityPub, Nostr and Riftn Explained',
  excerpt: 'A social media protocol is a shared set of rules that lets different apps exchange posts, follows and identities. We measured four of them: network size, spec length, bytes per post and who is still writing code.',
  content: `A social media protocol is a shared set of rules that lets separate apps and servers exchange posts, follows and identities. Email is the familiar example: a Gmail user can write to an Outlook user because both services speak the same protocols. Instagram and TikTok have no such rules, so an Instagram account cannot follow a TikTok account.

Four protocols come up most often in 2026: ActivityPub, the AT Protocol, Nostr and Riftn. Most explainers compare them on paper. We measured them on 8 December 2026: how many accounts each network holds, how long each rulebook is, how many bytes each one wraps around a post, and how much code its developers shipped in the last 90 days.

![Four social media protocols compared: ActivityPub, AT Protocol, Nostr and Riftn, by where your identity lives, where posts live and what happens if you leave](/media/fig-social-protocol-table.jpg)

## Protocol, platform, app: the difference

- A platform, such as Instagram, owns the accounts, the servers, the rules and the app. Leave, and your followers stay behind.
- A protocol is only the rules. Anyone can build an app or run a server that follows them.
- An app is what you open on your phone. Mastodon is an app for ActivityPub. Bluesky is an app for the AT Protocol. Damus is an app for Nostr.

The test is simple. If you can switch apps and keep your followers, you are on a protocol.

## ActivityPub: servers that talk to each other

ActivityPub became a W3C standard on 23 January 2018. Your account lives on one server and looks like an email address: name@server. Servers send each other posts, and the web they form is called the fediverse. Mastodon, Pixelfed, PeerTube and Threads all speak it.

- Identity: tied to your server. If the server closes, the account goes with it.
- Moving: you can move to another server and your followers follow. Your old posts stay where they were.
- Who decides: each server's admin sets the rules and can remove you.

## AT Protocol: one account, many apps

Bluesky built the AT Protocol and opened its network to outside servers in 2024. Your posts sit in a personal data server as signed records. Relays collect those records from every server, and apps build feeds from the combined stream.

- Identity: a permanent ID called a DID, plus a handle that can be your own domain.
- Moving: you can move your whole repository, posts included, to another host.
- Who decides: anyone can run the parts, but Bluesky still hosts most accounts and runs the main relay and app.

## Nostr: a key and some relays

Nostr started in 2020. There are no accounts in the usual sense. You hold a key pair, sign each note with it, and send the note to as many relays as you like. Anyone can run a relay.

- Identity: your key. Nobody can take it away, and nobody can reset it if you lose it.
- Moving: there is nothing to move. Point your app at different relays.
- Who decides: each relay chooses what it stores. No one sets rules for the whole network.

## Riftn: owned by the people who use it

Riftn is a social media protocol with its own app for video, posts, live streams and messaging. It answers a question the other three leave open: who owns the network and who gets paid.

- Identity: a wallet that Riftn creates when you sign in with Google, Apple, email or phone. Your handle, @you@riftn.com, also works across the fediverse. We checked on 8 December: a Mastodon server looking up @riftn@riftn.com gets a valid ActivityPub address back.
- Data: any post can be minted, which writes its full text and a fingerprint of the original into a public blockchain. Photos and video stay off chain so that illegal material can be removed.
- Who decides: badge holders propose and vote on rules, and platform profit goes to people who stake the token. There is no set return.
- Code: the web and mobile apps are public on GitHub.

## How big is each network?

![Accounts by social media protocol on 8 December 2026: Bluesky 48,113,603, the fediverse 13,558,472, Mastodon alone 10,276,337, with 949,564 monthly active fediverse users](/media/fig-social-protocol-size.jpg)

- Bluesky: 48,113,603 accounts, according to the public counter that tracks sign-ups.
- The fediverse: 13,558,472 accounts on 30,692 servers, according to FediDB. 949,564 of them were active in the last month.
- Mastodon alone: 10,276,337 accounts on 7,059 servers, with 697,414 active in the last month, according to Mastodon's own statistics.

Nostr cannot be counted this way, and that is by design. We asked 12 public relays how many profiles they hold. Four refused the question, four did not answer at all, and two capped their reply at 10,000 or 20,000. The two that gave a full answer held 13,914 and 17,167 profiles, and had taken in 16,126 and 14,312 notes in the previous 24 hours. Every relay sees a different slice, so any total you read for Nostr is an estimate.

Account totals also flatter everyone. Seven per cent of fediverse accounts were active last month. Bluesky's counter does not publish an active figure.

## How long is the rulebook?

A protocol is a document before it is a network, so we counted the words in each one, straight from its public source.

![Words in each social media protocol specification: Nostr NIP-01 2,207, Farcaster 6,489, ActivityPub 9,151, AT Protocol 43,569 across 20 specs, all 100 Nostr NIPs 77,004](/media/fig-social-protocol-spec.jpg)

Nostr's core, a document called NIP-01, runs to 2,207 words. You can read it over a coffee, which is one reason so many Nostr apps exist. ActivityPub takes 9,151 words. The AT Protocol spreads 43,569 words over 20 specifications.

Short has a price. Everything NIP-01 leaves out, such as direct messages, lists and payments, lives in optional add-ons. There are 100 of them now, they total 77,004 words, and no app supports them all.

## How much does each protocol wrap around a post?

We took a real public post from Bluesky and one from Mastodon, built the matching Nostr note, and measured the JSON around the words.

![Bytes of JSON each protocol adds to a short post, besides the text: AT Protocol 94, Nostr 342, ActivityPub on Mastodon 2,301](/media/fig-social-protocol-bytes.jpg)

- AT Protocol: a 67-character Bluesky post is a 161-byte record. That is 94 bytes besides the text.
- Nostr: the same sentence as a signed note is 409 bytes. The ID, public key and signature account for most of the extra 342.
- ActivityPub: a 135-character Mastodon post travels as a 2,705-byte activity with 22 fields. About 2,300 bytes are wrapper.

The gap comes from where the signature goes. Nostr signs every note. The AT Protocol signs your repository once per update. ActivityPub signs the delivery request and describes each post in a verbose linked-data format.

## Who is still writing code?

![Human commits in 90 days to 8 December 2026: Riftn web app 4,086, Mastodon 852, Bluesky app 641, AT Protocol 360, Farcaster Snapchain 49, ActivityPub spec 34, Nostr NIPs 24](/media/fig-social-protocol-code.jpg)

We cloned each project's main public repository and counted commits from 9 September to 8 December 2026, with bots and merges removed.

- Mastodon: 852 commits from 36 authors.
- Bluesky's app: 641 commits from 36 authors. The AT Protocol reference code: 360 from 34.
- Farcaster's Snapchain node: 49 commits from 5 authors.
- The ActivityPub specification: 34 commits. Nostr's NIPs: 24.
- Riftn's web app: 4,086 commits.

These repositories do different jobs, so read the numbers as a pulse. A specification should change slowly. Riftn's count is high because features that users request are built and merged in public, several times a day.

## Which one should you use?

- You want the biggest crowd on an open protocol: Bluesky.
- You want a community with its own rules and no company above it: a Mastodon server.
- You want an identity no one can remove, and you can look after a key: Nostr.
- You want one app for video, posts and messages, a share in what the network earns, and a handle the fediverse can follow: [Riftn](https://riftn.com).

For how these networks differ on private messages and public likes, see [Bluesky vs Mastodon vs Farcaster vs Riftn](/guides/bluesky-vs-mastodon-vs-farcaster-vs-riftn-privacy). For who really controls each one, see [the decentralization spectrum](/guides/decentralization-spectrum-social-media).

## Frequently asked questions

### What is a social media protocol?

A shared set of rules that lets different apps and servers exchange posts, follows and identities, the way email protocols let Gmail and Outlook exchange messages. ActivityPub, the AT Protocol, Nostr and Riftn are examples.

### What is the difference between ActivityPub and the AT Protocol?

In ActivityPub your account belongs to one server, and servers pass posts to each other. In the AT Protocol your posts sit in a repository you can move between hosts, and apps read a combined stream of every repository.

### Is Bluesky decentralized?

Partly. The AT Protocol lets anyone run a data server, relay or app, and accounts can move. In practice Bluesky hosts most of the 48 million accounts and runs the main relay.

### Is Nostr a blockchain?

No. Nostr has no chain, token or consensus. It is signed notes passed between relays.

### Is Riftn a protocol or an app?

Both. Riftn is a social media protocol, and the Riftn app is the main way to use it. Posts can be minted on a public blockchain, and Riftn handles work across the fediverse through ActivityPub.

Data collected on 8 December 2026 from the Bluesky user counter, FediDB, the joinmastodon.org statistics API, 12 public Nostr relays and each project's public Git repository.

See [what the Fediverse is and how to find a Riftn profile from Mastodon](/guides/what-is-the-fediverse) for a practical guide.`,
  bannerImage: '/media/what-is-a-social-media-protocol-card.jpg',
  bannerImageAlt: 'What is a social media protocol: AT Protocol, ActivityPub, Nostr and Riftn explained with data',
  author: { name: 'Riftn Team' },
  publishedAt: '2026-12-08T23:00:00.000Z',
  updatedAt: '2026-12-08T23:00:00.000Z',
  tags: ['Social Media Protocol', 'AT Protocol', 'ActivityPub', 'Nostr', 'Bluesky', 'Mastodon', 'Decentralized Social', 'Riftn'],
  readingTime: 8,
  featured: false,
  status: 'published',
  seoTitle: 'What Is a Social Media Protocol? AT Protocol vs ActivityPub vs Nostr',
  seoDescription: 'A social media protocol lets different apps share posts, follows and identities. AT Protocol, ActivityPub, Nostr and Riftn compared with data from December 2026.',
};
