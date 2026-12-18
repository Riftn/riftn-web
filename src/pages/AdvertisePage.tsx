import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { SEOHead } from '@/components/SEOHead';
import { useAuth } from '@/contexts/AuthContext';
import { useUserStats } from '@/hooks/use-user-stats';
import { tierLabel, tierCpmUsd } from '@/lib/ads/povr';
import { budgetUsd, maximum, planParams } from '@/lib/ads/plan';
import { useFeedRates } from '@/lib/ads/use-feed-rates';
import { formatCount } from '@/lib/format-count';
import './advertise.css';

// A rounded-up estimate could exceed the chosen budget.
const exactImpressions = new Intl.NumberFormat();

function badge(name: string) {
  return name === 'none' ? '/brand-kit/icons/globe-480.webp' :
    '/brand/share-badges/' + name.toLowerCase().replace(/ /g, '-') + '.png';
}

function AudienceStats() {
  const { data, isError, refetch } = useUserStats();
  const metrics = [
    ['Registered accounts', data?.totals?.registered],
    ['Active in 30 days', data?.recorded?.monthly],
    ['Active in 7 days', data?.recorded?.weekly],
  ] as const;
  const ready = data && metrics.every(([, n]) => Number.isSafeInteger(n) && Number(n) >= 0);
  return <section className="ap-stats">
    <div className="ap-row"><h2>Who’s on Riftn?</h2><a href="/stats">Platform stats ↗</a></div>
    {ready && <dl>{metrics.map(([label, count]) =>
      <div key={label}><dt>{label}</dt><dd>{formatCount(count)}</dd></div>)}</dl>}
    {ready && <small>{new Date(data.fetchedAt).toLocaleString()} · Distinct accounts with recorded activity. Ad eligibility varies.</small>}
    {isError || (data && !ready) ? <button onClick={() => void refetch()}>Activity unavailable · Retry</button>
      : !ready && <p role="status">Loading account activity…</p>}
  </section>;
}

export default function AdvertisePage() {
  const navigate = useNavigate();
  const { isAuthenticated, openLoginModal } = useAuth();
  const rates = useFeedRates();
  const [amount, setAmount] = useState('100');
  const [tier, setTier] = useState('none');
  const [image, setImage] = useState(true);
  const [bound, setBound] = useState(500);
  const budget = budgetUsd(amount);
  const rows = rates.isError ? undefined : rates.data;
  const rate = rows?.find(row => row.name === tier);
  const mismatch = rate && rate.cpmUsd !== tierCpmUsd(tier);
  const impressions = budget && rate ? maximum(budget, rate.cpmUsd) : null;

  function openManager() {
    if (!rate || !budget || !impressions || mismatch) return;
    const params = planParams({ tier, budget, cpm: rate.cpmUsd });
    const path = '/ads?' + new URLSearchParams(params).toString();
    if (isAuthenticated) navigate(path);
    else openLoginModal({ path });
  }

  const action = <button className="ap-action" disabled={!impressions || !!mismatch} onClick={openManager}>Open Ads Manager ↗</button>;
  const amountField = <label className="ap-amount">$<input aria-label="Campaign budget in USD" type="number" inputMode="numeric"
    min={1} max={9999} step={1} value={amount} aria-invalid={!budget}
    onChange={event => {
      const next = event.target.value;
      setAmount(next);
      if (budgetUsd(next)) setBound(Math.min(9999, Math.ceil(Number(next) / 500) * 500));
    }} /><small>USD</small></label>;

  return <div className="advertise">
    <SEOHead title="Advertise on Riftn" description="Plan a feed campaign, compare audience prices and preview your ad." />
    <div className="ap-wrap">
      <header className="ap-row">
        <a href="/" className="ap-brand"><img alt="Riftn" src="/brand/riftn-wordmark-white.svg" /> Ads</a>
        <nav><a href="#rates">Rates</a><a href="#example">Ad preview</a><a href="#questions">FAQ</a></nav>
        <button disabled={!impressions || !!mismatch} onClick={openManager}>Ads Manager ↗</button>
      </header>
      <main>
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
            <div className="ap-row"><strong>Audience</strong><a href="#rates">Compare rates ↓</a></div>
            {rate && rows ? <label className="ap-picker">
              <img src={badge(tier)} alt="" />{tierLabel(tier)}<small>${rate.cpmUsd.toLocaleString()} CPM</small>⌄
              <select aria-label="Audience" value={tier} onChange={e => setTier(e.target.value)}>
                {rows.map(row => <option value={row.name} key={row.name}>{tierLabel(row.name)} · ${row.cpmUsd} CPM</option>)}
              </select>
            </label> : rates.isPending ? <p role="status">Loading prices…</p> :
              <button onClick={() => void rates.refetch()}>Prices unavailable · Retry</button>}
            {mismatch && <button onClick={() => window.location.reload()}>Prices changed · Reload before continuing</button>}
            {impressions === 0 && <p role="alert">Increase your budget to cover an impression.</p>}
          </div>
          <div className="ap-result">
            <div><small>Max. impressions</small><output aria-live="polite">{impressions === null ? '—' : exactImpressions.format(impressions)}</output></div>
            <div><small>Per impression</small><b>{rate ? '$' + (rate.cpmUsd / 1000).toFixed(rate.cpmUsd % 10 ? 3 : 2) : '—'}</b></div>
            {action}
          </div>
          <small>Actual delivery depends on eligible viewers, dates and frequency limits.</small>
        </section>
        <section id="rates" className="ap-split">
          <div><h2>Compare audiences</h2><p>Each tier has its own cost per 1,000 impressions (CPM). Choose a row to update your plan.</p>
            <div className="ap-wallet"><strong>Your budget</strong>{amountField}</div>
            {!budget && <small role="alert">Enter a whole amount from $1 to $9,999.</small>}
            <div className="ap-presets">{[25,100,250].map(n => <button key={n} aria-pressed={budget === n} onClick={() => setAmount(String(n))}>${n}</button>)}</div>
          </div>
          <div>
            <div className="ap-tier"><span>Audience</span><span>CPM</span><span>Max. impressions</span></div>
            {rows?.map(row => <button className="ap-tier" key={row.name} aria-pressed={tier === row.name} onClick={() => setTier(row.name)}>
              <span><img src={badge(row.name)} alt="" />{tierLabel(row.name)}</span><span>${row.cpmUsd.toLocaleString()}</span>
              <strong>{budget ? exactImpressions.format(maximum(budget, row.cpmUsd)) : '—'}</strong>
              <span aria-hidden="true">{tier === row.name ? '✓' : '○'}</span>
            </button>)}
            {!rows && <a href="#plan">{rates.isPending ? 'Loading rates…' : 'Check rates above ↑'}</a>}
            <small>Repeat views count. Premium members skip standard feed ads.</small>
          </div>
          <div className="ap-row ap-selected"><span>{tierLabel(tier)} {rate && (tier === 'none' ? '· Guests and viewers without a badge' : '· From ' + rate.min.toLocaleString() + ' DHB')}</span><a href="#plan">View plan ↑</a></div>
        </section>
        <AudienceStats />
        <section className="ap-split" id="example">
          <div><h2>Your ad in the feed.</h2><p>Show a product, announce a release or invite listeners to your next show. Add a link that takes people straight there.</p>
            <div className="ap-presets"><button aria-pressed={image} onClick={() => setImage(true)}>Image</button><button aria-pressed={!image} onClick={() => setImage(false)}>Text</button></div>
          </div>
          <figure><strong>Signal Radio <mark>AD</mark></strong>
            {image ? <div className="ap-art">Late<br />Signal<img alt="" src="/brand-kit/icons/mic-480.webp" /></div> :
              <p>When the city goes quiet, the studio gets loud. Join us for a live set and meet the artists behind the tracks.</p>}
            <div className="ap-row"><strong>Late Signal is back</strong><span>Listen now ↗</span></div>
            <figcaption>Example sponsored post</figcaption>
          </figure>
        </section>
        <section className="ap-split" id="questions">
          <div><h2>How it works</h2><p>From funding your campaign to counting impressions.</p></div>
          <div>
            <details open><summary>What counts as an impression?</summary><p>At least half of a standard feed ad must stay in view for one second. Ads Manager reports clicks separately.</p></details>
            <details><summary>How do audience tiers work?</summary><p>DHB holdings determine a viewer’s badge. Guests and viewers below the first threshold fall into No Badge. Premium tiers skip standard feed ads.</p></details>
            <details><summary>How is the estimate calculated?</summary><p>Divide the budget by the tier price, multiply by 1,000 and round down. One person can see the same ad more than once.</p></details>
            <details><summary>How do I launch my campaign?</summary><p>Add your creative, review your limits and fund your account in Ads Manager before submitting for review. Top up with DHB on Base or BNB Chain.</p></details>
            <details><summary>Can my ads support creators?</summary><p>Enable Creator Support for a video of at least 30 seconds. A qualifying voluntary watch credits a share of the impression price to the creator.</p></details>
          </div>
        </section>
        <section className="ap-row ap-finish"><div><h2>Ready to run your ad?</h2><p>Your budget and audience will open in a new campaign. Review it before submitting.</p></div>{action}</section>
      </main>
      <footer className="ap-row"><a href="/"><img src="/brand/riftn-wordmark-white.svg" alt="Riftn" /></a><a href="#plan">Back to top ↑</a></footer>
    </div>
  </div>;
}
