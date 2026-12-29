import { BlogPost } from '@/types/blog';

export const firstUserBuiltSocialNetworkPost: BlogPost = {
  id: 'first-user-built-social-network',
  slug: 'first-user-built-social-network',
  title: 'Riftn: The First User-Built Social Network, Owned by the Public',
  excerpt: 'On Riftn, any user can prompt a feature. We counted 2,841 prompts and compared the results with Mastodon, Bluesky and other decentralized, alternative social networks.',
  content: `On most social networks, a product team decides what you get. On Riftn, any user can prompt a feature. If it suits everyone, it becomes a default in the app we all share. If it doesn't, it goes under settings. By Christmas Day 2026, 2,841 prompts had been posted and 2,699 had shipped, most of them within a day.

We believe that makes Riftn the first user-built social network, owned by the public, with code in the open since 2021. It is also an experiment, and nobody can tell you yet how it ends.

"First" is a big word, so we audited the decentralized social networks and alternative social media apps with the best claim to it. Several beat us to parts of the idea, and one did so by more than ten years. Here is what we found.

![Ten social networks compared by who holds them and how a user gets a new feature](/media/fig-first-user-built-network-compare.jpg)

## What "user-built" and "publicly owned" mean

Loose definitions make easy winners, so we set three tests.

- **Built by users.** Any user, coder or not, can prompt a feature and see it ship in the app everyone uses, as a default or under settings.
- **Owned by the public.** Anyone can read and reuse the app's code, vote on its direction and take a share of what it earns.
- **A working social network.** People post, watch, chat and follow each other there. A toolkit for making other apps doesn't count.

Plenty of networks pass one test. We looked for any that passed all three before Riftn did.

## What users have built on Riftn so far

We went through the full history of the Build board, from the first prompt on 22 February 2026 to midday on Christmas Day. As far as we know, no other social network has published numbers like these.

- **2,841 prompts posted** from 64 accounts. 61 of those accounts have had at least one prompt ship.
- **2,699 prompts shipped**, or 95%. Another 40 are in progress, and 102 were turned down.
- **4.8 hours from prompt to shipped**, for the typical prompt. Four in five shipped within a day.
- **54 prompts in October, 914 in November** and 1,685 in December by Christmas Day.

![Bar chart of how long 2,341 Riftn prompts took to ship: 354 under 1 hour, 935 in 1 to 6 hours, 590 in 6 to 24 hours, 450 in 1 to 7 days and 12 in over 7 days](/media/fig-build-board-time-to-ship.jpg)

You don't need to write a specification. Half of all prompts are 30 words or fewer. Here are some that shipped, with the time each one took:

- **Skip languages I already read.** A Greek speaker was tired of seeing Greek posts translated, and asked for a "don't translate" list in settings. 35 hours.
- **Hide menu items I never use.** They now tuck under a More button. Under 5 hours.
- **Save favourite radio stations** in a list of their own. Under 2 hours.
- **Hide a reply on my own post.** Under 2 hours.
- **Schedule a post** to go live later. Under 8 hours.
- **Turn off my early supporter badge.** It got its own switch in settings. Under half an hour.

The first and last on that list show why settings matter. Most people will never need a list of languages to skip. The person who asked does, so it exists, and nobody else has to notice.

## Community-owned social networks that came first

### Diaspora, 2010

The oldest serious claim belongs to Diaspora. Its founders raised over $200,000 on Kickstarter, then handed the project to its community on 27 August 2012. Volunteers have run it since, and they moved decisions to Loomio, where anyone can weigh in.

If "user-built" meant "built by volunteers from the community", Diaspora would win and this article would stop here. But a member who can't write code can only suggest a feature and hope a volunteer picks it up.

### Mastodon, 2016

Anyone can run a Mastodon server and change its code. The project is moving to a European non-profit, and says its plans for community governance are still in progress. Your own changes live on your own server. To reach everyone else, they need the core team to accept them.

### social.coop, 2017

Members of social.coop pay a small monthly fee, own their server together and vote on how it runs. That may be the purest user ownership on this list. The software underneath is Mastodon, so members govern the house without designing the building.

### Hive, 2020

The Steem community copied its own blockchain and walked out after a takeover. Hive has no company at the top. Stakeholders vote on proposals, a shared fund pays for the winners, and new coins go to authors and curators.

Hive passes most of the ownership test, and it did so before Riftn existed. To get something built there, you write a proposal, win enough stake-weighted votes and find developers to do the work.

### Nostr, 2020

Nobody owns Nostr. It is an open protocol, and your account is a key you hold. That freedom means there is no main app to change: you pick a client someone else wrote, or you write one.

## Open networks a company still owns

- **Minds** publishes its code and raised $1 million by selling shares to the crowd. It also took $6 million from a venture investor, and it is a private company.
- **Bluesky** publishes its app under an open licence and lets you move your account elsewhere. Bluesky Social, a public benefit corporation, runs the main app.
- **Farcaster** changed owners twice in 2026: Neynar bought it in January, and Network School bought it from Neynar in October.
- **Lens** passed from Avara to Mask Network in January 2026.

On the last two, users held their own accounts, yet we found no sign that anyone asked them to vote before the network changed hands.

## The newcomer: building by prompt

In 2026, prompting software into existence stopped being strange. Among the networks we checked, Bluesky comes closest to what we do.

Its Attie app, announced in March, began by building custom feeds. In October it added websites, games and polls. What you make sits beside the Bluesky app or inside a post. It doesn't change the Bluesky app itself.

We're glad it exists. An idea with no competition is usually a bad idea.

## How other networks handle feature requests

Open source networks keep their feature requests in public, so we counted them. On 25 December 2026 we looked at the GitHub pages of Mastodon, Bluesky and Diaspora, and compared requests marked as completed with requests still open.

![Feature requests done and still open: Mastodon 278 done and 2,819 open, Bluesky 451 done and 882 open, Diaspora 808 done and 255 open, Riftn 2,699 done and 40 open](/media/fig-feature-requests-compared.jpg)

- **Mastodon** has 2,819 suggestions open and 278 completed. The typical completed one took 654 days.
- **Bluesky** has 882 feature requests open and 451 completed, with a typical wait of 123 days.
- **Diaspora** has 255 open and 808 completed, with a typical wait of 124 days. That is a fine record for volunteers.
- **Riftn** has 40 open and 2,699 shipped, with a typical wait of 4.8 hours.

This isn't a perfect match. Our count includes bug fixes and small tweaks, while theirs covers feature requests only, and those teams also plan work in other places. So we checked ours again without anything that looked like a fix or a tweak. The typical wait rose to 6.3 hours.

The gap says less about effort than about design. Those projects were built for programmers to contribute code. Riftn was built for users to contribute ideas.

## Why we say Riftn is the first

We know of no earlier network that passes all three tests together.

**Its users build it.** Anyone can open [riftn.com/build](https://riftn.com/build), type a prompt, attach a screenshot or speak. Others vote and comment. A feature that suits everyone becomes a default. One that isn't made a default goes under settings, so a niche idea still gets built without changing the app for everybody else. So far 95% of prompts have shipped.

**The public owns it.** Our oldest public repository opens with a commit dated 26 July 2021, back when Riftn was called DeHub. The web app now carries the MIT licence, so anyone can copy it, change it and run with it. Badge holders propose and vote on rules through [governance](https://riftn.com/governance), and people who [stake](https://riftn.com/stake) share in platform revenue.

**It is a working network.** Posts, video, live streams, music, stages, communities, encrypted messages and games run in one app, on the web and on phones.

Diaspora proved a community could keep a network alive. Hive proved one could govern a network and pay its writers. Riftn adds the missing piece: the person with the idea no longer needs to be a programmer, or to know one.

## Which decentralized social network should you choose?

Most alternative social media apps are good at one thing, so choose by what matters to you.

- **A timeline without adverts:** Mastodon.
- **The easiest move from X:** Bluesky, with an account you can take elsewhere.
- **An account no company can close:** Nostr.
- **Posts on a blockchain that pays writers:** Hive.
- **A say in what the app becomes:** Riftn.

Riftn is decentralized in some places and not in others. You can mint posts on a blockchain, people on Mastodon can follow your profile, and users shape the app. One team still runs the servers. Our [top 10 alternative social media apps](/guides/top-10-alternative-social-media-apps-2026) compares the wider field.

## A pioneering experiment, with real risks

Nobody has run a social network this way for long, us included. These are the open questions.

**Will more people build?** Two accounts posted 1,692 of the 2,841 prompts, about three in five, and our own team posts there too. New builders are arriving, with 20 first-timers in November and 14 so far in December. A user-built network needs far more.

**Who says no?** Settings settle most arguments, because a feature doesn't have to win over everyone to exist. But our team still reviews what ships and which features become defaults, and it has turned down 102 prompts. Almost half were duplicates. Among the rest were a built-in browser wired to your wallet, which we judged too big a security risk, and a way to swap spreadsheets of other people's email addresses, which would break their privacy.

**Does speed cost quality?** Sometimes. At least 648 prompts, or 23%, have a title that describes something broken. Shipping this fast causes some of those bugs, and it also gets them fixed the same day more often than not.

**Can it run without us?** Not today. The web and mobile code is public, but the server code is not, and one team runs the main servers. "Owned by the public" describes a direction as well as a fact, and this is the part we have left to finish.

**What does ownership pay?** Nobody can promise a number. Staking has no set return, and it isn't a share in a company.

We could have left this section out. An experiment that hides its results isn't one.

## Add your line to it

For twenty years, people have made social networks valuable and then asked permission to improve them. We think the next twenty should work the other way round.

So test us. Think of the thing that annoys you most about the apps you use every day, open [riftn.com/build](https://riftn.com/build) and ask for the fix. You will own everything and be happy.

For the longer case on ownership, read [the first truly user-owned social network](/guides/first-user-owned-social-network). To see where every network sits, read [the decentralization spectrum](/guides/decentralization-spectrum-social-media).

## Frequently asked questions

### What is a user-built social network?

A social network where ordinary users, including those who can't code, decide and create the features in the app everyone shares. On Riftn they do it by prompting features on the Build board.

### Is Riftn really the first?

We believe so, by the three tests in this article. Diaspora was community-run from 2012 and Hive has been community-governed since 2020, but we know of no earlier working social network where any user can prompt features into the shared app and also share in what it earns.

### What is an open source social network?

A social network whose code anyone can read, reuse and change. Mastodon, Diaspora, Bluesky and Riftn all publish app code. Open source tells you who can copy the software. It doesn't tell you who decides what goes into it.

### Is Riftn a decentralized social network?

Partly. Users prompt the features, badge holders vote on rules, posts can live on a blockchain, and people on Mastodon can follow Riftn profiles. The main servers are still run by one team.

### What is the best alternative to mainstream social media?

It depends on what you want to change. Mastodon has no adverts, Bluesky feels closest to X, and Nostr gives you an account no company can close. Choose Riftn if you want to decide what the app does next.

### Which social networks are community-owned?

social.coop belongs to its members, volunteers run Diaspora, and coin holders govern Hive. Riftn users build the features, vote on rules and can share in platform revenue.

### How long does it take to get a feature built on Riftn?

The typical prompt ships 4.8 hours after it is posted, and four in five ship within a day. That covers 2,341 shipped prompts from 5 November to 25 December 2026.

### Is Riftn open source?

The web app is open source under the MIT licence, and the mobile app's code is public. Our public code goes back to July 2021. The server code is not public yet.

### Who owns Riftn?

A company runs the service today. The public can reuse the web app's code, badge holders vote on rules, and stakers share in platform revenue with no set return.

### How do I add a feature to Riftn?

Open riftn.com/build and describe it by typing, speaking or attaching a screenshot. After review, a feature either becomes a default for everyone or goes under settings.

Build board figures come from the public board on 25 December 2026 and count every account, including our own team's. Ship times are recorded from 5 November 2026, so they cover 2,341 of the 2,699 shipped prompts. Typical means the median. GitHub counts use each project's own label for feature requests, and completed means closed as completed. We checked the other networks on 25 December 2026, using their own pages where we could: [Diaspora](https://blog.diasporafoundation.org/1-diaspora-celebrates-one-year-as-a-community-project), [Mastodon](https://blog.joinmastodon.org/2025/11/the-future-is-ours-to-build-together/), [social.coop](https://wiki.social.coop/wiki/Governance), [Hive](https://github.com/openhive-network/hive), [Lens](https://decrypt.co/355335/ethereum-vitalik-buterin-decentralized-social-media-farcaster-lens-change-hands), [Minds](https://en.wikipedia.org/wiki/Minds_%28social_network%29), [Bluesky](https://bsky.social/about/faq), [Farcaster](https://www.theblock.co/news/ecosystems/2026-10-15-network-school-acquires-farcaster-from-neynar-418720) and [Attie](https://www.pcworld.com/article/3102155/blueskys-new-ai-app-can-vibe-code-your-social-feed.html).`,
  bannerImage: '/media/first-user-built-social-network-card.jpg',
  bannerImageAlt: 'Built by its users: why Riftn is the first user-built social network, owned by the public',
  author: { name: 'Riftn Team' },
  publishedAt: '2026-12-25T14:00:00.000Z',
  updatedAt: '2026-12-25T14:00:00.000Z',
  tags: ['User-Built Social Network', 'Decentralized Social Media', 'Alternative Social Media', 'Open Source Social Network', 'Community-Owned', 'Build', 'Riftn'],
  readingTime: 11,
  featured: false,
  status: 'published',
  seoTitle: 'First User-Built Social Network vs Decentralized Alternatives',
  seoDescription: 'Riftn users have shipped 2,699 features and fixes, half within 4.8 hours. See how it compares with Mastodon, Bluesky and other decentralized social networks.',
};
