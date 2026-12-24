import { BlogPost } from '@/types/blog';

export const gifPacksPost: BlogPost = {
  id: 'gif-paketi-cikartma-paketleri-2026',
  slug: 'gif-paketi-cikartma-paketleri-2026',
  title: 'Free GIF and Sticker Packs in 2026: How to Download Them and How to Share Them',
  excerpt: 'Where to find free GIF and sticker packs in 2026, how to save and share them, and what each app accepts. We also saved one clip in five formats to see why GIF files get so large.',
  content: `A GIF pack is a set of GIFs or stickers that you add to your keyboard or picker once and then send with one tap. This guide covers where to find free packs, how to save a GIF to your phone, how to share a whole pack with a link, and what file each app will accept.

We also ran a test. We saved the same two-second clip as a GIF, an APNG, a WebP, an MP4 and a WebM. The GIF came out at 936 KB. The WebM came out at 32 KB.

## What changed in 2026

Google switched off the Tenor API on 30 June 2026. Tenor was the search box behind the GIF button in many apps, so pickers in X, Discord, WhatsApp and Bluesky had to move to another source. The tenor.com website still works, and so does GIF search in Google's own keyboard, Gboard.

For you this means two things. A GIF you used to find in one app may not show up there any more. And saved packs matter more, because a pack you added stays in your picker whatever search engine the app uses.

## Where to find free GIF and sticker packs

- GIPHY and tenor.com: search by word, open a GIF, then save or share it.
- WhatsApp: open the sticker tab and tap the plus sign to see the free packs in the app.
- Telegram: tap any sticker in a chat to see its pack, then add the pack. Every pack has a link you can forward.
- Signal: open the sticker tab and tap the plus sign. Packs travel as links.
- Riftn: open [riftn.com/packs](/packs). Every emoji, sticker and GIF pack has its own page and its own link.

## How to download a GIF

- On a phone: press and hold the GIF, then choose save or download.
- On a computer: right-click the GIF and choose to save the image.
- On GIPHY: open the GIF, tap share, then download.
- Check the file after saving. If it ends in .mp4 or .webp, the site gave you a smaller format in place of a real GIF. It will still play, but some apps will treat it as a video.

## How to share a pack

Sending one GIF at a time is slow. A pack link sends the whole set.

- In Telegram and Signal, open the pack and forward its link.
- In WhatsApp, a friend can tap a sticker you sent and add its pack.
- On Riftn, open the pack page and tap "Copy link". Whoever opens the link can tap "Add to my picker" and use the pack in chats, comments and reactions.

## Why are GIF files so large?

GIF dates from 1987. It stores each frame with at most 256 colours and has no way to describe motion between frames. Video formats do both jobs far better.

To put a number on it, we built a two-second clip of a moving colour gradient, 480 pixels wide at 20 frames a second, and saved it five ways on 8 December 2026.

![The same 2 second clip saved in five formats: APNG 1,448 KB, GIF 936 KB, WebP 342 KB, MP4 49 KB, WebM 32 KB](/media/fig-gif-packs-video.jpg)

The GIF is 19 times the size of the MP4 and 29 times the size of the WebM. That is why most "GIFs" you see in apps are really short silent videos.

Stickers behave differently. We drew a flat cartoon face on a transparent background, 512 pixels wide, and animated it for two seconds.

![One animated cartoon sticker saved in five formats: lossy WebP 205 KB, GIF 158 KB, APNG 133 KB, lossless WebP 55 KB, WebM 46 KB](/media/fig-gif-packs-sticker.jpg)

With flat colours the GIF holds up, and lossy WebP is the worst choice of the five. Lossless WebP cut the file to about a third of the GIF. If you make stickers, export lossless WebP or WebM and you will fit under every limit below.

## What each app accepts

![Sticker rules by app: WhatsApp WebP up to 100 KB static or 500 KB animated at 512 by 512 pixels with 3 to 30 per pack, Telegram 64 KB or 256 KB at 512 pixels with 120 per pack, Signal 300 KB at 512 by 512 with 200 per pack, Discord 512 KB at 320 by 320, Riftn 2 MB or 8 MB for GIFs with 5 to 120 per pack](/media/fig-gif-packs-limits.jpg)

- WhatsApp takes WebP only. A static sticker can be 100 KB and an animated one 500 KB, at exactly 512 by 512 pixels. A pack holds 3 to 30 stickers.
- Telegram takes PNG or WebP for static stickers and WebM video for moving ones, up to 256 KB and three seconds. A set holds up to 120 stickers.
- Signal takes PNG, WebP and APNG up to 300 KB. It does not accept GIF. A pack holds up to 200 stickers.
- Discord takes PNG and APNG at 320 by 320 pixels, up to 512 KB.
- Riftn takes PNG, GIF, WebP and JPEG. Stickers and emoji can be 2 MB each and GIFs 8 MB.

Our 936 KB test GIF is too big for a sticker slot on WhatsApp, Telegram, Signal and Discord. It fits in a Riftn GIF pack as it is.

## GIF packs on Riftn

Riftn is a social media protocol, and packs are one of its newest parts. The first packs went up on 7 December 2026. When we checked on 8 December there were two public packs: a sticker pack with 24 stickers and an emoji pack with 11 emoji. Nobody had published a GIF pack yet, so the first one is still open.

Anyone who is signed in can add a pack and use it. Publishing your own pack is for badge holders, and the badge sets how much you can publish.

![What each Riftn badge can publish, 7 of 13 tiers shown: Crab 1 pack of each kind with 8 emoji, 5 stickers or 3 GIFs, up to Megalodon with 15 packs of each kind holding 200 emoji, 120 stickers or 120 GIFs](/media/fig-gif-packs-tiers.jpg)

To build a pack, open [the packs page](/packs), name it and tap "Create". Then upload several images at once, or paste an image or GIF link and tap "Add from link". Your pack gets a public page that you can share anywhere.

## Is it legal to share GIFs?

Most GIFs are cut from films, series and football broadcasts, and the copyright stays with whoever made the original. Sending one in a chat is rarely a problem in practice. Publishing a pack built from someone else's footage, or selling it, is a different matter. The safe route is to make packs from your own drawings, photos and videos.

## Frequently asked questions

### What is a GIF pack?

A GIF pack is a named set of GIFs that you add to your picker in one step. After that the GIFs sit next to your emoji and you send them with one tap.

### Where can I download free GIF packs?

GIPHY and tenor.com let you save single GIFs for free. For whole packs, look in the sticker tab of WhatsApp, Telegram or Signal, or browse [the Riftn packs page](/packs).

### Why did GIF search stop working in some apps?

Google closed the Tenor API on 30 June 2026. Apps that used it for their GIF button had to switch to another provider, and results changed.

### How many stickers fit in one pack?

WhatsApp allows 3 to 30, Telegram up to 120 and Signal up to 200. On Riftn it depends on your badge, from 5 to 120 stickers and from 3 to 120 GIFs in a pack.

### Which format should I use for stickers?

Lossless WebP or WebM. In our test they were about a third of the size of the same sticker saved as a GIF.`,
  bannerImage: '/media/gif-paketi-cikartma-paketleri-2026-banner-r2.jpg',
  bannerImageAlt: 'Free GIF and sticker packs in 2026: how to download and share them',
  author: { name: 'Riftn Team' },
  publishedAt: '2026-12-09T00:00:00.000Z',
  updatedAt: '2026-12-09T00:00:00.000Z',
  tags: ['GIF', 'Stickers', 'Emoji', 'Packs', 'WhatsApp', 'Telegram', 'Riftn'],
  readingTime: 7,
  featured: false,
  status: 'published',
  seoTitle: 'Free GIF and Sticker Packs 2026: How to Download and Share',
  seoDescription: 'Free GIF and sticker packs in 2026: where to find them, how to download and share them, the file limits of WhatsApp, Telegram and Signal, and our GIF size test.',
};
