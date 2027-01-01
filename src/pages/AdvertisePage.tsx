import { OutArrow } from '@/components/ui/out-arrow';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { SEOHead } from '@/components/SEOHead';
import { shortDay } from '@/lib/short-date';
import { useAuth } from '@/contexts/AuthContext';
import { useUserStats } from '@/hooks/use-user-stats';
import { AD_CPM_USD } from '@/lib/ads/povr';
import { AD_SHAPES } from '@/lib/ads/ad-shapes';
import { budgetUsd, viewsFor } from '@/lib/ads/plan';
import { formatCount } from '@/lib/format-count';
import './advertise.css';

const SHAPES = { square: 'Square', tall: 'Tall', wide: 'Wide picture or video', upright: 'Full height video' };

function AudienceStats() {
  const { data, isError, refetch } = useUserStats();
  const metrics = [
    ['Members', data?.totals?.total],
    ['Active in 30 days', data?.active?.monthly],
    ['Active in 7 days', data?.active?.weekly],
  ] as const;
  const ready = data && metrics.every(([, n]) => Number.isSafeInteger(n) && Number(n) >= 0);
  return <section className="ap-stats">
    <div className="ap-row"><h2>Who’s on Riftn?</h2><a href="/stats">Platform stats <OutArrow /></a></div>
    {ready && <dl>{metrics.filter(([, count]) => count).map(([label, count]) =>
      <div key={label}><dt>{label}</dt><dd>{formatCount(count)}</dd></div>)}</dl>}
    {ready && <small>{shortDay(data.fetchedAt)} · Members include legacy accounts. Activity includes estimates. Ad eligibility varies.</small>}
    {isError || (data && !ready) ? <button onClick={() => void refetch()}>Activity unavailable · Retry</button>
      : !ready && <dl aria-hidden>{[0, 1, 2].map(i => <div key={i}>
        <dt><span className="theme-skeleton inline-block h-3 w-16 rounded" /></dt>
        <dd><span className="theme-skeleton inline-block h-6 w-20 rounded" /></dd></div>)}</dl>}
  </section>;
}

export default function AdvertisePage() {
  const navigate = useNavigate();
  const { isAuthenticated, openLoginModal } = useAuth();
  const [amount, setAmount] = useState('100');
  const [image, setImage] = useState(true);
  const [bound, setBound] = useState(500);
  const budget = budgetUsd(amount);
  const views = budget ? viewsFor(budget) : null;

  function openManager() {
    if (!budget) return;
    const path = '/ads?budget=' + budget;
    if (isAuthenticated) navigate(path);
    else openLoginModal({ path });
  }

  const action = <button className="ap-action" disabled={!budget} onClick={openManager}>Make your ad <OutArrow /></button>;
  const amountField = <label className="ap-amount">$<input className="text-3xl" aria-label="Campaign budget in USD" type="number" inputMode="numeric"
    min={1} max={9999} step={1} value={amount} aria-invalid={!budget}
    onChange={event => {
      const next = event.target.value;
      setAmount(next);
      if (budgetUsd(next)) setBound(Math.min(9999, Math.ceil(Number(next) / 500) * 500));
    }} /><small>USD</small></label>;

  return <div className="advertise">
    <SEOHead title="Advertise on Riftn" description="Run an ad on Riftn with one picture and a link. $10 for every 1,000 views, the same price for everyone." />
    <div className="ap-wrap">
      <header className="ap-row">
        <a href="/" className="ap-brand"><img alt="Riftn" src="/brand/riftn-wordmark-white.svg" /> Ads</a>
        <nav><a href="#sizes">Sizes</a><a href="#example">Ad preview</a><a href="#questions">FAQ</a></nav>
        <button disabled={!budget} onClick={openManager}>Ads Manager <OutArrow /></button>
      </header>
      <div role="main">
        <section className="ap-hero" id="plan">
          <div className="orbit" aria-hidden="true">
  <svg viewBox="0 0 600 500" fill="none">
    <g transform="translate(300 250) rotate(-23)" stroke="white">
      <ellipse rx="293" ry="115" strokeDasharray="2 6" opacity=".27"/>
      <ellipse rx="261" ry="79" opacity=".21"/><ellipse rx="224" ry="119" opacity=".12"/>
      <circle cx="200" cy="-50" r="3" fill="white"/><circle cx="-249" cy="-23" r="2" fill="white"/>
    </g>
    <image href="/brand-kit/icons/globe-480.webp" x="125" y="75" width="350" height="350" transform="rotate(-15 300 250)" />
    <g transform="translate(300 250) rotate(-23)" stroke="white">
      <path d="M-261 0a261 79 0 0 0 522 0" opacity=".76" strokeWidth="1.25"/><path d="M-224 0a224 119 0 0 0 448 0" opacity=".28"/>
      <circle cx="190" cy="54" r="5" fill="#dce8ff"/><circle cx="190" cy="54" r="11" opacity=".4"/>
    </g>
    <path d="M180 104q0 11 11 11-11 0-11 11 0-11-11-11 11 0 11-11M107 239q0 7 7 7-7 0-7 7 0-7-7-7 7 0 7-7" fill="white"/>
  </svg>
</div>
          <h1>Advertise on <span>Riftn.</span></h1>
          <div className="ap-controls">
            <strong>Campaign budget</strong>
            {amountField}
            {!budget && <p role="alert">Enter a whole amount from $1 to $9,999.</p>}
            <input aria-label="Campaign budget slider in USD" type="range" min={1} max={bound} value={budget ?? 1}
              onChange={event => setAmount(event.target.value)} />
            <small className="ap-row"><span>$1</span><span>${bound.toLocaleString()}</span></small>
          </div>
          <div className="ap-result">
            <div><small>Up to</small><output aria-live="polite">{views === null ? '—' : formatCount(views)} views</output></div>
            <div><small>Every 1,000 views</small><b>${AD_CPM_USD}</b></div>
            {action}
          </div>
          <small>The price is the same whoever sees your ad. You only pay for views, and what is left stays in your ads balance.</small>
        </section>
        <section id="sizes" className="ap-split">
          <div><h2>One picture is enough.</h2><p>Add a picture or a video and a link. Any size works and is never cut. Square fits best everywhere.</p></div>
          <div>
            {AD_SHAPES.map(({ id, ratio, size }) => <div className="ap-size" key={id}>
              <i aria-hidden="true"><span style={ratio > 1 ? { width: 34, height: 34 / ratio } : { height: 34, width: 34 * ratio }} /></i>
              <strong>{SHAPES[id]}</strong><span>{size}</span>
            </div>)}
            <small>JPG, PNG, WebP or GIF. MP4, MOV or WebM up to 100 MB. Keep words and logos away from the edges.</small>
          </div>
        </section>
        <AudienceStats />
        <section className="ap-split" id="example">
          <div><h2>Your ad in the feed.</h2><p>Show a product, announce a release or invite listeners to your next show. Add a link that takes people straight there.</p>
            <div className="ap-presets"><button aria-pressed={image} onClick={() => setImage(true)}>Image</button><button aria-pressed={!image} onClick={() => setImage(false)}>Text</button></div>
          </div>
          <figure><strong>Signal Radio <mark>AD</mark></strong>
            {image ? <div className="ap-art">Late<br />Signal<img alt="" src="/brand-kit/icons/mic-480.webp" /></div> :
              <p>When the city goes quiet, the studio gets loud. Join us for a live set and meet the artists behind the tracks.</p>}
            <div className="ap-row"><strong>Late Signal is back</strong><span>Listen now <OutArrow /></span></div>
            <figcaption>Example sponsored post</figcaption>
          </figure>
        </section>
        <section className="ap-split" id="questions">
          <div><h2>How it works</h2><p>From your picture to the last view you paid for.</p></div>
          <div>
            <details open><summary>What counts as a view?</summary><p>At least half of a standard feed ad must stay in view for one second. Ads Manager reports clicks separately.</p></details>
            <details><summary>What does it cost?</summary><p>${AD_CPM_USD} for every 1,000 views, the same for every viewer. A $10 budget buys up to 1,000 views. One person can see your ad more than once.</p></details>
            <details><summary>How do I start?</summary><p>Add a picture or pick one of your posts, add a link, choose a daily budget and pay. We check every ad before it starts, and your days only count from then.</p></details>
            <details><summary>How can I pay?</summary><p>With Tokens you already have, or with any way you can buy them on Riftn: PayPal, Revolut, Wise, Venmo, crypto and more.</p></details>
            <details><summary>Can my ads support creators?</summary><p>Enable Creator Support for a video of at least 30 seconds. When someone chooses to watch it, a share of what the view cost goes to the creator.</p></details>
          </div>
        </section>
        <section className="ap-row ap-finish"><div><h2>Ready to run your ad?</h2><p>Your budget comes with you. All you need is a picture.</p></div>{action}</section>
      </div>
      <footer className="ap-row"><a href="/"><img src="/brand/riftn-wordmark-white.svg" alt="Riftn" /></a><a href="#plan">Back to top ↑</a></footer>
    </div>
  </div>;
}
