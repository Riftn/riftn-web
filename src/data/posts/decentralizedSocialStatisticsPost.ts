import { BlogPost } from '@/types/blog';

export const decentralizedSocialStatisticsPost: BlogPost = {
  id: 'decentralized-social-media-statistics',
  slug: 'decentralized-social-media-statistics',
  title: 'Decentralized Social Media Statistics (January 2027)',
  seoTitle: 'Decentralized Social Media Statistics, January 2027',
  seoDescription: 'How many people use Bluesky, Mastodon and other decentralized social networks? Accounts, active users and growth, checked monthly with every source linked.',
  excerpt: 'How many people use Bluesky, Mastodon and other decentralized social networks? Accounts, active users and growth, checked monthly with every source linked.',
  content: `About 6.3 million accounts were active on decentralized social media in the past month. Bluesky has about 5.2 million of them. The fediverse, a group of networks that can talk to each other and includes Mastodon, has about 1 million.

We collect these figures at the start of each month and link every source, so you can check them or quote them. Riftn publishes this page and is in the first table, near the bottom, because it is small.

![Bar chart of daily phone users in July 2026: Threads 147 million, X 123.7 million and Bluesky about 3 million](/media/fig-decentralized-social-daily-users.jpg)

## Users by network

Active means the account did something in the past month. Each network counts that in its own way.

| Network | Active in a month | Accounts ever made | Share active | Servers |
| --- | --- | --- | --- | --- |
| Bluesky | About 5.2 million | 49.1 million | 10.7% | 99.2% of active accounts are on Bluesky's own |
| Mastodon | 725,700 | 10.3 million | 7.0% | 6,993 |
| Pixelfed | 91,700 | 1.3 million | 7.1% | 626 |
| PeerTube | 58,800 | 1.1 million | 5.4% | 1,801 |
| Lemmy | 30,900 | 464,000 | 6.7% | 398 |
| PieFed | 10,300 | 27,100 | 38.0% | 93 |
| Loops | 3,770 | 49,800 | 7.6% | 28 |
| Riftn | 699 | 6,638 | 10.5% | One team |
| Nostr | No reliable count | No reliable count | Not known | Anyone can run a relay |
| Farcaster | No current public count | No current public count | Not known | Network School, plus independent operators |

Sources: [BskyCheck](https://bskycheck.com/stats.php) and [Are We Decentralized Yet](https://arewedecentralizedyet.online/) for Bluesky, [Mastodon's own statistics](https://api.joinmastodon.org/statistics), [Framasoft](https://framablog.org/2026/12/21/framasoft-en-chiffres-edition-2026/) for PeerTube, our [live stats](/stats) for Riftn and [FediDB](https://fedidb.com/software) for the rest.

## Which networks are growing?

- **Mastodon is up.** Active accounts went from 683,007 on 1 December to 725,744 on 31 December, a rise of 6.3%. It is still far below its peak of [more than 2.6 million](https://absolutelymaybe.plos.org/2025/10/30/a-mastodon-migration-from-bluesky-would-be-different/) in November 2022.
- **Bluesky is mixed.** It added 1.1 million accounts in December, its best month since April 2025. But only 10.2% of new accounts were still active a month after joining. And [Similarweb says](https://techcrunch.com/2026/08/11/blueskys-active-user-base-is-shrinking-as-its-focus-expands-beyond-the-app/) its monthly phone audience fell from 22.1 million at the end of 2024 to 10.7 million in spring 2026.
- **PeerTube is up.** Framasoft counted 280,000 more videos than a year ago, though it also changed how it counts.

## Who makes up the fediverse?

Mastodon is about two thirds of it. The rest is spread across apps for photos, forums, video and blogs.

![Bar chart of fediverse accounts active in a month: Mastodon 697,000, Pixelfed 92,000, PeerTube 32,600, Lemmy 30,900, NodeBB 26,000, PieFed 10,300 and WriteFreely 7,240](/media/fig-fediverse-active-accounts.jpg)

The chart uses one tracker, FediDB, for every app. It reaches fewer Mastodon and PeerTube servers than the projects' own counts, so those two are lower here than in the table.

## What people do on Bluesky in a day

On 31 December 2026, [BskyCheck](https://bskycheck.com/stats.php) counted:

- 1,485,387 accounts that posted, liked, followed or reposted.
- 654,781 accounts that wrote a post.
- 3.8 million posts, of which 46% were replies.
- 22.1 million likes.

More than half of all Bluesky accounts, 58.7%, have never posted.

## How big is that next to X and Threads?

Small. Similarweb put Threads at 147 million daily phone users in July 2026, X at 123.7 million and Bluesky at about 3 million. For every person who opens Bluesky on a phone, about 49 open Threads.

## Why do the numbers disagree?

- **Active means different things.** BskyCheck counts accounts that did something in public, from a sample. Similarweb estimates how many people opened the app, so its monthly figure for Bluesky is about twice as high.
- **Trackers miss servers.** Mastodon counts 10.3 million accounts and FediDB finds 8.8 million, because each one reaches a different set of servers.
- **One project can move the total.** FediDB's count for the fediverse fell from 31.7 million accounts to 15.2 million in the last days of December. NodeBB forums explain it: they went from 17.1 million to 0.6 million.
- **Servers report their own numbers.** On 1 January one server [reported 774,082 active accounts](https://arewedecentralizedyet.online/csv-viewer.html?csv=data/fedi-mau/2027-01-01T07:10:23Z.csv), more than twice as many as mastodon.social. It wasn't on the list the day before. So the server shares on this page are from 31 December.
- **One person can hold several accounts.** Bots and spare accounts count too, so no network can say exactly how many people it has.

## How we count

We take each network's own public count first and an independent tracker second. Where nobody publishes a number we can check, we leave a gap. The Riftn row includes 2,000 accounts from before our current records. It counts only recorded activity, so it is lower than the monthly total on our [live stats page](/stats), which adds an allowance for activity outside our own log.

If you use these figures, please link to this page so readers can see the date and the sources. For what each network is like to use, read our [comparison of the best decentralized platforms](/guides/best-decentralized-social-media-platforms).

## Frequently asked questions

### How many people use decentralized social media?

About 6.3 million accounts were active in the past month: 5.2 million on Bluesky and 1 million across the fediverse. Some people use both, so the number of people is lower.

### What is the biggest decentralized social network?

Bluesky, with 49.1 million accounts and about 5.2 million active in a month. But nearly all of them sit on servers run by one company. In the fediverse the biggest host holds 23.5% of active accounts, so Mastodon is the biggest network that is also spread out.

### How many people use Mastodon?

725,744 accounts were active in the 30 days to 31 December 2026, across 6,993 servers. About 10.3 million accounts exist in total.

### How many people use Bluesky?

About 5.2 million accounts do something in public in a month, and 1.5 million did on 31 December 2026. Similarweb estimated about 3 million daily phone users in July 2026, which includes people who only read.

### Is decentralized social media growing?

Slowly and unevenly. Mastodon's active accounts rose 6.3% in the past month but are far below their 2022 peak. Bluesky keeps adding accounts, while Similarweb says fewer people open its phone app than in 2024.`,
  bannerImage: '/media/decentralized-social-media-statistics-card.jpg',
  bannerImageAlt: 'Decentralized social media statistics: accounts, active users and growth',
  author: { name: 'Riftn Team' },
  publishedAt: '2027-01-01T12:00:00.000Z',
  updatedAt: '2027-01-01T12:00:00.000Z',
  tags: ['Decentralized Social Media', 'Statistics', 'Bluesky', 'Mastodon', 'Fediverse', 'Alternative Social Media', 'Riftn'],
  readingTime: 5,
  featured: false,
  status: 'published',
};
