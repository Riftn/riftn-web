import type { BlogPost } from '@/types/blog';

export const livePaymentGuides: BlogPost[] = [
  {
    id: "livestream-revenue-share-what-creators-keep-from-1000",
    slug: "livestream-revenue-share-what-creators-keep-from-1000",
    title: "Which livestream payments leave creators 90% or more? A $1,000 comparison",
    excerpt: "Compare $1,000 in KICK subscriptions and Ko-fi tips, see why payment size costs one band $54, and calculate the host’s share of a Riftn tip in RIFT.",
    seoDescription: "Compare $1,000 in KICK subscriptions and Ko-fi tips, see why payment size costs one band $54, and calculate the host’s share of a Riftn tip in RIFT.",
    bannerImage: "/media/creator-guides/which-creator-tools-let-you-keep-90-or-more-of-a-payment-figure.jpg",
    bannerImageAlt: "A 100-unit Riftn tip leaves 90 units at the standard rate and 99 at Megalodon.",
    author: { name: "Riftn Team" },
    publishedAt: "2026-12-20T22:48:00.000Z",
    readingTime: 3,
    tags: ["Live streaming", "Creator income", "Fees"],
    status: "published",
    featured: false,
    content: `
Two musicians each collect $1,000 in tips. One takes 20 payments of $50. The other takes 200 payments of $5. At 3% plus 30 cents a payment, the second musician pays **$54 more** for the same night’s work.

**KICK pays creators 95% of subscription revenue. Ko-fi Free leaves one-off tips free of its own service fee, though the processor still charges. A standard Riftn tip leaves the host 90% in RIFT.** Riftn publishes this guide. We keep the token amounts separate because a RIFT balance has no official exchange price.

## Where the $1,000 goes

Suppose a band sells a month of subscriptions to 200 listeners on KICK. At the $5 price in KICK’s example, each subscription earns the band $4.75. That puts $950 on the statement. KICK says the other $50 covers processing. Deducting another card fee here would count it twice.

| Fan payment | Amount left | What the calculation includes |
| --- | --- | --- |
| 200 KICK subscriptions at $5 | $950 | KICK’s 95% share for the creator |
| 200 one-off Ko-fi Free tips at $5 | $910 | $30 in percentage fees plus $60 in fixed fees |
| 20 one-off Ko-fi Free tips at $50 | $964 | $30 in percentage fees plus $6 in fixed fees |

The Ko-fi rows use its illustrative processor rate of 3% plus $0.30. Check the rate on your own PayPal or Stripe statement, especially for overseas payments. The examples assume successful payments in one currency and leave out taxes and refunds. The subscription lasts a month. Someone who tips once has made no promise to come back.

![At the same $1,000 gross, processing costs $36 for 20 large tips and $90 for 200 small ones. The fixed portion grows from $6 to $60.](/media/creator-guides/live-tip-sizes.svg)

## Can a free tip page fall below 90%?

Yes. A $3 tip costs 9 cents plus 30 cents under those assumptions. You keep $2.61, or **87%**. The first whole-cent tip that clears 90% before rounding fees is $4.29. To find your own cutoff, subtract the percentage charge from 10% and divide the fixed charge by what remains. Here that’s $0.30 divided by 0.07.

For a show with a $5 suggested tip, open Ko-fi’s payment settings before you share the link. If the optional 5% service fee applies, another $50 comes off those 200 tips. The $910 becomes $860. Look for the one-off tip setting specifically. Memberships have their own fee.

## What a Riftn host keeps in tokens

For 1,000 RIFT in eligible tips, a host on the standard 10% fee keeps **900 RIFT**. A host already on the 1% Megalodon tier keeps **990 RIFT**. The difference is 90 RIFT. Neither figure tells the band how much of a dollar studio bill it can pay. Check the currency status before including token receipts in a cash budget.

If the venue wants a deposit on Monday, the next question is [when the money reaches your account](/guides/first-livestream-tip-token-reward-and-bank-payout).

## Sources

[KICK subscription split](https://help.kick.com/en/articles/15159722-understanding-kick-s-revenue-split) · [Ko-fi fees and settings](https://help.ko-fi.com/hc/en-us/articles/360002506494-Does-Ko-fi-take-a-fee) · [Riftn fee schedule](/docs/dapps) · [RIFT currency status](/docs/token/overview)

## Related reading

[Compare Riftn tips, Nostr zaps and self-hosted payments](/guides/which-creator-tools-let-you-keep-90-or-more-of-a-payment)
`,
  },
  {
    id: "first-livestream-tip-token-reward-and-bank-payout",
    slug: "first-livestream-tip-token-reward-and-bank-payout",
    title: "How long does it take to earn from livestreaming? From first tip to bank payout",
    excerpt: "Follow a weekend of shows through KICK subscription setup, Ko-fi payments and Riftn token rewards. Find out which receipt you can use to plan a bank payment.",
    seoDescription: "Follow a weekend of shows through KICK subscription setup, Ko-fi payments and Riftn token rewards. Find out which receipt you can use to plan a bank payment.",
    bannerImage: "/media/creator-guides/how-soon-can-you-earn-from-your-first-riftn-livestream-figure.jpg",
    bannerImageAlt: "The first payment trail from a live broadcast to viewer support and a wallet credit.",
    author: { name: "Riftn Team" },
    publishedAt: "2026-12-20T22:47:00.000Z",
    readingTime: 3,
    tags: ["Live streaming", "Creator income", "Viewer rewards"],
    status: "published",
    featured: false,
    content: `
You finish a Friday set with a tip in your account. Can you use it to pay the sound engineer on Monday?

**A viewer can tip during your first eligible Riftn stream. The credit is in RIFT.** Ko-fi sends a payment straight to your connected processor. On a new KICK channel, you first need five cumulative hours on air to unlock subscription setup. None of those events gives the engineer a bank deposit date.

## A weekend on a new KICK channel

Imagine a new KICK channel that runs from 8 to 10 on Friday night. The dashboard should have two hours to count towards the five. A second two-hour set on Saturday brings the total to four. Start at 8 on Sunday and you reach five at 9, assuming KICK counts every minute.

![KICK example. Two hours on Friday and two on Saturday add up to four. One more hour on Sunday reaches the five-hour setup threshold.](/media/creator-guides/live-five-hours.svg)

Open Achievements in the Streamer Dashboard and check the recorded total. Once the option appears, select **Enable Subscriptions** and finish setup. A listener still has to subscribe. If the first sale comes a week later, that week belongs in your estimate of how long it took to earn.

## Which receipt do you have?

| Route | First evidence of support | What comes next |
| --- | --- | --- |
| Riftn tip | The host sees a credit in RIFT | Check the fee and the amount available in the app |
| Ko-fi tip | The payment appears in PayPal or Stripe | Check the processor’s availability date and bank transfer |
| KICK subscription | A paid subscription appears in the dashboard | Check Stripe setup and the payout cycle |

Ko-fi holds no balance for you to build up to a minimum. A payment can appear in Stripe while your bank still shows nothing. Look up the payout that contains the payment before promising anyone a date.

KICK normally pays non-verified streamers monthly. Verified streamers can request weekly payments. Local rules can change that schedule. Once KICK sends a US ACH payment, it quotes another two to three business days. Counting those days from the moment a fan subscribes can put your estimate weeks out.

## Who earned the watch reward?

Say you host a guitar lesson. A student tips 100 RIFT. At the standard fee you receive 90 RIFT. You also run a campaign that credits a qualifying viewer 10 RIFT for watching. The lesson earned you 90 RIFT in tips. The other 10 belongs to the viewer. If you funded the campaign, use the actual debit from your campaign balance to work out your cost.

Riftn’s currency page says the on-chain token has yet to launch. Record the tip as in-app support. Leave the bank deposit date blank unless you have a separate cash payment to match.

For the next show, write down when the offer became available, when someone paid and when the money cleared. If the engineer needs paying on Monday, budget from the last entry.

## Sources

[KICK subscription eligibility](https://help.kick.com/en/articles/12273402-how-to-become-a-kick-streamer-and-enable-subscriptions) · [KICK payout schedule](https://help.kick.com/en/articles/15159725-kick-payout-schedule-and-methods) · [Ko-fi payments](https://help.ko-fi.com/hc/en-us/articles/115003980093-How-do-I-get-paid) · [Riftn fees](/docs/dapps) · [RIFT status](/docs/token/overview)

## Related reading

[Check your first Riftn broadcast](/guides/how-soon-can-you-earn-from-your-first-riftn-livestream) · [Set up a viewer reward](/guides/how-to-set-up-watch-to-earn-rewards-on-riftn) · [What creators keep from $1,000](/guides/livestream-revenue-share-what-creators-keep-from-1000)
`,
  },
];
